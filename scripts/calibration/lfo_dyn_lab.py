#!/usr/bin/env python3
"""Bloque 3: Osciladores de Baja Frecuencia (LFO 1 & LFO 2 Forensic Lab).

Tests the physical LFO modulators in Behringer DeepMind 12 vs ABDEep:
1. Battery 3.A: LFO Frequency Scaling Law (Rate fader 0..255 -> measured Hz).
2. Battery 3.B: LFO Delay Inception Time (Delay fader 0..255 -> fade-in time in ms).
3. Battery 3.C: LFO Waveshaping & Slew Rate (Sine, Tri, Square, Slew time constant).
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
from deepmind_live_parity import render_software, SCRATCH_DIR, ensure_scratch_dir
from init_patch import create_stripped_patch
from compare import to_db, to_mono

LFO_SCRATCH_DIR = os.path.join(SCRATCH_DIR, "lfo")


def ensure_lfo_scratch_dir():
    os.makedirs(LFO_SCRATCH_DIR, exist_ok=True)


def demodulate_pitch_lfo_rate(audio_mono: np.ndarray, sr: int, expected_f0: float = 261.63) -> Tuple[float, float]:
    """Demodulates FM vibrato on carrier to extract the modulating LFO rate in Hz.

    Uses zero-crossing instantaneous period tracking or Hilbert phase derivative,
    followed by FFT of the frequency trajectory to find the fundamental LFO rate.
    """
    if len(audio_mono) < 4096:
        return 0.0, 0.0

    # 1. Zero-crossings of the carrier (e.g. ~261 Hz)
    # Bandpass filter around carrier to clean noise
    # Simple zero-crossing period detector:
    sign_changes = np.where(np.diff(np.signbit(audio_mono)))[0]
    if len(sign_changes) < 20:
        return 0.0, 0.0

    # Times and half-periods
    t_mid = (sign_changes[:-1] + sign_changes[1:]) / (2.0 * sr)
    half_periods = np.diff(sign_changes) / sr
    inst_freq = 0.5 / np.maximum(half_periods, 1e-6)

    # Filter out wild outliers from noise / zero amplitude
    valid_mask = (inst_freq > expected_f0 * 0.5) & (inst_freq < expected_f0 * 2.0)
    if np.sum(valid_mask) < 20:
        return 0.0, 0.0

    t_valid = t_mid[valid_mask]
    f_valid = inst_freq[valid_mask]

    # Uniform resampling of the instantaneous frequency curve (e.g. at 500 Hz sample rate)
    resamp_sr = 500.0
    t_uniform = np.arange(t_valid[0], t_valid[-1], 1.0 / resamp_sr)
    if len(t_uniform) < 128:
        return 0.0, 0.0

    f_uniform = np.interp(t_uniform, t_valid, f_valid)

    # Remove DC (the carrier frequency itself)
    f_ac = f_uniform - np.mean(f_uniform)

    # Calculate LFO peak-to-peak depth in semitones/Hz
    depth_hz = (float(np.percentile(f_uniform, 95)) - float(np.percentile(f_uniform, 5))) / 2.0

    # FFT of modulating trajectory
    win = np.hanning(len(f_ac))
    fft_spec = np.abs(np.fft.rfft(f_ac * win))
    fft_freqs = np.fft.rfftfreq(len(f_ac), 1.0 / resamp_sr)

    # Find dominant peak between 0.02 Hz and 100 Hz
    mask = (fft_freqs >= 0.02) & (fft_freqs <= 90.0)
    if not np.any(mask):
        return 0.0, depth_hz

    sub_spec = fft_spec[mask]
    sub_freqs = fft_freqs[mask]
    peak_idx = int(np.argmax(sub_spec))
    lfo_rate_hz = float(sub_freqs[peak_idx])

    return lfo_rate_hz, depth_hz


def measure_lfo_delay_time(audio_mono: np.ndarray, sr: int, expected_lfo_hz: float = 5.0) -> float:
    """Measures the delay time (in ms) from Note-On before LFO modulation starts swelling."""
    # Demodulate instantaneous frequency
    sign_changes = np.where(np.diff(np.signbit(audio_mono)))[0]
    if len(sign_changes) < 40:
        return 0.0

    t_mid = (sign_changes[:-1] + sign_changes[1:]) / (2.0 * sr)
    half_periods = np.diff(sign_changes) / sr
    inst_freq = 0.5 / np.maximum(half_periods, 1e-6)

    # Windowed variance / modulation envelope over time
    win_pts = max(10, int(sr / (expected_lfo_hz * 20.0)))
    resamp_sr = 500.0
    t_uniform = np.arange(t_mid[0], t_mid[-1], 1.0 / resamp_sr)
    f_uniform = np.interp(t_uniform, t_mid, inst_freq)

    # Local standard deviation of pitch (modulation envelope)
    kernel_len = int(resamp_sr / expected_lfo_hz)  # 1 cycle window
    if kernel_len < 4 or len(f_uniform) <= kernel_len:
        return 0.0

    mod_env = np.array([np.std(f_uniform[max(0, i - kernel_len // 2) : min(len(f_uniform), i + kernel_len // 2)])
                        for i in range(len(f_uniform))])

    peak_mod = float(np.max(mod_env))
    if peak_mod < 0.5:
        return 0.0

    # Time when modulation reaches 10% of full depth
    th_10 = 0.10 * peak_mod
    cross = np.where(mod_env >= th_10)[0]
    if len(cross) == 0:
        return 0.0

    delay_ms = float(t_uniform[cross[0]]) * 1000.0
    return delay_ms


def build_clinical_lfo_patch(
    base_patch: bytearray,
    lfo_num: int = 1, # 1 or 2
    rate: int = 128,
    delay: int = 0,
    shape: int = 1,   # 0=Sine, 1=Tri, 2=Square
    slew: int = 0,
    pitch_mod_depth: int = 140, # High depth for clean demodulation
) -> bytearray:
    """Prepares clinical test patch routing LFO to DCO1 Pitch directly."""
    p = create_stripped_patch(base_patch, cutoff=255)

    # 1. DCO 1 Saw ON, 8' range
    p[14] = 1   # 8'
    p[18] = 0   # Square OFF
    p[19] = 1   # Saw ON
    p[26] = 0   # OSC2 Muted
    p[33] = 0   # Noise Muted

    # 2. Hardwired Pitch Mod
    p[21] = pitch_mod_depth # OSC 1 Pitch Mod Depth
    p[22] = 0 if lfo_num == 1 else 1 # 0=LFO1, 1=LFO2

    # 3. LFO 1 parameters
    if lfo_num == 1:
        p[0] = max(0, min(255, rate))
        p[1] = max(0, min(255, delay))
        p[2] = shape
        p[3] = 1   # Key Sync = ON (consistent phase on Note On)
        p[4] = 0   # Arp Sync = OFF
        p[6] = slew
    else:
        p[7] = max(0, min(255, rate))
        p[8] = max(0, min(255, delay))
        p[9] = shape
        p[10] = 1  # Key Sync = ON
        p[11] = 0  # Arp Sync = OFF
        p[13] = slew

    # 4. VCF Open & Clean
    p[39] = 255
    p[40] = 0
    p[41] = 0
    p[42] = 0
    p[49] = 0

    # 5. VCA Full Sustain
    p[53] = 0   # Att 0
    p[54] = 0   # Dec 0
    p[55] = 255 # Sus 100%
    p[56] = 20  # Rel
    p[80] = 255
    p[81] = 255
    p[82] = 0

    return p


def run_rate_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 3.A: LFO Frequency Scaling Law (Rate fader 0..255)."""
    print("\n" + "=" * 70)
    print(" BATTERY 3.A: LFO FREQUENCY SCALING LAW (Fader 0..255 -> Measured Hz)")
    print("=" * 70)
    print("DCO1 Saw -> Hardwired Pitch Mod (LFO 1 Tri) -> Direct FM Demodulation")
    print("Measuring exact cycle frequencies in Hertz across 8 index points...\n")

    # Range of rates to sweep
    # For rate 0, a cycle takes ~20-25s, so we test starting at 32 up to 255, and inspect 0 with 10s hold.
    rate_values = [0, 32, 64, 96, 128, 160, 200, 255]
    results = []

    for val in rate_values:
        patch = build_clinical_lfo_patch(base_patch, lfo_num=1, rate=val, delay=0, shape=1)

        # Adapt hold time to LFO rate: very slow LFOs need longer observation windows
        if val == 0:
            hold_sec = 6.0
        elif val < 64:
            hold_sec = 4.0
        elif val < 128:
            hold_sec = 2.5
        else:
            hold_sec = 1.8

        dev.send_edit_buffer(patch)
        time.sleep(0.20)
        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=hold_sec, tail_sec=0.2, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)
        hw_wav = os.path.join(LFO_SCRATCH_DIR, f"hw_lfo_rate_{val}.wav")
        sf.write(hw_wav, hw_audio, sr)

        bin_path = os.path.join(LFO_SCRATCH_DIR, f"patch_lfo_rate_{val}.bin")
        with open(bin_path, "wb") as f:
            f.write(patch)
        sw_base = os.path.join(LFO_SCRATCH_DIR, f"sw_lfo_rate_{val}")
        render_software(bin_path, note=60, vel=100, hold=hold_sec, tail=0.2, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)

        hw_hz, hw_depth = demodulate_pitch_lfo_rate(hw_mono, sr)
        sw_hz, sw_depth = demodulate_pitch_lfo_rate(sw_mono, sr)

        # Theoretical frequency from spec formula: 0.041 * exp(7.374747 * t)
        t = val / 255.0
        theory_hz = 0.041 * math.exp(7.374747 * t)

        print(f"Rate {val:3d} (t={t:.3f}): HW = {hw_hz:7.3f} Hz | SW = {sw_hz:7.3f} Hz | Theory = {theory_hz:7.3f} Hz | Depth = {hw_depth:4.1f} Hz")

        results.append({
            "battery": "3.A_rate",
            "rate_fader": val,
            "t_ratio": round(t, 4),
            "hw_rate_hz": round(hw_hz, 4),
            "sw_rate_hz": round(sw_hz, 4),
            "theory_rate_hz": round(theory_hz, 4),
            "hw_depth_hz": round(hw_depth, 2),
        })

    return results


