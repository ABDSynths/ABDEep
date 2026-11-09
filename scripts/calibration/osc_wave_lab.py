#!/usr/bin/env python3
"""Bloque 5: Osciladores, PWM y Mezcla de Ruido Analógico (Oscillator Wave Lab).

Tests physical DCOs and Noise Generator in Behringer DeepMind 12 vs ABDEep:
1. Battery 5.A: Analog Noise Spectrum Density & Level (Byte 33).
2. Battery 5.B: DCO 1 Pulse Width Modulation & Clipping Boundary (Byte 25).
3. Battery 5.C: DCO 2 Tone Mod Waveshaping & Harmonics Profile (Byte 28).
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import sys
import time
from typing import Dict, List, Optional, Tuple

import numpy as np
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deepmind_device import DeepMindDevice
from deepmind_live_parity import render_software, SCRATCH_DIR
from init_patch import create_stripped_patch
from compare import to_mono, to_db


# ---------------------------------------------------------------------------
# Local DSP helpers (THD analysis) — based on vcf_resonance_lab.py
# ---------------------------------------------------------------------------

def extract_harmonic_peak(
    audio_mono: np.ndarray,
    sr: int,
    target_hz: float,
    search_half_width_hz: float = 25.0,
) -> Tuple[float, float]:
    """Finds exact peak frequency and level (dBFS) within a frequency window."""
    if len(audio_mono) < 4096:
        return 0.0, -120.0
    win = np.hanning(len(audio_mono))
    fft_spec = np.abs(np.fft.rfft(audio_mono * win))
    freqs = np.fft.rfftfreq(len(audio_mono), 1.0 / sr)
    mask = (freqs >= max(10.0, target_hz - search_half_width_hz)) & (
        freqs <= (target_hz + search_half_width_hz)
    )
    if not np.any(mask):
        return target_hz, -120.0
    sub_freqs = freqs[mask]
    sub_spec = fft_spec[mask]
    peak_idx = int(np.argmax(sub_spec))
    peak_freq = float(sub_freqs[peak_idx])
    peak_mag = (float(sub_spec[peak_idx]) * 2.0) / len(audio_mono)
    peak_db = to_db(peak_mag)
    return peak_freq, peak_db


def calculate_thd(
    audio_mono: np.ndarray,
    sr: int,
    expected_f0: float,
    num_harmonics: int = 5,
) -> Tuple[float, Dict]:
    """Calculates Total Harmonic Distortion (THD) and harmonic amplitudes.

    Returns:
        (thd_pct, harmonics_dict)
    """
    f0_actual, a0_db = extract_harmonic_peak(audio_mono, sr, expected_f0, search_half_width_hz=40.0)
    a0_lin = 10.0 ** (a0_db / 20.0)
    if a0_lin < 1e-5:
        return 0.0, {"f0_hz": expected_f0, "f0_db": -120.0, "thd_pct": 0.0}
    harmonic_mags = []
    harmonics_dict: Dict = {"f0_hz": f0_actual, "f0_db": a0_db}
    for h in range(2, num_harmonics + 1):
        target_h = f0_actual * h
        if target_h >= sr * 0.48:
            break
        h_freq, h_db = extract_harmonic_peak(audio_mono, sr, target_h, search_half_width_hz=40.0)
        h_lin = 10.0 ** (h_db / 20.0)
        harmonic_mags.append(h_lin)
        harmonics_dict[f"h{h}_db"] = h_db
        harmonics_dict[f"h{h}_rel_db"] = h_db - a0_db
    sum_sq = sum(m ** 2 for m in harmonic_mags)
    thd_pct = (math.sqrt(sum_sq) / a0_lin) * 100.0
    harmonics_dict["thd_pct"] = round(thd_pct, 2)
    return thd_pct, harmonics_dict

OSC_SCRATCH_DIR = os.path.join(SCRATCH_DIR, "osc_wave")


def ensure_osc_scratch_dir():
    os.makedirs(OSC_SCRATCH_DIR, exist_ok=True)


def calculate_spectral_rolloff(audio_mono: np.ndarray, sr: int, percentile: float = 0.85) -> float:
    """Calculates spectral rolloff frequency in Hertz."""
    if len(audio_mono) < 512:
        return 0.0
    win = np.hanning(len(audio_mono))
    spec = np.abs(np.fft.rfft(audio_mono * win))
    freqs = np.fft.rfftfreq(len(audio_mono), 1.0 / sr)
    cum_energy = np.cumsum(spec)
    total_energy = cum_energy[-1]
    if total_energy <= 1e-9:
        return 0.0
    idx = np.where(cum_energy >= total_energy * percentile)[0]
    return float(freqs[idx[0]]) if len(idx) > 0 else 0.0


def run_noise_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 5.A: Noise Spectrum Density & Level (Byte 33)."""
    print("\n" + "=" * 70)
    print(" BATTERY 5.A: ANALOG NOISE SPECTRUM & LEVEL (Byte 33)")
    print("=" * 70)
    print("Muting all DCOs | VCF Open (255) | Sweeping Noise Level...\n")

    noise_values = [0, 48, 96, 144, 192, 255]
    results = []

    for val in noise_values:
        p = create_stripped_patch(base_patch, cutoff=255)
        # Mute DCOs
        p[14] = 1
        p[18] = 0 # Square OFF
        p[19] = 0 # Saw OFF
        p[26] = 0 # OSC2 OFF
        p[33] = val # Noise Level

        # VCA Gate
        p[53] = 0
        p[54] = 0
        p[55] = 255
        p[56] = 10
        p[80] = 255
        p[81] = 255
        p[82] = 0

        dev.send_edit_buffer(p)
        time.sleep(0.20)

        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=1.0, tail_sec=0.1, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)
        hw_sub = hw_mono[int(sr * 0.15) : int(sr * 0.85)]
        hw_rms = float(np.sqrt(np.mean(hw_sub**2)))
        hw_rolloff = calculate_spectral_rolloff(hw_sub, sr, 0.85)

        bin_path = os.path.join(OSC_SCRATCH_DIR, f"patch_noise_{val}.bin")
        with open(bin_path, "wb") as f:
            f.write(p)
        sw_base = os.path.join(OSC_SCRATCH_DIR, f"sw_noise_{val}")
        render_software(bin_path, note=60, vel=100, hold=1.0, tail=0.1, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)
        sw_sub = sw_mono[int(sr * 0.15) : int(sr * 0.85)]
        sw_rms = float(np.sqrt(np.mean(sw_sub**2)))
        sw_rolloff = calculate_spectral_rolloff(sw_sub, sr, 0.85)

        print(f"Noise {val:3d}: HW RMS = {hw_rms:.5f} (Rolloff 85% = {hw_rolloff:6.1f} Hz) | SW RMS = {sw_rms:.5f} (Rolloff = {sw_rolloff:6.1f} Hz)")

        results.append({
            "battery": "5.A_noise",
            "noise_fader": val,
            "hw_rms": round(hw_rms, 6),
            "sw_rms": round(sw_rms, 6),
            "hw_rolloff_hz": round(hw_rolloff, 1),
            "sw_rolloff_hz": round(sw_rolloff, 1),
        })

    return results


