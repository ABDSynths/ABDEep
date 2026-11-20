#!/usr/bin/env python3
"""Fase 8 Hardware-in-the-Loop Audit (Tareas 1-4 de ROADMAP.md).

Mide en una sola pasada (~40s) contra el DeepMind 12 fisico y ABDEep_Render.exe:
  1. Filtro analogico de salida (ruido blanco con VCF abierto 255 -> rolloff 1k/5k/10k/15k Hz)
  2. Saturacion OTA pre-filtro (OSC1 Saw, Saw+Sq, OSC1+OSC2, OSC1+OSC2+Noise)
  3. Curva VCF Env Velocity (vcf_env_vel=255 con vel=30/64/100/127 + ref velSens=0)
  4. Polaridad invertida VCF Env (vcf_env_polarity=0 vs 1 en cutoff medio 140)

Uso: python scripts/calibration/phase8_hw_audit.py
"""

from __future__ import annotations

import os
import sys
import time
from typing import Dict, List, Tuple

import numpy as np
import soundfile as sf

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from scripts.calibration.deepmind_device import DeepMindDevice
from scripts.calibration.factory_presets_ab_suite import (
    create_init_patch,
    render_software_bin,
    reset_hw_controllers_symmetric,
    strip_fx_from_patch,
)

SR = 44100


def mono(x: np.ndarray) -> np.ndarray:
    return x[:, 0] if x.ndim > 1 else x


def rms_db(x: np.ndarray, t0: float, t1: float) -> float:
    seg = x[int(t0 * SR) : int(t1 * SR)]
    if len(seg) == 0:
        return -120.0
    return float(20.0 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-12))


def centroid_hz(x: np.ndarray, t0: float, t1: float) -> float:
    seg = x[int(t0 * SR) : int(t1 * SR)]
    if len(seg) < 64:
        return 0.0
    mag = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
    freqs = np.fft.rfftfreq(len(seg), 1.0 / SR)
    mask = (freqs >= 30.0) & (freqs <= 18000.0)
    m = mag[mask]
    f = freqs[mask]
    return float(np.sum(f * m) / (np.sum(m) + 1e-12))


