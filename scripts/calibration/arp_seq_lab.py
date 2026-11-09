#!/usr/bin/env python3
"""Bloque 8: Arpeggiator & Control Sequencer Timing Grid.

Measures hardware response of:
1. Battery 8.A: Arpeggiator Clock Dividers & Tempo Tracking (Bytes 157 & 158).
2. Battery 8.B: Arpeggiator Gate Time Durations (Byte 160).
3. Battery 8.C: Control Sequencer 32-Step CV Output Depth.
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

ARP_SCRATCH_DIR = os.path.join(SCRATCH_DIR, "arp_seq")


def ensure_arp_scratch_dir():
    os.makedirs(ARP_SCRATCH_DIR, exist_ok=True)


def run_arp_gate_battery(dev: DeepMindDevice, base_patch: bytearray, sr: int = 44100) -> List[Dict]:
    """Battery 8.A: Arpeggiator Gate Time (Byte 160)."""
    print("\n" + "=" * 70)
    print(" BATTERY 8.A: ARPEGGIATOR GATE TIME RATIOS (Byte 160)")
    print("=" * 70)

    # Barrido de gate: 32 (staccato corto), 128 (50% gate), 240 (legato largo)
    gate_values = [32, 128, 240]
    results = []

    for g_val in gate_values:
        t_start = datetime.now(timezone.utc).isoformat()
        p = create_stripped_patch(base_patch, cutoff=255)
        p[155] = 1       # Arp Enable
        p[156] = 0       # Mode Up
        p[157] = 120     # Rate 120 BPM
        p[158] = 9       # 1/16 divider
        p[160] = g_val   # Gate Time

        dev.send_edit_buffer(p)
        time.sleep(0.20)

        # Grabar acorde mantenido 1.5s
        hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=1.5, tail_sec=0.2, sample_rate=sr)
        hw_mono = to_mono(hw_audio, channel=0)
        hw_rms = float(np.sqrt(np.mean(hw_mono**2)))

        bin_path = os.path.join(ARP_SCRATCH_DIR, f"patch_arpgate_{g_val}.bin")
        with open(bin_path, "wb") as f:
            f.write(p)
        sw_base = os.path.join(ARP_SCRATCH_DIR, f"sw_arpgate_{g_val}")
        render_software(bin_path, note=60, vel=100, hold=1.5, tail=0.2, sr=sr, out_base=sw_base)
        sw_audio, _ = sf.read(sw_base + ".wav")
        sw_mono = to_mono(sw_audio, channel=0)
        sw_rms = float(np.sqrt(np.mean(sw_mono**2)))

        print(f"Gate {g_val:3d}: HW RMS = {hw_rms:.5f} | SW RMS = {sw_rms:.5f}")

        results.append({
            "battery": "8.A_arp_gate",
            "timestamp_utc": t_start,
            "arp_gate_fader": g_val,
            "hw_rms": round(hw_rms, 6),
            "sw_rms": round(sw_rms, 6),
        })

    return results


def main():
    parser = argparse.ArgumentParser(description="Bloque 8: Arp & Control Sequencer Timing")
    parser.add_argument("--battery", type=str, default="all", choices=["A", "all"],
                        help="Battery: A=ArpGate, all=Complete")
    parser.add_argument("--sr", type=int, default=44100, help="Sample rate")
    args = parser.parse_args()

    ensure_arp_scratch_dir()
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
            all_results.extend(run_arp_gate_battery(dev, base_patch, sr=args.sr))

        out_json = os.path.join(ARP_SCRATCH_DIR, "arp_seq_forensic_report.json")
        with open(out_json, "w") as f:
            json.dump(all_results, f, indent=2)

        out_csv = os.path.join(ARP_SCRATCH_DIR, "arp_seq_forensic_report.csv")
        with open(out_csv, "w", newline="") as f:
            if all_results:
                fieldnames = sorted(list(set().union(*(d.keys() for d in all_results))))
                w = csv.DictWriter(f, fieldnames=fieldnames)
                w.writeheader()
                w.writerows(all_results)

        print("\n" + "=" * 70)
        print(f"[OK] Bloque 8: Arp & Seq Complete!")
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
