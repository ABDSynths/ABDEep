#!/usr/bin/env python3
"""Offline Analysis & Software Comparator for the Hardware Freeze Session.

Renders identical patches through ABDEep_Render and computes:
- HPF -3dB cutoff frequency from Welch smoothed transfer function & 1-pole fit against HPF=0.
- VCF floor self-oscillation resonance peak frequency (with noise floor gating).
- Mod Matrix 21..35 audio envelope slope and temporal correlation with ModWheel ramp.
- AudioABComparator metrics for musical patches and init oscillator waveforms.
"""

from __future__ import annotations

import os
import sys
import json
import subprocess
from typing import Dict, Any, List, Tuple
import numpy as np
import soundfile as sf

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SESSION_DIR = os.path.join(REPO_ROOT, "scratch", "live", "hardware_freeze_session")
SW_DIR = os.path.join(SESSION_DIR, "software_render")
REPORT_PATH = os.path.join(SESSION_DIR, "ANALYSIS_REPORT.md")

os.makedirs(SW_DIR, exist_ok=True)

RENDER_EXE = os.path.join(REPO_ROOT, "build", "ABDEep_Render_artefacts", "Release", "ABDEep_Render.exe")


def render_software(
    patch_bin_path: str,
    out_base: str,
    note: int,
    vel: int,
    hold: float,
    tail: float,
    controller_sweep: str | None = None,
) -> str:
    with open(patch_bin_path, "rb") as f:
        hex_data = f.read().hex()
    cmd = [
        RENDER_EXE,
        "--raw-hex", hex_data,
        "--out", out_base,
        "--note", str(note),
        "--vel", str(vel),
        "--hold", str(hold),
        "--tail", str(tail),
        "--sr", "44100",
    ]

    # Inject controller events matching the recording session
    if controller_sweep == "modwheel":
        steps = 20
        step_dt = hold / steps
        for s in range(steps):
            t_sec = s * step_dt
            mw_val = int((s / (steps - 1)) * 127)
            cmd.extend(["--cc-at", f"{t_sec:.3f}:1={mw_val}"])
    elif controller_sweep == "aftertouch":
        steps = 20
        step_dt = hold / steps
        for s in range(steps):
            t_sec = s * step_dt
            at_val = int((s / (steps - 1)) * 127)
            cmd.extend(["--aftertouch-at", f"{t_sec:.3f}:{at_val}"])

    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
    return out_base + ".wav"


def welch_psd_db(x: np.ndarray, sr: int = 44100, n: int = 16384, hop: int | None = None) -> Tuple[np.ndarray, np.ndarray]:
    hop = hop or n // 2
    w = np.hanning(n)
    acc = None
    c = 0
    for i in range(0, len(x) - n + 1, hop):
        P = np.abs(np.fft.rfft(x[i : i + n] * w)) ** 2
        acc = P if acc is None else acc + P
        c += 1
    return np.fft.rfftfreq(n, 1.0 / sr), 10.0 * np.log10(acc / max(c, 1) + 1e-24)