def run_delay_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 3.B: LFO Delay Inception Time."""
    print("\n" + "=" * 70)
    print(" BATTERY 3.B: LFO DELAY INCEPTION TIME (Fader 0..255)")
    print("=" * 70)
    print("LFO Rate fixed at 140 (~5 Hz) | Sweeping lfo1_delay across 6 points...\n")

    delay_values = [0, 40, 80, 128, 180, 240]
    results = []

    for val in delay_values:
        patch = build_clinical_lfo_patch(base_patch, lfo_num=1, rate=140, delay=val, shape=1)
        hold_sec = 3.5

        dev.send_edit_buffer(patch)
        time.sleep(0.20)
        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=hold_sec, tail_sec=0.2, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)
        hw_wav = os.path.join(LFO_SCRATCH_DIR, f"hw_lfo_delay_{val}.wav")
        sf.write(hw_wav, hw_audio, sr)

        bin_path = os.path.join(LFO_SCRATCH_DIR, f"patch_lfo_delay_{val}.bin")
        with open(bin_path, "wb") as f:
            f.write(patch)
        sw_base = os.path.join(LFO_SCRATCH_DIR, f"sw_lfo_delay_{val}")
        render_software(bin_path, note=60, vel=100, hold=hold_sec, tail=0.2, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)

        hw_delay_ms = measure_lfo_delay_time(hw_mono, sr, expected_lfo_hz=5.0)
        sw_delay_ms = measure_lfo_delay_time(sw_mono, sr, expected_lfo_hz=5.0)

        print(f"Delay {val:3d}: HW Delay = {hw_delay_ms:7.1f} ms | SW Delay = {sw_delay_ms:7.1f} ms | Delta = {hw_delay_ms - sw_delay_ms:+7.1f} ms")

        results.append({
            "battery": "3.B_delay",
            "delay_fader": val,
            "hw_delay_ms": round(hw_delay_ms, 2),
            "sw_delay_ms": round(sw_delay_ms, 2),
            "delta_ms": round(hw_delay_ms - sw_delay_ms, 2),
        })

    return results


def main():
    parser = argparse.ArgumentParser(description="Bloque 3: LFO Dynamic Laboratory")
    parser.add_argument("--battery", type=str, default="all", choices=["A", "B", "all"],
                        help="Which battery to run: A=Rate, B=Delay, all=Complete Battery")
    parser.add_argument("--sr", type=int, default=44100, help="Sample rate")
    args = parser.parse_args()

    ensure_lfo_scratch_dir()
    dev = DeepMindDevice()
    dev._find_audio_device(dev.audio_device_match)

    if not dev.is_connected() or dev.audio_device_index is None:
        print("[ERROR] DeepMind 12 or Audio interface (AudioBox USB) not connected.")
        return 1

    print("Fetching base patch from hardware...")
    base_patch = dev.fetch_edit_buffer()
    if base_patch is None:
        print("[ERROR] Could not fetch patch from DeepMind.")
        return 1

    all_results = []
    try:
        if args.battery in ("A", "all"):
            all_results.extend(run_rate_battery(dev, base_patch, sr=args.sr))

        if args.battery in ("B", "all"):
            all_results.extend(run_delay_battery(dev, base_patch, sr=args.sr))

        out_json = os.path.join(LFO_SCRATCH_DIR, "lfo_dyn_forensic_report.json")
        with open(out_json, "w") as f:
            json.dump(all_results, f, indent=2)

        out_csv = os.path.join(LFO_SCRATCH_DIR, "lfo_dyn_forensic_report.csv")
        with open(out_csv, "w", newline="") as f:
            if all_results:
                fieldnames = sorted(list(set().union(*(d.keys() for d in all_results))))
                w = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
                w.writeheader()
                w.writerows(all_results)

        print("\n" + "=" * 70)
        print(f"[OK] Bloque 3: LFO Laboratory Complete!")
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
