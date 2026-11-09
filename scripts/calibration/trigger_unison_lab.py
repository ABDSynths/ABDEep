#!/usr/bin/env python3
"""Bloque 7: Trigger Modes, Envelope Retriggering & Unison Densities.

Measures hardware response of:
1. Battery 7.A: VCF & VCA Envelope Trigger Modes (Bytes 57 & 66: Normal, LFO, Loop, Seq).
2. Battery 7.B: Unison Voice Mode Densities & Detune Cancellation (Bytes 85 & 87).
3. Battery 7.C: Pitch Modulation Wheel & Aftertouch Sensitivity Curves.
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

ADV_SCRATCH_DIR = os.path.join(SCRATCH_DIR, "trigger_unison")


def ensure_adv_scratch_dir():
    os.makedirs(ADV_SCRATCH_DIR, exist_ok=True)


def run_trigger_mode_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 7.A: VCF Env Trigger Modes (Byte 66)."""
    print("\n" + "=" * 70)
    print(" BATTERY 7.A: ENVELOPE TRIGGER MODES (Byte 66: 0=Normal, 1=LFO, 2=Loop, 3=Seq)")
    print("=" * 70)

    # Trigger modes: 0=Key, 1=LFO, 2=Loop, 3=Seq
    modes = [0, 1, 2]
    mode_names = {0: "Key (Normal)", 1: "LFO1 Retrigger", 2: "Looping Envelope"}
    results = []

    for mode in modes:
        t_start = datetime.now(timezone.utc).isoformat()
        p = create_stripped_patch(base_patch, cutoff=120)
        # Activar envolvente 2 hacia VCF
        p[42] = 200 # Env Depth
        p[62] = 20  # Attack corto
        p[63] = 40  # Decay medio
        p[64] = 0   # Sustain 0
        p[65] = 20  # Release corto
        p[66] = mode # Trigger Mode

        # Configurar LFO 1 para que retrigger funcione a ~2 Hz si mode==1
        p[0] = 120 # LFO1 Rate

        dev.send_edit_buffer(p)
        time.sleep(0.20)

        # Grabar nota sostenida 1.5s
        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=1.5, tail_sec=0.2, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)
        hw_rms = float(np.sqrt(np.mean(hw_mono**2)))

        bin_path = os.path.join(ADV_SCRATCH_DIR, f"patch_trig_{mode}.bin")
        with open(bin_path, "wb") as f:
            f.write(p)
        sw_base = os.path.join(ADV_SCRATCH_DIR, f"sw_trig_{mode}")
        render_software(bin_path, note=60, vel=100, hold=1.5, tail=0.2, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)
        sw_rms = float(np.sqrt(np.mean(sw_mono**2)))

        print(f"Mode {mode} ({mode_names[mode]}): HW RMS = {hw_rms:.5f} | SW RMS = {sw_rms:.5f}")

        results.append({
            "battery": "7.A_trigger_mode",
            "timestamp_utc": t_start,
            "trigger_mode": mode,
            "mode_name": mode_names[mode],
            "hw_rms": round(hw_rms, 6),
            "sw_rms": round(sw_rms, 6),
        })

    return results