def band_levels_db(x: np.ndarray, t0: float = 0.25, t1: float = 1.85) -> Dict[int, float]:
    seg = x[int(t0 * SR) : int(t1 * SR)]
    nfft = 8192
    hop = 2048
    win = np.hanning(nfft)
    acc = np.zeros(nfft // 2 + 1)
    count = 0
    for i in range(0, max(1, len(seg) - nfft), hop):
        acc += np.abs(np.fft.rfft(seg[i : i + nfft] * win)) ** 2
        count += 1
    psd = acc / max(1, count)
    freqs = np.fft.rfftfreq(nfft, 1.0 / SR)
    out: Dict[int, float] = {}
    for fc in (500, 1000, 2000, 5000, 10000, 15000):
        m = (freqs >= fc * 0.85) & (freqs <= fc * 1.15)
        out[fc] = float(10.0 * np.log10(np.mean(psd[m]) + 1e-18))
    ref = out[1000]
    return {k: v - ref for k, v in out.items()}


def thd_db(x: np.ndarray, f0: float = 261.63, t0: float = 0.25, t1: float = 1.25) -> float:
    seg = x[int(t0 * SR) : int(t1 * SR)]
    mag = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
    freqs = np.fft.rfftfreq(len(seg), 1.0 / SR)
    def peak_near(f: float) -> float:
        m = (freqs >= f * 0.94) & (freqs <= f * 1.06)
        return float(np.max(mag[m])) if np.any(m) else 0.0
    p1 = peak_near(f0) + 1e-12
    harm_sq = sum(peak_near(f0 * h) ** 2 for h in range(2, 9))
    return float(10.0 * np.log10(harm_sq / (p1 ** 2) + 1e-12))


def base_clean_patch(cutoff: int, name: str) -> bytearray:
    p = strip_fx_from_patch(create_init_patch(cutoff=cutoff, name=name), zero_drift=True)
    p[14] = 1
    p[18] = 0
    p[19] = 1
    p[26] = 0
    p[33] = 0
    p[40] = 0
    p[41] = 0
    p[42] = 0
    p[43] = 0
    p[45] = 0
    p[49] = 0
    p[50] = 1
    p[53] = 0
    p[54] = 0
    p[55] = 255
    p[56] = 20
    p[80] = 255
    p[81] = 255
    return p


def record_pair(dev: DeepMindDevice, dirs: Tuple[str, str, str], tid: str,
                patch: bytearray, note: int, vel: int, hold: float, tail: float = 0.4
                ) -> Tuple[np.ndarray, np.ndarray]:
    p_dir, hw_dir, sw_dir = dirs
    p_bin = os.path.join(p_dir, f"{tid}.bin")
    with open(p_bin, "wb") as f:
        f.write(patch)
    dev.send_edit_buffer(patch)
    time.sleep(0.12)
    reset_hw_controllers_symmetric(dev)
    time.sleep(0.05)
    hw = mono(dev.play_and_record(note=note, velocity=vel, hold_sec=hold, tail_sec=tail, sample_rate=SR, pre_roll_sec=0.1))
    sf.write(os.path.join(hw_dir, f"{tid}.wav"), hw, SR)
    sw_wav = render_software_bin(p_bin, os.path.join(sw_dir, tid), note=note, vel=vel, hold=hold, tail=tail, sr=SR)
    sw, _ = sf.read(sw_wav)
    return hw, mono(sw)


def run() -> int:
    stamp = time.strftime("%Y%m%d_%H%M%S")
    session = os.path.join(REPO_ROOT, "scratch", "live", f"phase8_audit_{stamp}")
    dirs = tuple(os.path.join(session, d) for d in ("patches", "wav_hw", "wav_sw"))
    for d in dirs:
        os.makedirs(d, exist_ok=True)

    dev = DeepMindDevice()
    if not dev.is_connected():
        print("[ERROR] DeepMind 12 no conectado.")
        return 1
    dev._find_audio_device("AudioBox")
    orig = dev.fetch_edit_buffer()
    lines: List[str] = ["# Fase 8 Hardware Audit (HW vs SW)", ""]

    try:
        # T1: Output filter (Noise white, VCF=255)
        p1 = base_clean_patch(255, "P8_T1_NOISE")
        p1[19] = 0
        p1[33] = 255
        hw1, sw1 = record_pair(dev, dirs, "T1_noise_open", p1, 60, 100, 2.0)
        b_hw, b_sw = band_levels_db(hw1), band_levels_db(sw1)
        lines += ["## 1. Filtro Analogico de Salida (normalizado a 1 kHz)", "", "| Freq | HW (dB) | SW (dB) | Delta |", "|---:|---:|---:|---:|"]
        print("\n[T1] Output Filter (norm @ 1kHz):")
        for fc in (500, 1000, 2000, 5000, 10000, 15000):
            dh, ds = b_hw[fc], b_sw[fc]
            print(f"  {fc:5d} Hz: HW {dh:+6.2f} dB | SW {ds:+6.2f} dB | delta {ds-dh:+6.2f} dB")
            lines.append(f"| {fc} Hz | {dh:+.2f} | {ds:+.2f} | {ds-dh:+.2f} |")

        # T2: OTA Pre-Filter Gain Staging
        lines += ["", "## 2. Gain Staging / Saturacion OTA Pre-Filtro (C4, VCF=255)", "", "| Caso | HW RMS (dB) | SW RMS (dB) | HW Peak | SW Peak | HW THD (dB) | SW THD (dB) |", "|---|---:|---:|---:|---:|---:|---:|"]
        print("\n[T2] OTA Gain Staging (C4, VCF=255):")
        t2_cases = [
            ("T2_osc1_saw", 1, 0, 0, 0),
            ("T2_osc1_saw_sq", 1, 1, 0, 0),
            ("T2_osc1_osc2", 1, 0, 255, 0),
            ("T2_osc1_osc2_noise", 1, 0, 255, 255),
        ]
        for tid, saw, sq, o2, nz in t2_cases:
            p = base_clean_patch(255, tid)
            p[19], p[18], p[26], p[33] = saw, sq, o2, nz
            hw, sw = record_pair(dev, dirs, tid, p, 60, 100, 1.4)
            rh, rs = rms_db(hw, 0.25, 1.25), rms_db(sw, 0.25, 1.25)
            pkh, pks = float(np.max(np.abs(hw))), float(np.max(np.abs(sw)))
            th, ts = thd_db(hw), thd_db(sw)
            print(f"  {tid:19s}: HW {rh:6.2f}dB pk={pkh:.3f} thd={th:5.1f}dB | SW {rs:6.2f}dB pk={pks:.3f} thd={ts:5.1f}dB")
            lines.append(f"| {tid} | {rh:.2f} | {rs:.2f} | {pkh:.3f} | {pks:.3f} | {th:.1f} | {ts:.1f} |")

        # T3: vcf_env_vel
        lines += ["", "## 3. Curva VCF Env Velocity (C3, cutoff=60, envDepth=200)", "", "| Caso | HW Atk RMS | SW Atk RMS | HW Centroid | SW Centroid |", "|---|---:|---:|---:|---:|"]
        print("\n[T3] VCF Env Velocity (C3, cutoff=60, envDepth=200):")
        for label, vel_amt, vel in [("ref_vel0_v100", 0, 100), ("vel255_v030", 255, 30), ("vel255_v064", 255, 64), ("vel255_v100", 255, 100), ("vel255_v127", 255, 127)]:
            p = base_clean_patch(60, label)
            p[42], p[43] = 200, vel_amt
            p[62], p[63], p[64], p[65] = 0, 120, 0, 20
            hw, sw = record_pair(dev, dirs, f"T3_{label}", p, 48, vel, 1.2)
            rh, rs = rms_db(hw, 0.05, 0.25), rms_db(sw, 0.05, 0.25)
            ch, cs = centroid_hz(hw, 0.05, 0.25), centroid_hz(sw, 0.05, 0.25)
            print(f"  {label:14s}: HW ({rh:6.2f}dB, {ch:6.0f}Hz) | SW ({rs:6.2f}dB, {cs:6.0f}Hz)")
            lines.append(f"| {label} | {rh:.2f} | {rs:.2f} | {ch:.0f} Hz | {cs:.0f} Hz |")

        # T4: vcf_env_polarity (0=Inverted, 1=Normal) at cutoff=140
        lines += ["", "## 4. Polaridad VCF Env (C3, cutoff=140, envDepth=200)", "", "| Polaridad | HW Atk->Late (dB) | SW Atk->Late (dB) | HW Atk->Late (Hz) | SW Atk->Late (Hz) |", "|---|---:|---:|---:|---:|"]
        print("\n[T4] VCF Env Polarity (C3, cutoff=140, envDepth=200):")
        for pol, name in [(1, "Normal"), (0, "Inverted")]:
            p = base_clean_patch(140, f"T4_{name}")
            p[42], p[50] = 200, pol
            p[62], p[63], p[64], p[65] = 0, 140, 0, 20
            hw, sw = record_pair(dev, dirs, f"T4_pol_{name}", p, 48, 100, 1.6)
            rah, rlh = rms_db(hw, 0.05, 0.25), rms_db(hw, 1.20, 1.50)
            ras, rls = rms_db(sw, 0.05, 0.25), rms_db(sw, 1.20, 1.50)
            cah, clh = centroid_hz(hw, 0.05, 0.25), centroid_hz(hw, 1.20, 1.50)
            cas, cls = centroid_hz(sw, 0.05, 0.25), centroid_hz(sw, 1.20, 1.50)
            print(f"  {name:8s}: HW {rah:5.1f}->{rlh:5.1f}dB ({cah:5.0f}->{clh:5.0f}Hz) | SW {ras:5.1f}->{rls:5.1f}dB ({cas:5.0f}->{cls:5.0f}Hz)")
            lines.append(f"| {name} ({pol}) | {rah:.1f} -> {rlh:.1f} | {ras:.1f} -> {rls:.1f} | {cah:.0f} -> {clh:.0f} | {cas:.0f} -> {cls:.0f} |")
    finally:
        if orig is not None:
            dev.send_edit_buffer(orig)
        dev.close()

    report = os.path.join(session, "PHASE8_REPORT.md")
    with open(report, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print(f"\n[OK] Informe guardado en: {report}")
    return 0


if __name__ == "__main__":
    sys.exit(run())
