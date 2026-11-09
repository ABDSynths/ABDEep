#!/usr/bin/env python3
"""Bloque 2: Dinámica y Curvatura de Envolventes (VCA & VCF Envelopes Forensic Lab).

Tests the physical envelope generators on the Behringer DeepMind 12 vs ABDEep:
1. Battery 2.A: Attack Curve & Rise Time (t_10% -> 90% across fader 0..255).
2. Battery 2.B: Decay & Release Curve (Fall time to -60 dB / 10% across fader 0..255).
3. Battery 2.C: Curve Modifiers (Attack Curve byte 58 modulation index & trajectory).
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

ENV_SCRATCH_DIR = os.path.join(SCRATCH_DIR, "envelopes")


def ensure_env_scratch_dir():
    os.makedirs(ENV_SCRATCH_DIR, exist_ok=True)


def extract_envelope(audio_mono: np.ndarray, sr: int, window_ms: float = 4.0) -> np.ndarray:
    """Computes smoothed amplitude envelope using moving average on rectified signal."""
    win_len = max(8, int(window_ms * sr / 1000.0))
    abs_sig = np.abs(audio_mono)
    kernel = np.ones(win_len) / win_len
    env = np.convolve(abs_sig, kernel, mode="same")
    return env


def measure_attack_time(audio_mono: np.ndarray, sr: int, pre_roll_sec: float = 0.03) -> Tuple[float, float, float]:
    """Measures t_10% -> 90% rise time in milliseconds, time to peak, and peak level."""
    env = extract_envelope(audio_mono, sr)
    start_idx = int(pre_roll_sec * sr)
    if len(env) <= start_idx:
        return 0.0, 0.0, -120.0
    sub_env = env[start_idx:]
    peak_val = float(np.max(sub_env))
    if peak_val < 1e-4:
        return 0.0, 0.0, -120.0
    peak_idx = start_idx + int(np.argmax(sub_env))

    th_10 = 0.10 * peak_val
    th_90 = 0.90 * peak_val

    cross_10 = np.where(sub_env >= th_10)[0]
    if len(cross_10) == 0:
        return 0.0, 0.0, to_db(peak_val)
    idx_10 = start_idx + cross_10[0]

    cross_90 = np.where(env[idx_10:peak_idx + 1] >= th_90)[0]
    if len(cross_90) == 0:
        idx_90 = peak_idx
    else:
        idx_90 = idx_10 + cross_90[0]

    rise_time_ms = (idx_90 - idx_10) / sr * 1000.0
    time_to_peak_ms = (peak_idx - idx_10) / sr * 1000.0
    peak_db = to_db(peak_val)
    return rise_time_ms, time_to_peak_ms, peak_db


def measure_decay_time(audio_mono: np.ndarray, sr: int, pre_roll_sec: float = 0.03) -> Tuple[float, float]:
    """Measures t_90% -> 10% decay time in milliseconds."""
    env = extract_envelope(audio_mono, sr)
    start_idx = int(pre_roll_sec * sr)
    sub_env = env[start_idx:]
    peak_val = float(np.max(sub_env))
    if peak_val < 1e-4:
        return 0.0, -120.0
    peak_idx = start_idx + int(np.argmax(sub_env))

    th_90 = 0.90 * peak_val
    th_10 = 0.10 * peak_val

    decay_segment = env[peak_idx:]
    cross_10 = np.where(decay_segment <= th_10)[0]
    if len(cross_10) == 0:
        decay_time_ms = len(decay_segment) / sr * 1000.0
    else:
        decay_time_ms = cross_10[0] / sr * 1000.0

    return decay_time_ms, to_db(peak_val)


def measure_release_time(audio_mono: np.ndarray, sr: int, note_off_sec: float = 1.0) -> Tuple[float, float]:
    """Measures t_release (from note-off to 10% amplitude) in milliseconds."""
    env = extract_envelope(audio_mono, sr)
    off_idx = int(note_off_sec * sr)
    if off_idx >= len(env):
        return 0.0, -120.0

    # Sustain level prior to note-off (averaged over 50 ms window before release)
    sus_window = env[max(0, off_idx - int(0.05 * sr)) : off_idx]
    sus_val = float(np.median(sus_window)) if len(sus_window) > 0 else float(env[off_idx])
    if sus_val < 1e-4:
        return 0.0, -120.0

    th_10 = 0.10 * sus_val
    rel_segment = env[off_idx:]
    cross_10 = np.where(rel_segment <= th_10)[0]
    if len(cross_10) == 0:
        release_time_ms = len(rel_segment) / sr * 1000.0
    else:
        release_time_ms = cross_10[0] / sr * 1000.0

    return release_time_ms, to_db(sus_val)


def measure_curve_trajectory(audio_mono: np.ndarray, sr: int, pre_roll_sec: float = 0.03) -> Tuple[float, str]:
    """Extracts normalized attack trajectory [0..1] and computes Area Under Curve (AUC).

    AUC = 0.50 -> Linear
    AUC > 0.50 -> Convex / Logarithmic / Fast initial rise
    AUC < 0.50 -> Concave / Exponential / Slow start
    """
    env = extract_envelope(audio_mono, sr)
    start_idx = int(pre_roll_sec * sr)
    sub_env = env[start_idx:]
    peak_val = float(np.max(sub_env))
    if peak_val < 1e-4:
        return 0.50, "SILENT"
    peak_idx = start_idx + int(np.argmax(sub_env))

    th_10 = 0.10 * peak_val
    th_90 = 0.90 * peak_val

    cross_10 = np.where(sub_env >= th_10)[0]
    if len(cross_10) == 0:
        return 0.50, "FLAT"
    idx_10 = start_idx + cross_10[0]

    cross_90 = np.where(env[idx_10:peak_idx + 1] >= th_90)[0]
    idx_90 = (idx_10 + cross_90[0]) if len(cross_90) > 0 else peak_idx

    segment = env[idx_10 : idx_90 + 1]
    if len(segment) < 4:
        return 0.50, "INSTANT"

    # Normalize segment to [0, 1] domain and [0, 1] range
    norm_traj = (segment - segment[0]) / max(1e-6, segment[-1] - segment[0])
    auc = float(np.mean(norm_traj))

    if auc > 0.58:
        shape = "LOGARITHMIC/CONVEX (Fast Rise)"
    elif auc < 0.42:
        shape = "EXPONENTIAL/CONCAVE (Slow Start)"
    else:
        shape = "LINEAR"

    return auc, shape


def build_clinical_env_patch(
    base_patch: bytearray,
    attack: int = 0,
    decay: int = 0,
    sustain: int = 255,
    release: int = 0,
    attack_curve: int = 128,
) -> bytearray:
    """Prepares neutral stimulus patch strictly isolating VCA Envelope 1."""
    p = create_stripped_patch(base_patch, cutoff=255)
    # 1. DCO 1 Saw ON, all else muted
    p[14] = 1   # 8'
    p[18] = 0   # Square OFF
    p[19] = 1   # Saw ON
    p[26] = 0   # OSC2 Level = 0
    p[33] = 0   # Noise = 0

    # 2. VCF Wide Open
    p[39] = 255 # Cutoff wide open
    p[40] = 0   # HPF open
    p[41] = 0   # Resonance = 0
    p[42] = 0   # VCF Env Depth = 0
    p[49] = 0   # Key Tracking = 0
    p[51] = 0   # 4-Pole 24dB

    # 3. VCA Full & Env Driven
    p[80] = 255 # VCA Level = 100%
    p[81] = 255 # VCA Env Depth = 100% (driven by Env 1)
    p[82] = 0   # Vel Sens = 0

    # 4. Envelope 1 (VCA)
    p[53] = max(0, min(255, attack))
    p[54] = max(0, min(255, decay))
    p[55] = max(0, min(255, sustain))
    p[56] = max(0, min(255, release))
    p[57] = 0   # Trigger Mode: Key
    p[58] = max(0, min(255, attack_curve))

    return p


def run_attack_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 2.A: Attack Curve & Rise Time (t_10% -> 90% in ms)."""
    print("\n" + "=" * 70)
    print(" BATTERY 2.A: VCA ATTACK CURVE & RISE TIME (Fader 0..255)")
    print("=" * 70)
    print("DCO1 Saw -> VCF Open (255) -> VCA Env 1 (Decay=0, Sus=255, Rel=0)")
    print("Measuring t_10%->90% rise time in milliseconds across 8 test points...\n")

    attack_values = [0, 32, 64, 96, 128, 160, 200, 255]
    results = []

    for val in attack_values:
        patch = build_clinical_env_patch(base_patch, attack=val, decay=0, sustain=255, release=0)

        # Longer hold for high attack values
        hold_sec = 2.5 if val < 200 else 4.5

        dev.send_edit_buffer(patch)
        time.sleep(0.20)
        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=hold_sec, tail_sec=0.3, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)
        hw_wav = os.path.join(ENV_SCRATCH_DIR, f"hw_attack_val_{val}.wav")
        sf.write(hw_wav, hw_audio, sr)

        bin_path = os.path.join(ENV_SCRATCH_DIR, f"patch_attack_val_{val}.bin")
        with open(bin_path, "wb") as f:
            f.write(patch)
        sw_base = os.path.join(ENV_SCRATCH_DIR, f"sw_attack_val_{val}")
        render_software(bin_path, note=60, vel=100, hold=hold_sec, tail=0.3, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)

        hw_rise_ms, hw_peak_ms, hw_db = measure_attack_time(hw_mono, sr)
        sw_rise_ms, sw_peak_ms, sw_db = measure_attack_time(sw_mono, sr)

        delta_ms = hw_rise_ms - sw_rise_ms
        ratio = (hw_rise_ms / sw_rise_ms) if sw_rise_ms > 0 else 1.0

        print(f"Attack {val:3d}: HW Rise = {hw_rise_ms:7.1f} ms (Peak @ {hw_peak_ms:7.1f} ms) | "
              f"SW Rise = {sw_rise_ms:7.1f} ms | Delta: {delta_ms:+7.1f} ms | HW/SW: {ratio:5.2f}x")

        results.append({
            "battery": "2.A_attack",
            "fader_val": val,
            "hw_rise_ms": round(hw_rise_ms, 2),
            "sw_rise_ms": round(sw_rise_ms, 2),
            "hw_time_to_peak_ms": round(hw_peak_ms, 2),
            "sw_time_to_peak_ms": round(sw_peak_ms, 2),
            "delta_ms": round(delta_ms, 2),
            "hw_to_sw_ratio": round(ratio, 2),
            "hw_peak_db": round(hw_db, 2),
            "sw_peak_db": round(sw_db, 2),
        })

    return results