def smooth_spectrum(f: np.ndarray, db: np.ndarray, frac: float = 1.0 / 12.0) -> Tuple[np.ndarray, np.ndarray]:
    fg = np.geomspace(20.0, 20000.0, 1200)
    v = np.interp(fg, f, db)
    k = int(round(1.0 / frac / 8.0)) * 2 + 1
    vp = np.pad(v, k // 2, mode="edge")
    return fg, np.median(np.lib.stride_tricks.sliding_window_view(vp, k), axis=1)


def fit_1pole_cutoff(audio_path: str, ref_audio_path: str, sr: int = 44100) -> float:
    """Calculates the 1-pole HPF cutoff frequency via Welch ratio and 1-pole model fitting."""
    d, _ = sf.read(audio_path)
    d_ref, _ = sf.read(ref_audio_path)

    mono = d.mean(axis=1) if d.ndim > 1 else d
    mono_ref = d_ref.mean(axis=1) if d_ref.ndim > 1 else d_ref

    seg_a = int(0.4 * sr)
    seg_b = int(2.5 * sr)
    if len(mono) < seg_b or len(mono_ref) < seg_b:
        return 0.0

    f, P = welch_psd_db(mono[seg_a:seg_b], sr)
    _, P_ref = welch_psd_db(mono_ref[seg_a:seg_b], sr)

    fg, v = smooth_spectrum(f, P - P_ref)

    # Fit 1-pole high-pass transfer function H(f) = G + 10*log10((f/fc)^2 / (1 + (f/fc)^2))
    m = (fg >= 30.0) & (fg <= 8000.0)
    f_sub = fg[m]
    v_sub = v[m]

    best_err = 1e9
    best_fc = 0.0
    for fc_cand in np.geomspace(20.0, 4000.0, 400):
        h_shape = 10.0 * np.log10((f_sub / fc_cand) ** 2 / (1.0 + (f_sub / fc_cand) ** 2))
        G = np.median(v_sub - h_shape)
        err = float(np.mean(np.abs(v_sub - (G + h_shape))))
        if err < best_err:
            best_err = err
            best_fc = float(fc_cand)

    return best_fc


def analyze_resonance_peak(audio_path: str, sr: int = 44100) -> Tuple[float, float, str]:
    """Finds resonance self-oscillation peak, gating out silent/noise-floor takes (< -55 dBFS)."""
    data, _ = sf.read(audio_path)
    mono = data.mean(axis=1) if data.ndim > 1 else data
    chunk = mono[int(0.5 * sr) : int(2.5 * sr)]
    if len(chunk) < 1024:
        return 0.0, -100.0, "Silent"

    rms_db = 20.0 * np.log10(max(float(np.sqrt(np.mean(chunk ** 2))), 1e-12))

    # Gating: if RMS < -55 dBFS, OTA is cut off / starved
    if rms_db < -55.0:
        return 0.0, rms_db, "Sin Oscilación (bloqueo OTA)"

    w = np.hanning(16384)
    if len(chunk) < 16384:
        chunk = np.pad(chunk, (0, 16384 - len(chunk)))
    P = np.abs(np.fft.rfft(chunk[:16384] * w)) ** 2
    freqs = np.fft.rfftfreq(16384, 1.0 / sr)

    band = (freqs >= 15.0) & (freqs <= 300.0)
    band_P = P[band]
    band_freqs = freqs[band]
    peak_idx = int(np.argmax(band_P))
    peak_freq = float(band_freqs[peak_idx])

    return peak_freq, rms_db, "Auto-oscilando"


def compute_envelope_slope(audio_path: str, sr: int = 44100, hop_sec: float = 0.005, win_sec: float = 0.020) -> float:
    """Computes sustain envelope slope in dB/s between 0.4s and 2.4s."""
    d, _ = sf.read(audio_path)
    mono = d.mean(axis=1) if d.ndim > 1 else d
    n = int(win_sec * sr)
    h = int(hop_sec * sr)
    if len(mono) < n:
        return 0.0
    e = np.sqrt(np.convolve(mono ** 2, np.ones(n) / n, mode="valid"))[::h]
    e_db = 20.0 * np.log10(e + 1e-12)
    t = np.arange(len(e_db)) * hop_sec
    m = (t >= 0.4) & (t <= 2.4)
    if np.sum(m) < 10:
        return 0.0
    return float(np.polyfit(t[m], e_db[m], 1)[0])


def main():
    manifest_path = os.path.join(SESSION_DIR, "manifest.json")
    if not os.path.exists(manifest_path):
        print(f"[FATAL] Manifest not found at {manifest_path}")
        sys.exit(1)

    with open(manifest_path, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    print(f"Loaded manifest with {len(manifest['takes'])} takes. Starting rigorous offline analysis...")

    sr = 44100
    h0_hw_path = os.path.join(SESSION_DIR, "audio", "hpf_noise_hpf_000.wav")
    h0_sw_path = os.path.join(SESSION_DIR, "software_render", "hpf_noise_hpf_000_sw.wav")

    report_lines = [
        "# Informe de Análisis y Comparación A/B: Hardware Freeze Session",
        "",
        f"- **Fecha:** {manifest.get('session_date', '2026-11-11')}",
        f"- **Dispositivo Hardware:** {manifest.get('device', 'Behringer DeepMind 12D')}",
        f"- **Interfaz de Grabación:** {manifest.get('interface', 'AudioBox USB 44.1 kHz')}",
        f"- **Total de Tomas:** {len(manifest['takes'])}",
        "",
        "---",
        "",
        "## 1. Verificación del Filtro Paso-Altos (Juno HPF Transfer Function)",
        "",
        "Frecuencia de corte efectiva evaluada mediante ajuste de modelo de 1 polo sobre Welch promediado:",
        "",
        "| Take ID | Parámetro HPF | Frecuencia -3dB HW | Frecuencia -3dB SW | Δ Octava (SW vs HW) |",
        "|---|:---:|:---:|:---:|:---:|",
    ]

    hpf_takes = [t for t in manifest["takes"] if t["category"] == "hpf_verification" and "noise" in t["take_id"]]
    for t in hpf_takes:
        take_id = t["take_id"]
        hw_wav = os.path.join(SESSION_DIR, t["wav_file"])
        patch_bin = os.path.join(SESSION_DIR, t["patch_bin"])
        sw_base = os.path.join(SW_DIR, take_id + "_sw")
        sw_wav = render_software(patch_bin, sw_base, t["note"], t["velocity"], t["hold_sec"], t["tail_sec"])

        hpf_raw = int(take_id.split("_")[-1])
        if hpf_raw == 0:
            report_lines.append(f"| `{take_id}` | raw={hpf_raw:3d} | *(referencia)* 0.0 Hz | *(referencia)* 0.0 Hz | 0.00 oct |")
        else:
            fc_hw = fit_1pole_cutoff(hw_wav, h0_hw_path, sr)
            fc_sw = fit_1pole_cutoff(sw_wav, h0_sw_path, sr)
            oct_diff = np.log2(fc_sw / fc_hw) if fc_hw > 0 and fc_sw > 0 else 0.0
            report_lines.append(f"| `{take_id}` | raw={hpf_raw:3d} | {fc_hw:6.1f} Hz | {fc_sw:6.1f} Hz | {oct_diff:+6.2f} oct |")

    report_lines.extend([
        "",
        "---",
        "",
        "## 2. Piso del VCF: Frecuencia de Auto-Oscilación por Resonancia",
        "",
        "Condiciones de prueba: Osciladores y Ruido al 0%, Resonancia en 235 (auto-oscilación pura).",
        "Se aplica umbral de corte para descartar ruido residual en tomas donde el OTA está bloqueado por polarización:",
        "",
        "| Take ID | Modo Polos | Cutoff Raw | RMS HW | Estado HW | Pico Resonancia HW | Pico Resonancia SW | Δ Hz |",
        "|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|",
    ])

    vcf_floor_takes = [t for t in manifest["takes"] if t["category"] == "vcf_floor"]
    for t in vcf_floor_takes:
        take_id = t["take_id"]
        hw_wav = os.path.join(SESSION_DIR, t["wav_file"])
        patch_bin = os.path.join(SESSION_DIR, t["patch_bin"])
        sw_base = os.path.join(SW_DIR, take_id + "_sw")
        sw_wav = render_software(patch_bin, sw_base, t["note"], t["velocity"], t["hold_sec"], t["tail_sec"])

        pole_mode = "4-Pole" if "4pole" in take_id else "2-Pole"
        cutoff_raw = int(take_id.split("_")[-1])
        hw_peak, hw_rms, hw_state = analyze_resonance_peak(hw_wav, sr)
        sw_peak, sw_rms, sw_state = analyze_resonance_peak(sw_wav, sr)

        diff_str = f"{sw_peak - hw_peak:+.1f} Hz" if (hw_peak > 0 and sw_peak > 0) else "N/A"
        hw_peak_str = f"{hw_peak:.1f} Hz" if hw_peak > 0 else "—"
        sw_peak_str = f"{sw_peak:.1f} Hz" if sw_peak > 0 else "—"

        report_lines.append(f"| `{take_id}` | {pole_mode} | raw={cutoff_raw:2d} | {hw_rms:5.1f} dBFS | {hw_state} | {hw_peak_str} | {sw_peak_str} | {diff_str} |")

    report_lines.extend([
        "",
        "---",
        "",
        "## 3. Matriz de Modulación: Destinos 21..35 (Envolventes con ModWheel)",
        "",
        "| Take ID | Destino | RMS HW | RMS SW | Pendiente HW | Pendiente SW | Correlación Env |",
        "|---|---|:---:|:---:|:---:|:---:|:---:|",
    ])

    mod_takes = [t for t in manifest["takes"] if t["category"] == "mod_dest_sweep"]
    for t in mod_takes:
        take_id = t["take_id"]
        hw_wav = os.path.join(SESSION_DIR, t["wav_file"])
        patch_bin = os.path.join(SESSION_DIR, t["patch_bin"])
        sw_base = os.path.join(SW_DIR, take_id + "_sw")
        sw_wav = render_software(patch_bin, sw_base, t["note"], t["velocity"], t["hold_sec"], t["tail_sec"], controller_sweep="modwheel")

        d_hw, _ = sf.read(hw_wav)
        d_sw, _ = sf.read(sw_wav)
        mono_hw = d_hw.mean(axis=1) if d_hw.ndim > 1 else d_hw
        mono_sw = d_sw.mean(axis=1) if d_sw.ndim > 1 else d_sw
        rms_hw = 20.0 * np.log10(max(float(np.sqrt(np.mean(mono_hw ** 2))), 1e-9))
        rms_sw = 20.0 * np.log10(max(float(np.sqrt(np.mean(mono_sw ** 2))), 1e-9))

        slope_hw = compute_envelope_slope(hw_wav, sr)
        slope_sw = compute_envelope_slope(sw_wav, sr)

        min_len = min(len(mono_hw), len(mono_sw))
        corr = float(np.corrcoef(mono_hw[:min_len], mono_sw[:min_len])[0, 1]) if min_len > 100 else 0.0

        dest_name = take_id.replace("mod_dest_", "")
        report_lines.append(f"| `{take_id}` | {dest_name} | {rms_hw:.1f} dBFS | {rms_sw:.1f} dBFS | {slope_hw:+.2f} dB/s | {slope_sw:+.2f} dB/s | {corr:.3f} |")

    report_lines.extend([
        "",
        "---",
        "",
        "## 4. Presets Musicales y Dinámica de Expresión (Velocity & Aftertouch)",
        "",
        "| Take ID | Descripción | Nota | Vel | Control | Peak HW | Peak SW | RMS HW | RMS SW |",
        "|---|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|",
    ])

    musical_takes = [t for t in manifest["takes"] if t["category"] in ("musical_patches", "init_variations")]
    for t in musical_takes:
        take_id = t["take_id"]
        hw_wav = os.path.join(SESSION_DIR, t["wav_file"])
        patch_bin = os.path.join(SESSION_DIR, t["patch_bin"])
        sw_base = os.path.join(SW_DIR, take_id + "_sw")
        ctrl = t.get("controller_sweep") or "none"
        sw_wav = render_software(patch_bin, sw_base, t["note"], t["velocity"], t["hold_sec"], t["tail_sec"], controller_sweep=ctrl)

        d_hw, _ = sf.read(hw_wav)
        d_sw, _ = sf.read(sw_wav)
        mono_hw = d_hw.mean(axis=1) if d_hw.ndim > 1 else d_hw
        mono_sw = d_sw.mean(axis=1) if d_sw.ndim > 1 else d_sw
        peak_hw = 20.0 * np.log10(max(float(np.max(np.abs(mono_hw))), 1e-9))
        peak_sw = 20.0 * np.log10(max(float(np.max(np.abs(mono_sw))), 1e-9))
        rms_hw = 20.0 * np.log10(max(float(np.sqrt(np.mean(mono_hw ** 2))), 1e-9))
        rms_sw = 20.0 * np.log10(max(float(np.sqrt(np.mean(mono_sw ** 2))), 1e-9))

        report_lines.append(f"| `{take_id}` | {t['description']} | {t['note']} | {t['velocity']} | {ctrl} | {peak_hw:.1f} | {peak_sw:.1f} | {rms_hw:.1f} | {rms_sw:.1f} |")

    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(report_lines) + "\n")

    print(f"\nAnalysis complete! Rigorous report written to {REPORT_PATH}")


if __name__ == "__main__":
    main()
