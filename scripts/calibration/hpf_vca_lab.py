#!/usr/bin/env python3
"""Bloque 6: High-Pass Filter, Bass Boost & VCA Stage Laboratory.

Acoustic measurements on Behringer DeepMind 12 vs ABDEep software engine:
1. Battery 6.A: HPF Cutoff Frequency & Slope (Byte 40).
2. Battery 6.B: HPF Bass Boost Shelf (Byte 52).
3. Battery 6.C: VCA Velocity Sensitivity & Levels (Byte 80, 81, 82).
4. Battery 6.D: VCA Pan Spread & Voice Spatial Distribution (Byte 83).
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import sys
import time
from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple

import numpy as np
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deepmind_device import DeepMindDevice
from deepmind_live_parity import render_software, SCRATCH_DIR
from init_patch import create_stripped_patch
from compare import to_mono, to_db

HPF_SCRATCH_DIR = os.path.join(SCRATCH_DIR, "hpf_vca")


def ensure_hpf_scratch_dir():
    os.makedirs(HPF_SCRATCH_DIR, exist_ok=True)


def calculate_band_energy(audio_mono: np.ndarray, sr: int, low_hz: float, high_hz: float) -> float:
    """Calculates RMS energy in a specific frequency band [low_hz, high_hz]."""
    if len(audio_mono) < 1024:
        return 0.0
    win = np.hanning(len(audio_mono))
    fft_spec = np.abs(np.fft.rfft(audio_mono * win))
    freqs = np.fft.rfftfreq(len(audio_mono), 1.0 / sr)
    mask = (freqs >= low_hz) & (freqs <= high_hz)
    if not np.any(mask):
        return 0.0
    return float(np.sqrt(np.mean(fft_spec[mask] ** 2)))


def run_hpf_cutoff_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 6.A: HPF Cutoff Frequency & Slope (Byte 40)."""
    print("\n" + "=" * 70)
    print(" BATTERY 6.A: HPF CUTOFF FREQUENCY & SLOPE (Byte 40)")
    print("=" * 70)
    print("Excitador: DCO 1 Saw | VCF Abierto (255) | Sweeping hpf_cutoff...\n")

    hpf_values = [0, 32, 64, 96, 128, 160, 200, 255]
    results = []

    for val in hpf_values:
        t_start = datetime.now(timezone.utc).isoformat()
        p = create_stripped_patch(base_patch, cutoff=255)
        p[40] = val  # HPF Cutoff
        p[52] = 0    # Bass Boost OFF

        dev.send_edit_buffer(p)
        time.sleep(0.20)

        # Grabar nota C2 (bajos prominentes para ver atenuación del HPF)
        hw_audio = dev.play_and_record(note=36, velocity=100, hold_sec=1.0, tail_sec=0.2, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)
        hw_sub = hw_mono[int(sr * 0.15) : int(sr * 0.85)]

        # Energías en graves (<150Hz) y globales
        hw_sub_bass = calculate_band_energy(hw_sub, sr, 20.0, 150.0)
        hw_total_rms = float(np.sqrt(np.mean(hw_sub**2)))

        bin_path = os.path.join(HPF_SCRATCH_DIR, f"patch_hpf_{val}.bin")
        with open(bin_path, "wb") as f:
            f.write(p)
        sw_base = os.path.join(HPF_SCRATCH_DIR, f"sw_hpf_{val}")
        render_software(bin_path, note=36, vel=100, hold=1.0, tail=0.2, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)
        sw_sub = sw_mono[int(sr * 0.15) : int(sr * 0.85)]
        sw_sub_bass = calculate_band_energy(sw_sub, sr, 20.0, 150.0)
        sw_total_rms = float(np.sqrt(np.mean(sw_sub**2)))

        print(f"HPF {val:3d}: HW SubBass = {hw_sub_bass:8.5f} (RMS {hw_total_rms:.4f}) | SW SubBass = {sw_sub_bass:8.5f} (RMS {sw_total_rms:.4f})")

        results.append({
            "battery": "6.A_hpf_cutoff",
            "timestamp_utc": t_start,
            "hpf_fader": val,
            "hw_sub_bass_energy": round(hw_sub_bass, 6),
            "sw_sub_bass_energy": round(sw_sub_bass, 6),
            "hw_total_rms": round(hw_total_rms, 5),
            "sw_total_rms": round(sw_total_rms, 5),
        })

    return results