def run_decay_release_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 2.B: Decay & Release Curve (Fall time across fader 0..255)."""
    print("\n" + "=" * 70)
    print(" BATTERY 2.B: VCA DECAY & RELEASE FALL TIME")
    print("=" * 70)

    results = []

    # 1. Decay Test (Attack=0, Sustain=0)
    print("--- 1. Decay Fall Time (Attack=0, Sustain=0) ---")
    decay_values = [0, 32, 64, 96, 128, 160, 200, 255]
    for val in decay_values:
        patch = build_clinical_env_patch(base_patch, attack=0, decay=val, sustain=0, release=0)
        hold_sec = 2.5 if val < 200 else 4.5

        dev.send_edit_buffer(patch)
        time.sleep(0.20)
        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=hold_sec, tail_sec=0.2, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)

        bin_path = os.path.join(ENV_SCRATCH_DIR, f"patch_decay_val_{val}.bin")
        with open(bin_path, "wb") as f:
            f.write(patch)
        sw_base = os.path.join(ENV_SCRATCH_DIR, f"sw_decay_val_{val}")
        render_software(bin_path, note=60, vel=100, hold=hold_sec, tail=0.2, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)

        hw_decay_ms, hw_db = measure_decay_time(hw_mono, sr)
        sw_decay_ms, sw_db = measure_decay_time(sw_mono, sr)
        delta_ms = hw_decay_ms - sw_decay_ms

        print(f"Decay  {val:3d}: HW Fall = {hw_decay_ms:7.1f} ms | SW Fall = {sw_decay_ms:7.1f} ms | Delta: {delta_ms:+7.1f} ms")

        results.append({
            "battery": "2.B_decay",
            "fader_val": val,
            "hw_fall_ms": round(hw_decay_ms, 2),
            "sw_fall_ms": round(sw_decay_ms, 2),
            "delta_ms": round(delta_ms, 2),
            "hw_peak_db": round(hw_db, 2),
            "sw_peak_db": round(sw_db, 2),
        })

    # 2. Release Test (Attack=0, Decay=0, Sustain=255, Note Off @ 1.0s)
    print("\n--- 2. Release Fall Time (Note Off @ 1.0s, Sustain=255) ---")
    release_values = [0, 32, 64, 96, 128, 160, 200, 255]
    for val in release_values:
        patch = build_clinical_env_patch(base_patch, attack=0, decay=0, sustain=255, release=val)
        tail_sec = 2.5 if val < 200 else 4.5

        dev.send_edit_buffer(patch)
        time.sleep(0.20)
        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=1.0, tail_sec=tail_sec, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)

        bin_path = os.path.join(ENV_SCRATCH_DIR, f"patch_release_val_{val}.bin")
        with open(bin_path, "wb") as f:
            f.write(patch)
        sw_base = os.path.join(ENV_SCRATCH_DIR, f"sw_release_val_{val}")
        render_software(bin_path, note=60, vel=100, hold=1.0, tail=tail_sec, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)

        hw_rel_ms, hw_db = measure_release_time(hw_mono, sr, note_off_sec=1.0)
        sw_rel_ms, sw_db = measure_release_time(sw_mono, sr, note_off_sec=1.0)
        delta_ms = hw_rel_ms - sw_rel_ms

        print(f"Release {val:3d}: HW Rel  = {hw_rel_ms:7.1f} ms | SW Rel  = {sw_rel_ms:7.1f} ms | Delta: {delta_ms:+7.1f} ms")

        results.append({
            "battery": "2.B_release",
            "fader_val": val,
            "hw_fall_ms": round(hw_rel_ms, 2),
            "sw_fall_ms": round(sw_rel_ms, 2),
            "delta_ms": round(delta_ms, 2),
            "hw_peak_db": round(hw_db, 2),
            "sw_peak_db": round(sw_db, 2),
        })

    return results


def run_curve_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 2.C: Envelope Curve Modifiers (Attack Curve byte 58 modulation index)."""
    print("\n" + "=" * 70)
    print(" BATTERY 2.C: ENVELOPE CURVE MODIFIERS (Byte 58 Trajectory Analysis)")
    print("=" * 70)
    print("Attack fixed at 128 (~medium) | Sweeping env1_attack_curve in [0, 32, 64, 128, 192, 255]")
    print("Evaluating Area Under Curve (AUC) & Profile (Linear / Log / Exp)...\n")

    curve_values = [0, 32, 64, 128, 192, 255]
    results = []

    for val in curve_values:
        patch = build_clinical_env_patch(base_patch, attack=128, decay=0, sustain=255, release=0, attack_curve=val)

        dev.send_edit_buffer(patch)
        time.sleep(0.20)
        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=2.5, tail_sec=0.2, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)

        bin_path = os.path.join(ENV_SCRATCH_DIR, f"patch_curve_val_{val}.bin")
        with open(bin_path, "wb") as f:
            f.write(patch)
        sw_base = os.path.join(ENV_SCRATCH_DIR, f"sw_curve_val_{val}")
        render_software(bin_path, note=60, vel=100, hold=2.5, tail=0.2, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)

        hw_auc, hw_shape = measure_curve_trajectory(hw_mono, sr)
        sw_auc, sw_shape = measure_curve_trajectory(sw_mono, sr)

        print(f"Curve {val:3d}: HW AUC = {hw_auc:.3f} ({hw_shape:32s}) | SW AUC = {sw_auc:.3f} ({sw_shape})")

        results.append({
            "battery": "2.C_curve",
            "curve_val": val,
            "hw_auc": round(hw_auc, 3),
            "sw_auc": round(sw_auc, 3),
            "hw_shape": hw_shape,
            "sw_shape": sw_shape,
        })

    return results