def run_pwm_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 5.B: DCO 1 Pulse Width Modulation & Clipping Boundary (Byte 25)."""
    print("\n" + "=" * 70)
    print(" BATTERY 5.B: DCO 1 PWM & PULSE WIDTH CLIPPING BOUNDARY (Byte 25)")
    print("=" * 70)
    print("DCO 1 Pulse ON (Square OFF, Saw OFF, OSC2 OFF) | Sweeping PWM Amount...\n")

    pwm_values = [0, 48, 96, 144, 192, 220, 240, 255]
    results = []

    for val in pwm_values:
        p = create_stripped_patch(base_patch, cutoff=255)
        # DCO 1 Pulse ON
        p[14] = 1 # 8'
        p[18] = 1 # Pulse/Square ON
        p[19] = 0 # Saw OFF
        p[26] = 0 # OSC2 OFF
        p[33] = 0 # Noise OFF

        # PWM Source Manual (0) or LFO1
        p[16] = 0 # Manual PW
        p[25] = val # PWM Amount / Manual Pulse Width

        dev.send_edit_buffer(p)
        time.sleep(0.20)

        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=0.8, tail_sec=0.1, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)
        hw_sub = hw_mono[int(sr * 0.15) : int(sr * 0.70)]
        hw_rms = float(np.sqrt(np.mean(hw_sub**2)))
        hw_max = float(np.max(np.abs(hw_sub)))

        bin_path = os.path.join(OSC_SCRATCH_DIR, f"patch_pwm_{val}.bin")
        with open(bin_path, "wb") as f:
            f.write(p)
        sw_base = os.path.join(OSC_SCRATCH_DIR, f"sw_pwm_{val}")
        render_software(bin_path, note=60, vel=100, hold=0.8, tail=0.1, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)
        sw_sub = sw_mono[int(sr * 0.15) : int(sr * 0.70)]
        sw_rms = float(np.sqrt(np.mean(sw_sub**2)))
        sw_max = float(np.max(np.abs(sw_sub)))

        print(f"PWM {val:3d}: HW RMS = {hw_rms:.4f} (Max = {hw_max:.3f}) | SW RMS = {sw_rms:.4f} (Max = {sw_max:.3f})")

        results.append({
            "battery": "5.B_pwm",
            "pwm_fader": val,
            "hw_rms": round(hw_rms, 5),
            "sw_rms": round(sw_rms, 5),
            "hw_max": round(hw_max, 4),
            "sw_max": round(sw_max, 4),
        })

    return results


def run_tone_mod_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 5.C: DCO 2 Tone Mod Waveshaping & Harmonics Profile (Byte 28)."""
    print("\n" + "=" * 70)
    print(" BATTERY 5.C: DCO 2 TONE MOD WAVESHAPING & HARMONICS (Byte 28)")
    print("=" * 70)
    print("DCO 1 OFF | DCO 2 ON (Square) | Sweeping osc2_tone_mod...\n")

    tone_values = [0, 48, 96, 144, 192, 255]
    results = []

    for val in tone_values:
        p = create_stripped_patch(base_patch, cutoff=255)
        # DCO 1 OFF, DCO 2 ON, Manual Tone Mod source
        p[14] = 1
        p[15] = 1   # Keytrack ON
        p[16] = 0   # Tone Mod mode = Manual
        p[17] = 0   # Tone Mod source = Manual
        p[18] = 0
        p[19] = 0
        p[26] = 255 # OSC2 Level 100%
        p[27] = 128 # Pitch 0 semitones (center 128)
        p[28] = val # Tone Mod Amount
        p[33] = 0   # Noise OFF

        dev.send_edit_buffer(p)
        time.sleep(0.20)

        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=0.8, tail_sec=0.1, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)
        hw_sub = hw_mono[int(sr * 0.15) : int(sr * 0.70)]
        hw_thd, _ = calculate_thd(hw_sub, sr, expected_f0=261.63)

        bin_path = os.path.join(OSC_SCRATCH_DIR, f"patch_tonemod_{val}.bin")
        with open(bin_path, "wb") as f:
            f.write(p)
        sw_base = os.path.join(OSC_SCRATCH_DIR, f"sw_tonemod_{val}")
        render_software(bin_path, note=60, vel=100, hold=0.8, tail=0.1, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)
        sw_sub = sw_mono[int(sr * 0.15) : int(sr * 0.70)]
        sw_thd, _ = calculate_thd(sw_sub, sr, expected_f0=261.63)

        print(f"ToneMod {val:3d}: HW THD = {hw_thd:6.2f} % | SW THD = {sw_thd:6.2f} % | Delta = {hw_thd - sw_thd:+6.2f} %")

        results.append({
            "battery": "5.C_tone_mod",
            "tonemod_fader": val,
            "hw_thd_pct": round(hw_thd, 2),
            "sw_thd_pct": round(sw_thd, 2),
            "delta_thd_pct": round(hw_thd - sw_thd, 2),
        })

    return results


