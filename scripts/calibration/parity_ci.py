#!/usr/bin/env python3
"""Automated Parity CI & Acceptance Gate for ABDEep vs DeepMind 12.

Executes a deterministic battery of acoustical parity tests across
different synthesis topologies (Pure Saw, Square/PWM, VCF Resonance,
BBD Chorus, and Unison Detune), comparing the physical DeepMind 12 hardware
against the ABDEep software engine.

Usage:
  # Run live CI test against physical hardware
  python scripts/calibration/parity_ci.py --live

  # Record new baseline captures from physical hardware
  python scripts/calibration/parity_ci.py --record-baseline
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import time

import numpy as np
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deepmind_device import DeepMindDevice, UNPACKED_PATCH_SIZE
from compare import compare_audio, ParityReport

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FIXTURES_DIR = os.path.join(REPO_ROOT, "resources", "calibration_fixtures")
RENDER_EXE = os.path.join(
    REPO_ROOT,
    "build",
    "ABDEep_Render_artefacts",
    "Release",
    "ABDEep_Render.exe"
)

# Canonical Parity Test Corpus (Bank, Program, Name, Overrides, Note, Hold)
CORPUS = [
    {
        "id": "P01_INIT",
        "name": "Init Raw Saw (Filter Open)",
        "bank": "A", "prog": 0,
        "overrides": { 39: 255, 40: 0, 18: 255, 49: 0, 50: 0, 51: 255, 52: 20 },
        "note": 60, "hold": 1.5, "tail": 0.8
    },
    {
        "id": "P02_VCF_HALF",
        "name": "VCF Half Cutoff (128)",
        "bank": "A", "prog": 0,
        "overrides": { 39: 128, 40: 0, 18: 255, 49: 0, 50: 0, 51: 255, 52: 20 },
        "note": 60, "hold": 1.5, "tail": 0.8
    },
    {
        "id": "P03_VCF_RESO",
        "name": "VCF Resonance Peak (Cutoff 128, Reso 192)",
        "bank": "A", "prog": 0,
        "overrides": { 39: 128, 40: 192, 18: 255, 49: 0, 50: 0, 51: 255, 52: 20 },
        "note": 60, "hold": 1.5, "tail": 0.8
    },
    {
        "id": "P04_UNISON_12",
        "name": "Unison-12 Detune Spread (Uni12, Detune 128)",
        "bank": "A", "prog": 0,
        "overrides": { 33: 5, 34: 128, 39: 255, 18: 255, 49: 0, 50: 0, 51: 255, 52: 20 },
        "note": 60, "hold": 2.0, "tail": 1.0
    },
    {
        "id": "P05_BBD_CHORUS",
        "name": "Roland BBD Chorus Mode",
        "bank": "A", "prog": 0,
        "overrides": { 39: 255, 18: 255, 49: 0, 50: 0, 51: 255, 52: 20 },
        "note": 60, "hold": 2.0, "tail": 1.0
    },
]


def render_software_case(case: dict, out_base: str, sr: int = 44100) -> str:
    import subprocess
    cmd = [
        RENDER_EXE,
        "--bank", case["bank"],
        "--program", str(case["prog"]),
        "--note", str(case["note"]),
        "--hold", f"{case['hold']:g}",
        "--tail", f"{case['tail']:g}",
        "--sr", str(sr),
        "--out", out_base,
    ]
    for off, val in case.get("overrides", {}).items():
        cmd.extend(["--patch", f"{off}={val}"])

    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ABDEep_Render failed:\n{res.stdout}\n{res.stderr}")
    return out_base + ".wav"


def run_ci(live: bool = False, record_baseline: bool = False, sr: int = 44100):
    os.makedirs(FIXTURES_DIR, exist_ok=True)
    scratch_dir = os.path.join(REPO_ROOT, "scratch", "ci")
    os.makedirs(scratch_dir, exist_ok=True)

    dev: Optional[DeepMindDevice] = None
    if live or record_baseline:
        dev = DeepMindDevice()
        if not dev.is_connected() or dev.audio_device_index is None:
            print("[ERROR] DeepMind 12 or AudioBox USB not connected.")
            return 1

    print("==================================================================")
    print(" ABDEep vs Behringer DeepMind 12 — Parity CI Battery              ")
    print("==================================================================")

    results = []
    all_passed = True

    for case in CORPUS:
        cid = case["id"]
        cname = case["name"]
        print(f"\nRunning {cid}: {cname}...")

        hw_wav = os.path.join(FIXTURES_DIR, f"{cid}_hw.wav")

        if record_baseline or live:
            # 1. Fetch current patch or build patch
            base_patch = dev.fetch_edit_buffer()
            if base_patch is None:
                base_patch = bytearray([0] * UNPACKED_PATCH_SIZE)

            for off, val in case.get("overrides", {}).items():
                base_patch[off] = val

            dev.send_edit_buffer(base_patch)
            time.sleep(0.1)

            # Record
            hw_audio = dev.play_and_record(
                note=case["note"],
                velocity=100,
                hold_sec=case["hold"],
                tail_sec=case["tail"],
                sample_rate=sr,
            )

            if record_baseline:
                sf.write(hw_wav, hw_audio, sr)
                print(f"  [SAVED BASELINE] -> {hw_wav}")
        else:
            if not os.path.isfile(hw_wav):
                print(f"  [SKIP] No baseline WAV found at {hw_wav}. Run with --record-baseline first.")
                continue
            hw_audio, _ = sf.read(hw_wav)

        # 2. Render Software
        sw_base = os.path.join(scratch_dir, f"{cid}_sw")
        render_software_case(case, sw_base, sr=sr)
        sw_audio, _ = sf.read(sw_base + ".wav")

        # 3. Compare
        rep = compare_audio(sw_audio, hw_audio, sr=sr)
        status_str = f"[{rep.status.upper()}]"
        print(f"  Result: {status_str} (Score: {rep.composite_score:.1f}%) "
              f"Cosine: {rep.spectral.spectral_cosine_sim:.1f}% | "
              f"Centroid Err: {rep.spectral.centroid_oct_err:+.2f} oct | "
              f"RMS Delta: {rep.time.rms_delta_db:+.1f} dB")

        if rep.status == "fail":
            all_passed = False

        results.append({
            "id": cid,
            "name": cname,
            "status": rep.status,
            "score": round(rep.composite_score, 1),
            "cosine_pct": round(rep.spectral.spectral_cosine_sim, 1),
            "cent_err_oct": round(rep.spectral.centroid_oct_err, 2),
            "rms_delta_db": round(rep.time.rms_delta_db, 1),
            "peak_delta_db": round(rep.time.peak_delta_db, 1),
            "corr_peak": round(rep.alignment.correlation_peak, 3),
        })

    if dev:
        dev.close()

    # Markdown Summary
    md_path = os.path.join(scratch_dir, "parity_summary.md")
    with open(md_path, "w") as f:
        f.write("# ABDEep vs DeepMind 12 Hardware Parity Report\n\n")
        f.write("| Test ID | Name | Status | Composite Score | Spectral Cosine | Centroid Err | RMS Delta |\n")
        f.write("|---------|------|--------|-----------------|-----------------|--------------|-----------|\n")
        for r in results:
            f.write(f"| {r['id']} | {r['name']} | **{r['status'].upper()}** | {r['score']}% | {r['cosine_pct']}% | {r['cent_err_oct']:+} oct | {r['rms_delta_db']:+} dB |\n")

    print("\n==================================================================")
    print(f" Summary: {'ALL PASSED' if all_passed else 'DIVERGENCE DETECTED'}")
    print(f" Report generated at: {md_path}")
    print("==================================================================")
    return 0 if all_passed else 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--live", action="store_true", help="Run against connected physical DeepMind 12")
    parser.add_argument("--record-baseline", action="store_true", help="Record and save new baseline audio from hardware")
    parser.add_argument("--sr", type=int, default=44100, help="Sample rate (default: 44100)")
    args = parser.parse_args()

    sys.exit(run_ci(live=args.live, record_baseline=args.record_baseline, sr=args.sr))