def run_bass_boost_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 6.B: HPF Bass Boost Shelf (Byte 52)."""
    print("\n" + "=" * 70)
    print(" BATTERY 6.B: HPF BASS BOOST SHELF (Byte 52)")
    print("=" * 70)
    print("Midiendo realce en graves con Boost OFF (0) vs ON (1)...\n")

    results = []
    for boost in [0, 1]:
        t_start = datetime.now(timezone.utc).isoformat()
        p = create_stripped_patch(base_patch, cutoff=255)
        p[40] = 0     # HPF Cutoff 0
        p[52] = boost # Bass Boost

        dev.send_edit_buffer(p)
        time.sleep(0.20)

        hw_audio = dev.play_and_record(note=36, velocity=100, hold_sec=1.0, tail_sec=0.2, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)
        hw_sub = hw_mono[int(sr * 0.15) : int(sr * 0.85)]
        hw_bass = calculate_band_energy(hw_sub, sr, 30.0, 120.0)
        hw_rms = float(np.sqrt(np.mean(hw_sub**2)))

        bin_path = os.path.join(HPF_SCRATCH_DIR, f"patch_boost_{boost}.bin")
        with open(bin_path, "wb") as f:
            f.write(p)
        sw_base = os.path.join(HPF_SCRATCH_DIR, f"sw_boost_{boost}")
        render_software(bin_path, note=36, vel=100, hold=1.0, tail=0.2, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)
        sw_sub = sw_mono[int(sr * 0.15) : int(sr * 0.85)]
        sw_bass = calculate_band_energy(sw_sub, sr, 30.0, 120.0)
        sw_rms = float(np.sqrt(np.mean(sw_sub**2)))

        print(f"Bass Boost {boost}: HW 30-120Hz = {hw_bass:8.5f} (RMS {hw_rms:.4f}) | SW 30-120Hz = {sw_bass:8.5f} (RMS {sw_rms:.4f})")

        results.append({
            "battery": "6.B_bass_boost",
            "timestamp_utc": t_start,
            "boost_enabled": boost,
            "hw_bass_energy": round(hw_bass, 6),
            "sw_bass_energy": round(sw_bass, 6),
            "hw_rms": round(hw_rms, 5),
            "sw_rms": round(sw_rms, 5),
        })

    return results


def run_vca_velocity_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 6.C: VCA Velocity Sensitivity (Byte 82)."""
    print("\n" + "=" * 70)
    print(" BATTERY 6.C: VCA VELOCITY SENSITIVITY (Byte 82)")
    print("=" * 70)
    print("Fijando vca_vel_sens al maximo (255) y barriendo velocidades MIDI...\n")

    vel_points = [20, 45, 70, 95, 127]
    results = []

    p = create_stripped_patch(base_patch, cutoff=255)
    p[80] = 255 # VCA Level
    p[81] = 255 # VCA Env Depth
    p[82] = 255 # VCA Vel Sens 100%

    dev.send_edit_buffer(p)
    time.sleep(0.20)

    bin_path = os.path.join(HPF_SCRATCH_DIR, "patch_vca_vel.bin")
    with open(bin_path, "wb") as f:
        f.write(p)

    for vel in vel_points:
        t_start = datetime.now(timezone.utc).isoformat()
        hw_audio = dev.play_and_record(note=60, velocity=vel, hold_sec=0.7, tail_sec=0.1, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)
        hw_sub = hw_mono[int(sr * 0.15) : int(sr * 0.60)]
        hw_rms = float(np.sqrt(np.mean(hw_sub**2)))

        sw_base = os.path.join(HPF_SCRATCH_DIR, f"sw_vel_{vel}")
        render_software(bin_path, note=60, vel=vel, hold=0.7, tail=0.1, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)
        sw_sub = sw_mono[int(sr * 0.15) : int(sr * 0.60)]
        sw_rms = float(np.sqrt(np.mean(sw_sub**2)))

        print(f"Vel {vel:3d}: HW RMS = {hw_rms:.5f} | SW RMS = {sw_rms:.5f}")

        results.append({
            "battery": "6.C_vca_vel",
            "timestamp_utc": t_start,
            "midi_velocity": vel,
            "hw_rms": round(hw_rms, 6),
            "sw_rms": round(sw_rms, 6),
        })

    return results


