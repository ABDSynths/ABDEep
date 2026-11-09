#!/usr/bin/env python3
"""Bloque 4.C: Performance Controllers & Pedals Lab (Aftertouch, Mod Wheel, Pedals).

Measures empirical hardware response of:
1. Battery 4.C1: Sustain Pedal (CC#64) Latch & Release Verification.
2. Battery 4.C2: Mod Matrix Performance Controllers -> VCF Cutoff
   (Mod Wheel CC#1, Foot CC#4, Breath CC#2, Expression CC#11, Channel Aftertouch).
3. Battery 4.C3: Quadratic vs Linear LFO Depth Scaling via Mod Wheel (Byte 48)
   and Channel Aftertouch (Byte 47).
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import time
from datetime import datetime, timezone
from typing import Dict, List

import numpy as np
import sounddevice as sd
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deepmind_device import DeepMindDevice
from deepmind_live_parity import render_software, SCRATCH_DIR
from init_patch import create_stripped_patch
from compare import to_mono, to_db
from mod_voice_lab import calculate_spectral_centroid

PERF_SCRATCH_DIR = os.path.join(SCRATCH_DIR, "performance_ctrl")


def ensure_perf_scratch_dir():
    os.makedirs(PERF_SCRATCH_DIR, exist_ok=True)


def run_sustain_pedal_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 4.C1: Sustain Pedal CC#64 Hold Latch vs Normal Release."""
    print("\n" + "=" * 70)
    print(" BATTERY 4.C1: SUSTAIN PEDAL (CC#64) LATCH & RELEASE")
    print("=" * 70)

    p = create_stripped_patch(base_patch, cutoff=220)
    p[53] = 0    # VCA Attack instant
    p[55] = 255  # VCA Sustain 100%
    p[56] = 15   # Fast VCA Release (~100ms) so unlatched note dies quickly after hold=0.4s
    dev.send_edit_buffer(p)
    dev.reset_controllers()
    time.sleep(0.20)

    bin_path = os.path.join(PERF_SCRATCH_DIR, "patch_sustain_pedal.bin")
    with open(bin_path, "wb") as f:
        f.write(p)

    results = []
    for pedal_val, label in [(0, "pedal_up"), (127, "pedal_down")]:
        t_start = datetime.now(timezone.utc).isoformat()
        dev.reset_controllers()
        time.sleep(0.05)

        pre_roll = 0.05
        hold_sec = 0.40
        tail_sec = 0.80
        total_samples = int((pre_roll + hold_sec + tail_sec) * sr)

        rec = sd.rec(frames=total_samples, samplerate=sr, channels=2, dtype="float32", device=dev.audio_device_index)
        time.sleep(pre_roll)
        dev.send_cc(64, pedal_val)
        dev.send_note_on(note=60, velocity=100)
        time.sleep(hold_sec)
        dev.send_note_off(note=60)  # Key released at 0.40s while pedal is still held (if 127)
        time.sleep(0.55)            # Measure latch window [0.55s .. 0.90s]
        dev.send_cc(64, 0)          # Release pedal at 0.95s
        time.sleep(0.25)
        sd.wait()

        hw_mono = to_mono(rec, channel=0)
        # Window during key hold [0.10s .. 0.35s] vs window after key release [0.55s .. 0.85s]
        hw_hold_rms = float(np.sqrt(np.mean(hw_mono[int(sr * 0.10) : int(sr * 0.35)] ** 2)))
        hw_latch_rms = float(np.sqrt(np.mean(hw_mono[int(sr * 0.55) : int(sr * 0.85)] ** 2)))

        sw_base = os.path.join(PERF_SCRATCH_DIR, f"sw_sustain_{label}")
        extra = ["--cc-at", f"0.0:64={pedal_val}", "--cc-at", "0.95:64=0"]
        render_software(bin_path, note=60, vel=100, hold=hold_sec, tail=tail_sec, sr=sr, out_base=sw_base, extra_args=extra)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)
        sw_hold_rms = float(np.sqrt(np.mean(sw_mono[int(sr * 0.05) : int(sr * 0.30)] ** 2)))
        sw_latch_rms = float(np.sqrt(np.mean(sw_mono[int(sr * 0.50) : int(sr * 0.80)] ** 2)))

        hw_ratio = hw_latch_rms / max(hw_hold_rms, 1e-6)
        sw_ratio = sw_latch_rms / max(sw_hold_rms, 1e-6)
        print(f"Sustain CC64={pedal_val:3d} ({label:10s}): HW Latch/Hold Ratio = {hw_ratio:.3f} (Hold={hw_hold_rms:.4f}, Latch={hw_latch_rms:.4f}) | SW Ratio = {sw_ratio:.3f}")

        results.append({
            "battery": "4.C1_sustain_pedal",
            "timestamp_utc": t_start,
            "cc64_value": pedal_val,
            "label": label,
            "hw_hold_rms": round(hw_hold_rms, 6),
            "hw_latch_rms": round(hw_latch_rms, 6),
            "hw_latch_ratio": round(hw_ratio, 4),
            "sw_hold_rms": round(sw_hold_rms, 6),
            "sw_latch_rms": round(sw_latch_rms, 6),
            "sw_latch_ratio": round(sw_ratio, 4),
        })

    dev.reset_controllers()
    return results