def main():
    parser = argparse.ArgumentParser(description="Bloque 5: Oscillator Wave Laboratory")
    parser.add_argument("--battery", type=str, default="all", choices=["A", "B", "C", "all"],
                        help="Which battery to run: A=Noise, B=PWM, C=ToneMod, all=Complete Battery")
    parser.add_argument("--sr", type=int, default=44100, help="Sample rate")
    args = parser.parse_args()

    ensure_osc_scratch_dir()
    dev = DeepMindDevice()
    dev._find_audio_device(dev.audio_device_match)

    if not dev.is_connected() or dev.audio_device_index is None:
        print("[ERROR] DeepMind 12 or AudioBox USB not connected.")
        return 1

    print("Fetching base patch from hardware Edit Buffer...")
    base_patch = dev.fetch_edit_buffer()
    if base_patch is None:
        print("[ERROR] Could not fetch patch.")
        return 1

    all_results = []
    try:
        if args.battery in ("A", "all"):
            all_results.extend(run_noise_battery(dev, base_patch, sr=args.sr))

        if args.battery in ("B", "all"):
            all_results.extend(run_pwm_battery(dev, base_patch, sr=args.sr))

        if args.battery in ("C", "all"):
            all_results.extend(run_tone_mod_battery(dev, base_patch, sr=args.sr))

        out_json = os.path.join(OSC_SCRATCH_DIR, "osc_wave_forensic_report.json")
        with open(out_json, "w") as f:
            json.dump(all_results, f, indent=2)

        out_csv = os.path.join(OSC_SCRATCH_DIR, "osc_wave_forensic_report.csv")
        with open(out_csv, "w", newline="") as f:
            if all_results:
                fieldnames = sorted(list(set().union(*(d.keys() for d in all_results))))
                w = csv.DictWriter(f, fieldnames=fieldnames)
                w.writeheader()
                w.writerows(all_results)

        print("\n" + "=" * 70)
        print(f"[OK] Bloque 5: Oscillator Wave Complete!")
        print(f"     Report JSON: {out_json}")
        print(f"     Report CSV:  {out_csv}")
        print("=" * 70)

    finally:
        print("\nRestoring original patch to hardware Edit Buffer...")
        dev.send_edit_buffer(base_patch)
        time.sleep(0.1)
        dev.close()
        print("[OK] Synthesizer patch restored.")

    return 0


if __name__ == "__main__":
    sys.exit(main() or 0)
