#!/usr/bin/env python3
"""Bloque 4: Modulaciones y Dispersion Analogica Multi-Voz (Voice Variance Lab).

Mide empiricamente en el sintetizador hardware Behringer DeepMind 12 fisico:
1. Bateria 4.A: Dispersion del Key Tracking a traves de las 12 tarjetas analogicas de voz
   (Rafaga Round-Robin de 12 notas consecutivas en C3, C4, C5, C6).
2. Bateria 4.B: Excursion Bipolar/Unipolar de la Envolvente de Filtro (vcf_env_depth).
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
from compare import to_mono

VOICE_SCRATCH_DIR = os.path.join(SCRATCH_DIR, "mod_voice")


def ensure_voice_scratch_dir():
    os.makedirs(VOICE_SCRATCH_DIR, exist_ok=True)


def calculate_spectral_centroid(audio_mono: np.ndarray, sr: int) -> float:
    """Calculates spectral centroid in Hertz for a mono audio segment."""
    if len(audio_mono) < 512:
        return 0.0
    win = np.hanning(len(audio_mono))
    spec = np.abs(np.fft.rfft(audio_mono * win))
    freqs = np.fft.rfftfreq(len(audio_mono), 1.0 / sr)
    # Ignore sub-audio DC below 40 Hz
    mask = freqs >= 40.0
    s_sub = spec[mask]
    f_sub = freqs[mask]
    sum_s = np.sum(s_sub)
    if sum_s <= 1e-9:
        return 0.0
    return float(np.sum(s_sub * f_sub) / sum_s)


def build_clinical_mod_patch(
    base_patch: bytearray,
    cutoff: int = 100,
    resonance: int = 0,
    keytrack: int = 0,
    env_depth: int = 0,
    vcf_modwheel_lfo: int = 0,
    vcf_aftertouch_lfo: int = 0,
) -> bytearray:
    """Prepares clinical test patch for modulation and voice variance analysis."""
    p = create_stripped_patch(base_patch, cutoff=cutoff)

    # DCO 1 Saw ON, Level 100%
    p[14] = 1   # 8'
    p[18] = 0   # Square OFF
    p[19] = 1   # Saw ON
    p[26] = 0   # OSC2 Level = 0
    p[33] = 0   # Noise Level = 0

    # VCF parameters
    p[39] = max(0, min(255, cutoff))
    p[40] = 0   # HPF 0
    p[41] = max(0, min(255, resonance))
    p[42] = max(0, min(255, env_depth)) # VCF Env Depth
    p[49] = max(0, min(255, keytrack))  # Keytrack (0=0%, 255=100%)

    # Performance LFO mod depths (Bytes 47, 48)
    p[47] = max(0, min(255, vcf_aftertouch_lfo))
    p[48] = max(0, min(255, vcf_modwheel_lfo))

    # VCA Gate (Full Sustain, 0 Attack/Decay, minimal release)
    p[53] = 0
    p[54] = 0
    p[55] = 255
    p[56] = 10
    p[80] = 255
    p[81] = 255
    p[82] = 0
    p[83] = 0   # VCA Pan Spread = 0 (centered, prevents alternating L/R panning across voices!)
    p[85] = 0   # Voice Mode = 0 (Poly 12, Round-Robin allocation)

    return p


def run_keytrack_variance_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 4.A: Key Tracking Dispersion across the 12 physical analog voice cards."""
    print("\n" + "=" * 70)
    print(" BATTERY 4.A: MULTI-VOICE KEY TRACKING DISPERSION (12 Analog Cards)")
    print("=" * 70)
    print("Sweeping C3 (48), C4 (60), C5 (72), C6 (84) with 12 sequential notes per pitch...")
    print("Voice Allocator Round-Robin cycles through all 12 physical filter circuits.\n")

    test_notes = [48, 60, 72, 84]
    results = []

    # Two passes: Keytrack = 0% vs Keytrack = 100%
    for kt_val in [0, 255]:
        kt_label = "KT_0" if kt_val == 0 else "KT_100"
        print(f"--- Testing Key Tracking = {kt_val} ({kt_label}) ---")
        patch = build_clinical_mod_patch(base_patch, cutoff=110, resonance=0, keytrack=kt_val)
        dev.send_edit_buffer(patch)
        time.sleep(0.20)

        for note in test_notes:
            centroids_hw = []

            # Save patch bin for software render comparison
            bin_path = os.path.join(VOICE_SCRATCH_DIR, f"patch_kt_{kt_label}_note_{note}.bin")
            with open(bin_path, "wb") as f:
                f.write(patch)

            sw_base = os.path.join(VOICE_SCRATCH_DIR, f"sw_kt_{kt_label}_note_{note}")
            render_software(bin_path, note=note, vel=100, hold=0.6, tail=0.1, sr=sr, out_base=sw_base)
            sw_audio, _ = sf.read(sw_base + ".wav")
            sw_mono = to_mono(sw_audio, channel=0)
            sw_sub = sw_mono[int(sr * 0.15) : int(sr * 0.50)]
            sw_centroid = calculate_spectral_centroid(sw_sub, sr)

            # Fire 12 consecutive notes to cycle through all 12 hardware voices
            for voice_idx in range(12):
                hw_audio = dev.play_and_record(note=note, velocity=100, hold_sec=0.6, tail_sec=0.1, sample_rate=sr)
                if hw_audio.ndim == 2 and hw_audio.shape[1] >= 2:
                    hw_sub_l = hw_audio[int(sr * 0.15) : int(sr * 0.50), 0]
                    hw_sub_r = hw_audio[int(sr * 0.15) : int(sr * 0.50), 1]
                    c_l = calculate_spectral_centroid(hw_sub_l, sr)
                    c_r = calculate_spectral_centroid(hw_sub_r, sr)
                    e_l = float(np.mean(hw_sub_l ** 2))
                    e_r = float(np.mean(hw_sub_r ** 2))
                    c_hw = (c_l * e_l + c_r * e_r) / max(e_l + e_r, 1e-12)
                else:
                    hw_mono = to_mono(hw_audio, channel=0)
                    hw_sub = hw_mono[int(sr * 0.15) : int(sr * 0.50)]
                    c_hw = calculate_spectral_centroid(hw_sub, sr)
                centroids_hw.append(c_hw)

            mu_hw = float(np.mean(centroids_hw))
            sigma_hw = float(np.std(centroids_hw))
            min_hw = float(np.min(centroids_hw))
            max_hw = float(np.max(centroids_hw))

            print(f"Note {note:2d}: HW Centroid mu = {mu_hw:6.1f} Hz | std = {sigma_hw:4.1f} Hz (Spread: {min_hw:.1f} - {max_hw:.1f} Hz) | SW = {sw_centroid:6.1f} Hz")

            results.append({
                "battery": "4.A_keytrack_variance",
                "keytrack_fader": kt_val,
                "note": note,
                "hw_mean_hz": round(mu_hw, 2),
                "hw_std_hz": round(sigma_hw, 2),
                "hw_min_hz": round(min_hw, 2),
                "hw_max_hz": round(max_hw, 2),
                "sw_centroid_hz": round(sw_centroid, 2),
                "delta_mean_hz": round(mu_hw - sw_centroid, 2),
            })

    return results


