#!/usr/bin/env python3
"""VCF Resonance & Self-Oscillation Forensic Calibration Laboratory.

Tests the physical Roland IR3109 filter in Behringer DeepMind 12 vs ABDEep:
1. Gain Compensation & Bass Drop: fundamental attenuation vs resonance.
2. 2-Pole (12 dB/oct) vs 4-Pole (24 dB/oct) slope and behavior.
3. Thermal Noise Excitation & Self-Oscillation onset (muted oscillators).
4. Nonlinear Saturation & Harmonic Clipping (THD of self-oscillation tone).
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

RESONANCE_SCRATCH_DIR = os.path.join(SCRATCH_DIR, "resonance")


def ensure_res_scratch_dir():
    os.makedirs(RESONANCE_SCRATCH_DIR, exist_ok=True)


def extract_harmonic_peak(
    audio_mono: np.ndarray,
    sr: int,
    target_hz: float,
    search_half_width_hz: float = 25.0,
) -> Tuple[float, float]:
    """Finds exact peak frequency and level (dBFS) within a frequency window."""
    if len(audio_mono) < 4096:
        return 0.0, -120.0

    # FFT with Hann window over 1 second sustain segment
    win = np.hanning(len(audio_mono))
    fft_spec = np.abs(np.fft.rfft(audio_mono * win))
    freqs = np.fft.rfftfreq(len(audio_mono), 1.0 / sr)

    # Window mask
    mask = (freqs >= max(10.0, target_hz - search_half_width_hz)) & (
        freqs <= (target_hz + search_half_width_hz)
    )
    if not np.any(mask):
        return target_hz, -120.0

    sub_freqs = freqs[mask]
    sub_spec = fft_spec[mask]
    peak_idx = int(np.argmax(sub_spec))
    peak_freq = float(sub_freqs[peak_idx])

    # Calibrated peak amplitude in dBFS (Hann coherent gain correction = 2.0)
    peak_mag = (float(sub_spec[peak_idx]) * 2.0) / len(audio_mono)
    peak_db = to_db(peak_mag)
    return peak_freq, peak_db


def calculate_thd(
    audio_mono: np.ndarray,
    sr: int,
    f0_hz: float,
    num_harmonics: int = 5,
) -> Tuple[float, Dict[str, float]]:
    """Calculates Total Harmonic Distortion (THD) and harmonic amplitudes."""
    f0_actual, a0_db = extract_harmonic_peak(audio_mono, sr, f0_hz, search_half_width_hz=40.0)
    a0_lin = 10.0 ** (a0_db / 20.0)

    if a0_lin < 1e-5:
        return 0.0, {"f0_hz": f0_hz, "f0_db": -120.0, "thd_pct": 0.0}

    harmonic_mags = []
    harmonics_dict = {"f0_hz": f0_actual, "f0_db": a0_db}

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


def build_clinical_patch(
    base_patch: bytearray,
    cutoff: int = 130,
    resonance: int = 0,
    pole_mode: int = 0, # 0 = 4-pole, 1 = 2-pole
    mute_oscillators: bool = False,
) -> bytearray:
    """Prepares clinical test patch with zero modulations or FX interference."""
    p = create_stripped_patch(base_patch, cutoff=cutoff)
    p[41] = resonance
    p[42] = 0  # VCF Env Depth = 0 (unipolar 0%, ZERO envelope modulation!)
    p[64] = 0  # VCF Env Sustain = 0
    p[51] = pole_mode

    if mute_oscillators:
        p[18] = 0  # Square OFF
        p[19] = 0  # Saw OFF
        p[26] = 0  # OSC2 Level = 0
        p[33] = 0  # Noise Level = 0
    else:
        p[18] = 0  # Square OFF
        p[19] = 1  # Saw ON
        p[26] = 0  # OSC2 Level = 0
        p[33] = 0  # Noise Level = 0

    return p


def extract_dominant_tone(audio_mono: np.ndarray, sr: int) -> Tuple[float, float]:
    """Finds the frequency and peak level of the dominant tone in audio."""
    if len(audio_mono) < 4096:
        return 0.0, -120.0
    win = np.hanning(len(audio_mono))
    fft_spec = np.abs(np.fft.rfft(audio_mono * win))
    freqs = np.fft.rfftfreq(len(audio_mono), 1.0 / sr)
    # Ignore DC and sub-rumble (< 80 Hz)
    mask = freqs >= 80.0
    if not np.any(mask):
        return 0.0, -120.0
    sub_f = freqs[mask]
    sub_spec = fft_spec[mask]
    peak_idx = int(np.argmax(sub_spec))
    peak_freq = float(sub_f[peak_idx])
    peak_mag = (float(sub_spec[peak_idx]) * 2.0) / len(audio_mono)
    return peak_freq, to_db(peak_mag)


def run_gain_comp_test(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Test 1: Gain Compensation & Bass Drop (Fundamental attenuation vs resonance)."""
    print("\n" + "=" * 70)
    print(" TEST 1: GAIN COMPENSATION & BASS DROP (OTA Headroom Compression)")
    print("=" * 70)
    print("Cutoff = 130 (~1.2 kHz) | Note = 60 (C4 = 261.63 Hz) | 4-Pole 24dB/oct")
    print("Measuring fundamental (261 Hz) drop and peak boost as Resonance scales 0..210\n")

    res_values = [0, 32, 64, 96, 128, 160, 192, 210]
    results = []

    f0_target = 261.63
    fc_target = 1200.0

    hw_f0_ref = None
    sw_f0_ref = None

    for val in res_values:
        patch = build_clinical_patch(base_patch, cutoff=130, resonance=val, pole_mode=0)

        # 1. Hardware
        dev.send_edit_buffer(patch)
        time.sleep(0.12)
        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=1.0, tail_sec=0.4, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)
        hw_wav = os.path.join(RESONANCE_SCRATCH_DIR, f"hw_gaincomp_res_{val}.wav")
        sf.write(hw_wav, hw_audio, sr)

        # 2. Software
        bin_path = os.path.join(RESONANCE_SCRATCH_DIR, f"patch_gaincomp_res_{val}.bin")
        with open(bin_path, "wb") as f:
            f.write(patch)
        sw_base = os.path.join(RESONANCE_SCRATCH_DIR, f"sw_gaincomp_res_{val}")
        render_software(bin_path, note=60, vel=100, hold=1.0, tail=0.4, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)

        # 3. Peak extractions
        _, hw_f0_db = extract_harmonic_peak(hw_mono, sr, f0_target)
        _, sw_f0_db = extract_harmonic_peak(sw_mono, sr, f0_target)
        hw_peak_hz, hw_peak_db = extract_harmonic_peak(hw_mono, sr, fc_target, search_half_width_hz=400.0)
        sw_peak_hz, sw_peak_db = extract_harmonic_peak(sw_mono, sr, fc_target, search_half_width_hz=400.0)

        hw_rms = to_db(float(np.sqrt(np.mean(hw_mono ** 2))))
        sw_rms = to_db(float(np.sqrt(np.mean(sw_mono ** 2))))

        if hw_f0_ref is None:
            hw_f0_ref = hw_f0_db
            sw_f0_ref = sw_f0_db

        hw_f0_drop = hw_f0_db - hw_f0_ref
        sw_f0_drop = sw_f0_db - sw_f0_ref

        print(f"Res {val:3d}: HW f0 drop: {hw_f0_drop:+6.2f} dB (peak: {hw_peak_db:5.1f} dB @ {hw_peak_hz:5.0f} Hz) | "
              f"SW f0 drop: {sw_f0_drop:+6.2f} dB (peak: {sw_peak_db:5.1f} dB @ {sw_peak_hz:5.0f} Hz) | RMS Delta: {hw_rms - sw_rms:+5.2f} dB")

        results.append({
            "test": "gain_compensation",
            "resonance": val,
            "hw_f0_db": round(hw_f0_db, 2),
            "sw_f0_db": round(sw_f0_db, 2),
            "hw_f0_drop_db": round(hw_f0_drop, 2),
            "sw_f0_drop_db": round(sw_f0_drop, 2),
            "drop_error_db": round(hw_f0_drop - sw_f0_drop, 2),
            "hw_peak_hz": round(hw_peak_hz, 1),
            "sw_peak_hz": round(sw_peak_hz, 1),
            "hw_peak_db": round(hw_peak_db, 2),
            "sw_peak_db": round(sw_peak_db, 2),
            "hw_rms_db": round(hw_rms, 2),
            "sw_rms_db": round(sw_rms, 2),
        })

    return results