def run_vca_pan_spread_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 6.D: VCA Pan Spread & Voice Spatial Distribution (Byte 83)."""
    print("\n" + "=" * 70)
    print(" BATTERY 6.D: VCA PAN SPREAD (Byte 83) & MULTI-VOICE SPATIAL WIDTH")
    print("=" * 70)
    print("Midiendo ráfaga de 12 notas consecutivas con Pan Spread = 0 vs 255...\n")

    results = []
    for spread_val in [0, 255]:
        p = create_stripped_patch(base_patch, cutoff=255)
        p[83] = spread_val # Pan Spread
        dev.send_edit_buffer(p)
        time.sleep(0.20)

        # Ráfaga de 6 notas round-robin
        for note_idx in range(6):
            t_start = datetime.now(timezone.utc).isoformat()
            hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=0.5, tail_sec=0.1, sample_rate=sr)
            # Analizar Canal L (ch 0)
            hw_l = to_mono(hw_audio, channel=0)
            rms_l = float(np.sqrt(np.mean(hw_l[int(sr*0.1):int(sr*0.4)]**2)))

            print(f"Spread {spread_val:3d} | Nota {note_idx+1}/6: Canal L RMS = {rms_l:.5f}")

            results.append({
                "battery": "6.D_pan_spread",
                "timestamp_utc": t_start,
                "pan_spread_fader": spread_val,
                "voice_shot_index": note_idx,
                "ch_l_rms": round(rms_l, 6),
            })
            time.sleep(0.05)

    return results


def main():
    parser = argparse.ArgumentParser(description="Bloque 6: HPF, Bass Boost & VCA Laboratory")
    parser.add_argument("--battery", type=str, default="all", choices=["A", "B", "C", "D", "all"],
                        help="Battery: A=HPF Cutoff, B=BassBoost, C=Velocity, D=PanSpread, all=Complete")
    parser.add_argument("--sr", type=int, default=44100, help="Sample rate")
    args = parser.parse_args()

    ensure_hpf_scratch_dir()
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
            all_results.extend(run_hpf_cutoff_battery(dev, base_patch, sr=args.sr))

        if args.battery in ("B", "all"):
            all_results.extend(run_bass_boost_battery(dev, base_patch, sr=args.sr))

        if args.battery in ("C", "all"):
            all_results.extend(run_vca_velocity_battery(dev, base_patch, sr=args.sr))

        if args.battery in ("D", "all"):
            all_results.extend(run_vca_pan_spread_battery(dev, base_patch, sr=args.sr))

        out_json = os.path.join(HPF_SCRATCH_DIR, "hpf_vca_forensic_report.json")
        with open(out_json, "w") as f:
            json.dump(all_results, f, indent=2)

        out_csv = os.path.join(HPF_SCRATCH_DIR, "hpf_vca_forensic_report.csv")
        with open(out_csv, "w", newline="") as f:
            if all_results:
                fieldnames = sorted(list(set().union(*(d.keys() for d in all_results))))
                w = csv.DictWriter(f, fieldnames=fieldnames)
                w.writeheader()
                w.writerows(all_results)

        print("\n" + "=" * 70)
        print(f"[OK] Bloque 6: HPF, Bass Boost & VCA Complete!")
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