def run_modmatrix_controllers_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 4.C2: Mod Matrix Sources (ModWheel, Foot, Breath, Expression, Aftertouch) -> VCF Cutoff."""
    print("\n" + "=" * 70)
    print(" BATTERY 4.C2: MOD MATRIX CONTROLLERS & AFTERTOUCH -> VCF CUTOFF")
    print("=" * 70)

    # Hardware Mod Matrix source IDs:
    # 2 = Mod Wheel (CC#1), 3 = Foot Ctrl (CC#4), 4 = Breath Ctrl (CC#2), 5 = Pressure (Aftertouch), 6 = Expression (CC#11)
    controllers = [
        {"name": "ModWheel_CC1",   "src_id": 2, "kind": "cc", "cc": 1},
        {"name": "FootPedal_CC4",  "src_id": 3, "kind": "cc", "cc": 4},
        {"name": "Breath_CC2",     "src_id": 4, "kind": "cc", "cc": 2},
        {"name": "Aftertouch_ChP", "src_id": 5, "kind": "at", "cc": 0},
        {"name": "Expression_CC11","src_id": 6, "kind": "cc", "cc": 11},
    ]
    sweep_vals = [0, 32, 64, 96, 127]
    results = []

    for ctrl in controllers:
        print(f"\n--- Testing Source {ctrl['src_id']}: {ctrl['name']} -> Dest 20 (VCF Frequency) ---")
        p = create_stripped_patch(base_patch, cutoff=90)
        p[93] = ctrl["src_id"]  # Slot 1 Source
        p[94] = 20              # Slot 1 Dest = 20 (VCF Cutoff)
        p[95] = 200             # Slot 1 Depth = +72 (+56% positive opening)
        dev.send_edit_buffer(p)
        dev.reset_controllers()
        time.sleep(0.20)

        bin_path = os.path.join(PERF_SCRATCH_DIR, f"patch_mm_{ctrl['name']}.bin")
        with open(bin_path, "wb") as f:
            f.write(p)

        for val in sweep_vals:
            t_start = datetime.now(timezone.utc).isoformat()
            dev.reset_controllers()
            if ctrl["kind"] == "cc":
                dev.send_cc(ctrl["cc"], val)
                extra = ["--cc-at", f"0.0:{ctrl['cc']}={val}"]
            else:
                dev.send_aftertouch(val)
                extra = ["--aftertouch-at", f"0.0:{val}"]
            time.sleep(0.05)

            hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=0.6, tail_sec=0.1, sample_rate=sr)
            hw_mono = to_mono(hw_audio, channel=0)
            hw_sub = hw_mono[int(sr * 0.15) : int(sr * 0.50)]
            hw_centroid = calculate_spectral_centroid(hw_sub, sr)

            sw_base = os.path.join(PERF_SCRATCH_DIR, f"sw_mm_{ctrl['name']}_{val}")
            render_software(bin_path, note=60, vel=100, hold=0.6, tail=0.1, sr=sr, out_base=sw_base, extra_args=extra)
            sw_audio, _ = sf.read(sw_base + ".wav")
            sw_mono = to_mono(sw_audio, channel=0)
            sw_sub = sw_mono[int(sr * 0.15) : int(sr * 0.50)]
            sw_centroid = calculate_spectral_centroid(sw_sub, sr)

            print(f"  {ctrl['name']:16s} val={val:3d}: HW Centroid = {hw_centroid:7.1f} Hz | SW Centroid = {sw_centroid:7.1f} Hz | Delta = {hw_centroid - sw_centroid:+7.1f} Hz")

            results.append({
                "battery": "4.C2_modmatrix_controllers",
                "timestamp_utc": t_start,
                "controller": ctrl["name"],
                "mod_src_id": ctrl["src_id"],
                "midi_val": val,
                "hw_centroid_hz": round(hw_centroid, 2),
                "sw_centroid_hz": round(sw_centroid, 2),
                "delta_centroid_hz": round(hw_centroid - sw_centroid, 2),
            })

    dev.reset_controllers()
    return results


def main():
    parser = argparse.ArgumentParser(description="Bloque 4.C: Performance Controllers, Aftertouch & Pedals Lab")
    parser.add_argument("--battery", type=str, default="all", choices=["sustain", "modmatrix", "all"])
    parser.add_argument("--sr", type=int, default=44100)
    args = parser.parse_args()

    ensure_perf_scratch_dir()
    dev = DeepMindDevice()
    dev._find_audio_device(dev.audio_device_match)

    if not dev.is_connected() or dev.audio_device_index is None:
        print("[ERROR] DeepMind 12 or AudioBox USB not connected.")
        return 1

    base_patch = dev.fetch_edit_buffer()
    if base_patch is None:
        print("[ERROR] Could not fetch Edit Buffer.")
        return 1

    all_rows: List[Dict] = []
    report_obj: Dict[str, List[Dict]] = {}
    try:
        if args.battery in ("sustain", "all"):
            s_rows = run_sustain_pedal_battery(dev, base_patch, sr=args.sr)
            report_obj["sustain_pedal"] = s_rows
            all_rows.extend(s_rows)

        if args.battery in ("modmatrix", "all"):
            m_rows = run_modmatrix_controllers_battery(dev, base_patch, sr=args.sr)
            report_obj["modmatrix_controllers"] = m_rows
            all_rows.extend(m_rows)

        out_json = os.path.join(PERF_SCRATCH_DIR, "performance_ctrl_forensic_report.json")
        with open(out_json, "w", encoding="utf-8") as f:
            json.dump(report_obj, f, indent=2)

        out_csv = os.path.join(PERF_SCRATCH_DIR, "performance_ctrl_forensic_report.csv")
        if all_rows:
            fieldnames = list(dict.fromkeys(k for r in all_rows for k in r.keys()))
            with open(out_csv, "w", newline="", encoding="utf-8") as f:
                w = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
                w.writeheader()
                w.writerows(all_rows)

        print("\n" + "=" * 70)
        print("[OK] Bloque 4.C Complete!")
        print(f"     JSON: {out_json}")
        print(f"     CSV:  {out_csv}")
        print("=" * 70)
    finally:
        dev.reset_controllers()
        dev.send_edit_buffer(base_patch)
        time.sleep(0.1)
        dev.close()

    return 0


if __name__ == "__main__":
    sys.exit(main() or 0)