def run_pole_mode_test(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Test 2: 2-Pole (12 dB/oct) vs 4-Pole (24 dB/oct) Slope & Resonant Ceiling."""
    print("\n" + "=" * 70)
    print(" TEST 2: 2-POLE (12 dB/oct) vs 4-POLE (24 dB/oct) COMPARISON")
    print("=" * 70)

    results = []
    f0_target = 261.63

    for pole_mode, pole_name in [(0, "4-Pole (24dB)"), (1, "2-Pole (12dB)")]:
        print(f"\n--- Testing Mode: {pole_name} ---")
        for res in [0, 128, 200, 240]:
            patch = build_clinical_patch(base_patch, cutoff=130, resonance=res, pole_mode=pole_mode)

            dev.send_edit_buffer(patch)
            time.sleep(0.12)
            hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=1.0, tail_sec=0.4, sample_rate=sr)
            hw_mono = to_mono(hw_audio, channel=0)

            bin_path = os.path.join(RESONANCE_SCRATCH_DIR, f"patch_pole{pole_mode}_res_{res}.bin")
            with open(bin_path, "wb") as f:
                f.write(patch)
            sw_base = os.path.join(RESONANCE_SCRATCH_DIR, f"sw_pole{pole_mode}_res_{res}")
            render_software(bin_path, note=60, vel=100, hold=1.0, tail=0.4, sr=sr, out_base=sw_base)
            sw_audio, _ = sf.read(sw_base + ".wav")
            sw_mono = to_mono(sw_audio, channel=0)

            # Measure slope: compare 2.6 kHz harmonic (10th) vs 5.2 kHz harmonic (20th)
            _, hw_h10_db = extract_harmonic_peak(hw_mono, sr, f0_target * 10, search_half_width_hz=60.0)
            _, hw_h20_db = extract_harmonic_peak(hw_mono, sr, f0_target * 20, search_half_width_hz=80.0)
            hw_slope_db_oct = hw_h20_db - hw_h10_db

            _, sw_h10_db = extract_harmonic_peak(sw_mono, sr, f0_target * 10, search_half_width_hz=60.0)
            _, sw_h20_db = extract_harmonic_peak(sw_mono, sr, f0_target * 20, search_half_width_hz=80.0)
            sw_slope_db_oct = sw_h20_db - sw_h10_db

            hw_rms = to_db(float(np.sqrt(np.mean(hw_mono ** 2))))
            sw_rms = to_db(float(np.sqrt(np.mean(sw_mono ** 2))))

            print(f"[{pole_name}] Res {res:3d}: HW Slope: {hw_slope_db_oct:5.1f} dB/oct | SW Slope: {sw_slope_db_oct:5.1f} dB/oct | HW RMS: {hw_rms:5.1f} dB | SW RMS: {sw_rms:5.1f} dB")

            results.append({
                "test": "pole_mode",
                "pole_mode": pole_mode,
                "pole_name": pole_name,
                "resonance": res,
                "hw_slope_db_oct": round(hw_slope_db_oct, 2),
                "sw_slope_db_oct": round(sw_slope_db_oct, 2),
                "hw_rms_db": round(hw_rms, 2),
                "sw_rms_db": round(sw_rms, 2),
            })

    return results


def run_self_osc_test(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Test 3: Thermal Noise Excitation & Self-Oscillation Onset (Muted Oscillators)."""
    print("\n" + "=" * 70)
    print(" TEST 3: SELF-OSCILLATION ONSET THRESHOLD (Oscillators Muted)")
    print("=" * 70)
    print("DCO1 = OFF | DCO2 = OFF | Noise = OFF | Cutoff = 130 (~1.2 kHz)")
    print("Measuring whether filter starts singing from thermal noise alone...\n")

    res_values = [140, 160, 175, 185, 195, 205, 215, 230, 255]
    results = []

    for val in res_values:
        patch = build_clinical_patch(base_patch, cutoff=130, resonance=val, pole_mode=0, mute_oscillators=True)

        dev.send_edit_buffer(patch)
        time.sleep(0.12)
        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=1.2, tail_sec=0.4, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)
        hw_wav = os.path.join(RESONANCE_SCRATCH_DIR, f"hw_selfosc_res_{val}.wav")
        sf.write(hw_wav, hw_audio, sr)

        bin_path = os.path.join(RESONANCE_SCRATCH_DIR, f"patch_selfosc_res_{val}.bin")
        with open(bin_path, "wb") as f:
            f.write(patch)
        sw_base = os.path.join(RESONANCE_SCRATCH_DIR, f"sw_selfosc_res_{val}")
        render_software(bin_path, note=60, vel=100, hold=1.2, tail=0.4, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)

        hw_peak_hz, hw_peak_db = extract_dominant_tone(hw_mono, sr)
        sw_peak_hz, sw_peak_db = extract_dominant_tone(sw_mono, sr)

        hw_rms = to_db(float(np.sqrt(np.mean(hw_mono ** 2))))
        sw_rms = to_db(float(np.sqrt(np.mean(sw_mono ** 2))))

        hw_oscillating = (hw_rms > -40.0) and (hw_peak_db > -35.0)
        sw_oscillating = (sw_rms > -40.0) and (sw_peak_db > -35.0)

        hw_status = f"OSCILLATING ({hw_peak_hz:.1f} Hz, {hw_peak_db:.1f} dBFS)" if hw_oscillating else "SILENT/NOISE"
        sw_status = f"OSCILLATING ({sw_peak_hz:.1f} Hz, {sw_peak_db:.1f} dBFS)" if sw_oscillating else "SILENT/NOISE"

        print(f"Res {val:3d}: HW -> {hw_status:38s} | SW -> {sw_status:38s}")

        results.append({
            "test": "self_oscillation",
            "resonance": val,
            "hw_oscillating": hw_oscillating,
            "sw_oscillating": sw_oscillating,
            "hw_peak_hz": round(hw_peak_hz, 1) if hw_oscillating else 0.0,
            "sw_peak_hz": round(sw_peak_hz, 1) if sw_oscillating else 0.0,
            "hw_peak_db": round(hw_peak_db, 2),
            "sw_peak_db": round(sw_peak_db, 2),
            "hw_rms_db": round(hw_rms, 2),
            "sw_rms_db": round(sw_rms, 2),
        })

    return results