def main():
    parser = argparse.ArgumentParser(description="Bloque 2: VCA & VCF Envelopes Forensic Laboratory")
    parser.add_argument("--battery", type=str, default="all", choices=["A", "B", "C", "all"],
                        help="Which battery to run: A=Attack, B=Decay/Release, C=Curves, all=Complete Suite")
    parser.add_argument("--sr", type=int, default=44100, help="Sample rate")
    args = parser.parse_args()

    ensure_env_scratch_dir()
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
            all_results.extend(run_attack_battery(dev, base_patch, sr=args.sr))

        if args.battery in ("B", "all"):
            all_results.extend(run_decay_release_battery(dev, base_patch, sr=args.sr))

        if args.battery in ("C", "all"):
            all_results.extend(run_curve_battery(dev, base_patch, sr=args.sr))

        out_json = os.path.join(ENV_SCRATCH_DIR, "envelope_dyn_forensic_report.json")
        with open(out_json, "w") as f:
            json.dump(all_results, f, indent=2)

        out_csv = os.path.join(ENV_SCRATCH_DIR, "envelope_dyn_forensic_report.csv")
        with open(out_csv, "w", newline="") as f:
            if all_results:
                fieldnames = sorted(list(set().union(*(d.keys() for d in all_results))))
                w = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
                w.writeheader()
                w.writerows(all_results)

        print("\n" + "=" * 70)
        print(f"[OK] Bloque 2: Envelope Dynamic Laboratory Complete!")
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