def run_unison_density_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 7.B: Unison Voice Mode Densities & Detune (Bytes 85 & 87)."""
    print("\n" + "=" * 70)
    print(" BATTERY 7.B: UNISON VOICE MODES (0=Poly, 1=Uni2, 3=Uni4, 5=Uni12) & DETUNE")
    print("=" * 70)

    # 0=Poly, 1=Uni2, 3=Uni4, 5=Uni12
    voice_modes = [0, 1, 3, 5]
    mode_labels = {0: "Poly 12", 1: "Unison 2", 3: "Unison 4", 5: "Unison 12"}
    results = []

    for vmode in voice_modes:
        for detune in [0, 128, 255]:
            t_start = datetime.now(timezone.utc).isoformat()
            p = create_stripped_patch(base_patch, cutoff=255)
            p[85] = vmode   # Voice Mode
            p[87] = detune  # Unison Detune

            dev.send_edit_buffer(p)
            time.sleep(0.20)

            hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=1.0, tail_sec=0.2, sample_rate=sr)
            hw_mono = to_mono(hw_audio, channel=0)
            hw_sub = hw_mono[int(sr * 0.15) : int(sr * 0.85)]
            hw_rms = float(np.sqrt(np.mean(hw_sub**2)))
            hw_crest = float(np.max(np.abs(hw_sub)) / (hw_rms + 1e-9))

            bin_path = os.path.join(ADV_SCRATCH_DIR, f"patch_uni_{vmode}_det_{detune}.bin")
            with open(bin_path, "wb") as f:
                f.write(p)
            sw_base = os.path.join(ADV_SCRATCH_DIR, f"sw_uni_{vmode}_det_{detune}")
            render_software(bin_path, note=60, vel=100, hold=1.0, tail=0.2, sr=sr, out_base=sw_base)
            sw_audio, _ = sf.read(sw_base + ".wav")
            if sw_audio.ndim > 1 and sw_audio.shape[1] >= 2:
                sw_sub_l = sw_audio[int(sr * 0.15) : int(sr * 0.85), 0]
                sw_sub_r = sw_audio[int(sr * 0.15) : int(sr * 0.85), 1]
                sw_rms_l = float(np.sqrt(np.mean(sw_sub_l**2)))
                sw_rms_r = float(np.sqrt(np.mean(sw_sub_r**2)))
                sw_rms = float(np.sqrt(0.5 * (sw_rms_l**2 + sw_rms_r**2)))
                sw_peak = float(max(np.max(np.abs(sw_sub_l)), np.max(np.abs(sw_sub_r))))
                sw_crest = float(sw_peak / (sw_rms + 1e-9))
            else:
                sw_mono = to_mono(sw_audio, channel=0)
                sw_sub = sw_mono[int(sr * 0.15) : int(sr * 0.85)]
                sw_rms = float(np.sqrt(np.mean(sw_sub**2)))
                sw_crest = float(np.max(np.abs(sw_sub)) / (sw_rms + 1e-9))

            print(f"Mode {mode_labels[vmode]} Detune {detune:3d}: HW RMS = {hw_rms:.4f} (Crest {hw_crest:.2f}) | SW RMS = {sw_rms:.4f} (Crest {sw_crest:.2f})")

            results.append({
                "battery": "7.B_unison",
                "timestamp_utc": t_start,
                "voice_mode": vmode,
                "voice_mode_name": mode_labels[vmode],
                "unison_detune": detune,
                "hw_rms": round(hw_rms, 5),
                "sw_rms": round(sw_rms, 5),
                "hw_crest_factor": round(hw_crest, 2),
                "sw_crest_factor": round(sw_crest, 2),
            })

    return results


def main():
    parser = argparse.ArgumentParser(description="Bloque 7: Trigger Modes & Unison Densities")
    parser.add_argument("--battery", type=str, default="all", choices=["A", "B", "all"],
                        help="Battery: A=Trigger, B=Unison, all=Complete")
    parser.add_argument("--sr", type=int, default=44100, help="Sample rate")
    args = parser.parse_args()

    ensure_adv_scratch_dir()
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
            all_results.extend(run_trigger_mode_battery(dev, base_patch, sr=args.sr))

        if args.battery in ("B", "all"):
            all_results.extend(run_unison_density_battery(dev, base_patch, sr=args.sr))

        out_json = os.path.join(ADV_SCRATCH_DIR, "trigger_unison_forensic_report.json")
        with open(out_json, "w") as f:
            json.dump(all_results, f, indent=2)

        out_csv = os.path.join(ADV_SCRATCH_DIR, "trigger_unison_forensic_report.csv")
        with open(out_csv, "w", newline="") as f:
            if all_results:
                fieldnames = sorted(list(set().union(*(d.keys() for d in all_results))))
                w = csv.DictWriter(f, fieldnames=fieldnames)
                w.writeheader()
                w.writerows(all_results)

        print("\n" + "=" * 70)
        print(f"[OK] Bloque 7: Trigger Modes & Unison Complete!")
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