def run_saturation_thd_test(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Test 4: Nonlinear Saturation & Harmonic Clipping (THD of self-oscillating tone)."""
    print("\n" + "=" * 70)
    print(" TEST 4: NONLINEAR SATURATION & HARMONIC CLIPPING (THD Spectrum)")
    print("=" * 70)
    print("Measuring 3rd & 5th harmonic distortion on self-oscillating sine wave at Res = 230, 245, 255\n")

    res_values = [230, 245, 255]
    results = []

    for val in res_values:
        patch = build_clinical_patch(base_patch, cutoff=130, resonance=val, pole_mode=0, mute_oscillators=True)

        dev.send_edit_buffer(patch)
        time.sleep(0.15)
        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=1.5, tail_sec=0.5, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)

        bin_path = os.path.join(RESONANCE_SCRATCH_DIR, f"patch_thd_res_{val}.bin")
        with open(bin_path, "wb") as f:
            f.write(patch)
        sw_base = os.path.join(RESONANCE_SCRATCH_DIR, f"sw_thd_res_{val}")
        render_software(bin_path, note=60, vel=100, hold=1.5, tail=0.5, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)

        # Detect tone fundamental
        hw_f0, hw_f0_db = extract_dominant_tone(hw_mono, sr)
        sw_f0, sw_f0_db = extract_dominant_tone(sw_mono, sr)

        hw_thd, hw_dict = calculate_thd(hw_mono, sr, hw_f0 if hw_f0 > 0 else 1200.0)
        sw_thd, sw_dict = calculate_thd(sw_mono, sr, sw_f0 if sw_f0 > 0 else 1200.0)

        h3_hw = hw_dict.get("h3_rel_db", -120.0)
        h3_sw = sw_dict.get("h3_rel_db", -120.0)
        h5_hw = hw_dict.get("h5_rel_db", -120.0)
        h5_sw = sw_dict.get("h5_rel_db", -120.0)

        print(f"Res {val:3d}: HW THD = {hw_thd:5.2f}% (3rd: {h3_hw:+5.1f} dBc, 5th: {h5_hw:+5.1f} dBc) | "
              f"SW THD = {sw_thd:5.2f}% (3rd: {h3_sw:+5.1f} dBc, 5th: {h5_sw:+5.1f} dBc)")

        results.append({
            "test": "saturation_thd",
            "resonance": val,
            "hw_f0_hz": round(hw_f0, 1),
            "sw_f0_hz": round(sw_f0, 1),
            "hw_thd_pct": hw_thd,
            "sw_thd_pct": sw_thd,
            "hw_h3_rel_db": round(h3_hw, 2),
            "sw_h3_rel_db": round(h3_sw, 2),
            "hw_h5_rel_db": round(h5_hw, 2),
            "sw_h5_rel_db": round(h5_sw, 2),
        })

    return results


def main():
    parser = argparse.ArgumentParser(description="VCF Resonance & Self-Oscillation Forensic Lab")
    parser.add_argument("--test", type=str, default="all", choices=["1", "2", "3", "4", "all"],
                        help="Which test to run: 1=GainComp, 2=PoleMode, 3=SelfOsc, 4=Saturation, all=Complete Battery")
    parser.add_argument("--sr", type=int, default=44100, help="Sample rate")
    args = parser.parse_args()

    ensure_res_scratch_dir()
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
        if args.test in ("1", "all"):
            all_results.extend(run_gain_comp_test(dev, base_patch, sr=args.sr))

        if args.test in ("2", "all"):
            all_results.extend(run_pole_mode_test(dev, base_patch, sr=args.sr))

        if args.test in ("3", "all"):
            all_results.extend(run_self_osc_test(dev, base_patch, sr=args.sr))

        if args.test in ("4", "all"):
            all_results.extend(run_saturation_thd_test(dev, base_patch, sr=args.sr))

        # Save consolidated JSON and CSV
        out_json = os.path.join(RESONANCE_SCRATCH_DIR, "vcf_resonance_forensic_report.json")
        with open(out_json, "w") as f:
            json.dump(all_results, f, indent=2)

        out_csv = os.path.join(RESONANCE_SCRATCH_DIR, "vcf_resonance_forensic_report.csv")
        with open(out_csv, "w", newline="") as f:
            if all_results:
                fieldnames = sorted(list(set().union(*(d.keys() for d in all_results))))
                w = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
                w.writeheader()
                w.writerows(all_results)

        print("\n" + "=" * 70)
        print(f"[OK] VCF Resonance Laboratory Battery Complete!")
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