def run_env_depth_excursion_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 4.B: VCF Envelope Depth excursion (Byte 42)."""
    print("\n" + "=" * 70)
    print(" BATTERY 4.B: VCF ENVELOPE DEPTH EXCURSION (Byte 42)")
    print("=" * 70)
    print("Note C4 (60) | Cutoff = 80 | Sweeping vcf_env_depth across 6 points...\n")

    depth_values = [0, 48, 96, 144, 192, 255]
    results = []

    for depth in depth_values:
        patch = build_clinical_mod_patch(base_patch, cutoff=80, resonance=0, keytrack=0, env_depth=depth)
        # Give Envelope 2 (VCF Env) a dynamic shape: Attack ~200ms, Decay ~400ms, Sustain ~50%
        patch[62] = 64  # Env 2 Attack
        patch[63] = 96  # Env 2 Decay
        patch[64] = 128 # Env 2 Sustain
        patch[65] = 32  # Env 2 Release

        dev.send_edit_buffer(patch)
        time.sleep(0.20)

        # 3 repetitions across different voices to average
        c_list = []
        for _ in range(3):
            hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=1.2, tail_sec=0.2, sample_rate=sr)
            hw_mono = to_mono(hw_audio, channel=0)
            # Peak envelope excursion happens near 0.2s - 0.4s
            hw_peak_sub = hw_mono[int(sr * 0.15) : int(sr * 0.40)]
            c_list.append(calculate_spectral_centroid(hw_peak_sub, sr))

        hw_mean = float(np.mean(c_list))

        bin_path = os.path.join(VOICE_SCRATCH_DIR, f"patch_env_depth_{depth}.bin")
        with open(bin_path, "wb") as f:
            f.write(patch)
        sw_base = os.path.join(VOICE_SCRATCH_DIR, f"sw_env_depth_{depth}")
        render_software(bin_path, note=60, vel=100, hold=1.2, tail=0.2, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)
        sw_sub = sw_mono[int(sr * 0.15) : int(sr * 0.40)]
        sw_centroid = calculate_spectral_centroid(sw_sub, sr)

        print(f"Env Depth {depth:3d}: HW Peak Centroid = {hw_mean:6.1f} Hz | SW = {sw_centroid:6.1f} Hz | Delta = {hw_mean - sw_centroid:+6.1f} Hz")

        results.append({
            "battery": "4.B_env_depth",
            "env_depth_fader": depth,
            "hw_centroid_hz": round(hw_mean, 2),
            "sw_centroid_hz": round(sw_centroid, 2),
            "delta_hz": round(hw_mean - sw_centroid, 2),
        })

    return results


def main():
    parser = argparse.ArgumentParser(description="Bloque 4: Modulations & Voice Variance Lab")
    parser.add_argument("--battery", type=str, default="all", choices=["A", "B", "keytrack", "env_depth", "all"],
                        help="Which battery to run: A/keytrack=Keytrack, B/env_depth=Env Depth, all=Complete Battery")
    parser.add_argument("--sr", type=int, default=44100, help="Sample rate")
    args = parser.parse_args()

    ensure_voice_scratch_dir()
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
        dev.reset_controllers()
        time.sleep(0.10)

        if args.battery in ("A", "keytrack", "all"):
            all_results.extend(run_keytrack_variance_battery(dev, base_patch, sr=args.sr))

        if args.battery in ("B", "env_depth", "all"):
            all_results.extend(run_env_depth_excursion_battery(dev, base_patch, sr=args.sr))

        out_json = os.path.join(VOICE_SCRATCH_DIR, "mod_voice_forensic_report.json")
        with open(out_json, "w", encoding="utf-8") as f:
            json.dump(all_results, f, indent=2)

        out_csv = os.path.join(VOICE_SCRATCH_DIR, "mod_voice_forensic_report.csv")
        with open(out_csv, "w", newline="", encoding="utf-8") as f:
            if all_results:
                fieldnames = sorted(list(set().union(*(d.keys() for d in all_results))))
                w = csv.DictWriter(f, fieldnames=fieldnames)
                w.writeheader()
                w.writerows(all_results)

        print("\n" + "=" * 70)
        print("[OK] Bloque 4: Modulation & Voice Variance Complete!")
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
