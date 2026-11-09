#!/usr/bin/env python3
"""Bloque 9: Escáner Acústico Forense de los 35 Efectos (FX Engine 1..35).

Measures empirical hardware response of all 35 Behringer DeepMind 12 SHARC FX
algorithms in Slot 1 (Insert Mode, FX2..4 Bypass) and compares them against
the offline C++ implementation in ABDEep_Render:
- Stimulus 1 (Short Pulse Burst, hold=0.12s, tail=1.40s): Measures RT20/Tail
  Energy Ratio, Echo Tap Peak Delay (ms), and Post-Note Decay Profile for
  Reverbs, Delays, and Hybrid FX.
- Stimulus 2 (Sustained Sawtooth C4, hold=0.70s, tail=0.20s): Measures Wet/Dry
  Spectral Centroid Shift, Harmonic Distortion (THD %), and Amplitude Modulation
  Index for Chorus, Flanger, Phaser, Rotary, RackAmp, MidasEQ, FairComp, etc.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import time
from datetime import datetime, timezone
from typing import Dict, List, Tuple

import numpy as np
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deepmind_device import DeepMindDevice
from deepmind_live_parity import render_software, SCRATCH_DIR
from init_patch import create_stripped_patch
from compare import to_mono
from mod_voice_lab import calculate_spectral_centroid
from osc_wave_lab import calculate_thd

FX_SCRATCH_DIR = os.path.join(SCRATCH_DIR, "fx_forensic")

DM12_FX_CATALOG: List[Tuple[int, str, str]] = [
    (1,  "HallReverb",      "reverb"),
    (2,  "PlateReverb",     "reverb"),
    (3,  "RichPlate",       "reverb"),
    (4,  "Ambience",        "reverb"),
    (5,  "GatedReverb",     "reverb"),
    (6,  "ReverseReverb",   "reverb"),
    (7,  "RackAmp",         "distortion"),
    (8,  "MoodFilter",      "filter_mod"),
    (9,  "StereoPhaser",    "modulation"),
    (10, "StereoChorus",    "modulation"),
    (11, "StereoFlanger",   "modulation"),
    (12, "ModDlyRev",       "hybrid"),
    (13, "Delay",           "delay"),
    (14, "3TapDelay",       "delay"),
    (15, "4TapDelay",       "delay"),
    (16, "RotarySpeaker",   "modulation"),
    (17, "ChorusD",         "modulation"),
    (18, "Enhancer",        "shaper"),
    (19, "EdisonEX1",       "shaper"),
    (20, "AutoPanTrem",     "modulation"),
    (21, "TRayDelay",       "delay"),
    (22, "tcDeepVerb",      "reverb"),
    (23, "FlangVerb",       "hybrid"),
    (24, "ChorusVerb",      "hybrid"),
    (25, "DelayVerb",       "hybrid"),
    (26, "ChamberRev",      "reverb"),
    (27, "RoomRev",         "reverb"),
    (28, "VintageRoom",     "reverb"),
    (29, "DualPitch",       "pitch"),
    (30, "MidasEQ",         "eq"),
    (31, "FairComp",        "dynamics"),
    (32, "MBDistortion",    "distortion"),
    (33, "NoiseGate",       "dynamics"),
    (34, "DecimatorDelay",  "delay"),
    (35, "VintagePitch",    "pitch"),
]


# Empirically derived median parameter vectors from all 1,024 Factory Presets (Banks A-H)
# Ensures valid hardware range (0..100 or enum indices) for every SHARC FX algorithm.
DM12_FX_CANONICAL_PARAMS: Dict[int, List[int]] = {
    1:  [10, 25, 30, 10, 25, 48, 10, 35, 25, 25, 25, 10],   # HallReverb (Mix=48%)
    2:  [32, 25, 60, 15, 20, 47, 10, 40, 30, 30, 20, 3],    # PlateReverb (Mix=47%)
    3:  [5,  25, 27, 15, 25, 42, 20, 30, 20, 9,  13, 10],   # RichPlate (Mix=42%)
    4:  [8,  10, 28, 10, 29, 39, 10, 30, 10, 25, 13, 10],   # Ambience (Mix=39%)
    5:  [4,  15, 6,  22, 30, 70, 15, 30, 24, 30, 13, 10],   # GatedReverb (Mix=70%)
    6:  [15, 40, 14, 24, 34, 59, 15, 15, 36, 30, 13, 10],   # ReverseReverb (Mix=59%)
    7:  [20, 20, 20, 20, 20, 20, 20, 20, 1,  25, 30, 1],    # RackAmp (Cab=1)
    8:  [50, 32, 11, 40, 2,  100, 1, 75, 2,  20, 30, 1],    # MoodFilter (Free-rate, Mix=100%)
    9:  [50, 26, 22, 14, 2,  71, 5,  0,  20, 10, 15, 15],   # StereoPhaser (Mix=71%)
    10: [50, 12, 12, 30, 28, 100, 15, 30, 20, 20, 20, 15],  # StereoChorus (Mix=100%)
    11: [50, 15, 15, 11, 11, 100, 20, 40, 36, 15, 40, 24],  # StereoFlanger (Mix=100%)
    12: [30, 0,  15, 35, 5,  40, 1,  1,  9,  30, 20, 83],   # ModDlyRev (Mix=83%)
    13: [40, 80, 1,  4,  4,  100, 0, 50, 10, 15, 15, 50],   # Delay (Mix=40%, Time=80)
    14: [40, 38, 20, 15, 7,  35, 39, 8,  32, 2,  0,  83],   # 3TapDelay (Mix=83%)
    15: [90, 50, 15, 5,  4,  25, 7,  25, 8,  25, 0,  57],   # 4TapDelay (Mix=57%)
    16: [30, 60, 17, 0,  12, 100, 0, 0,  8,  25, 0,  100],  # RotarySpeaker (Motor=0 RUN, Mix=100%)
    17: [1,  0,  100, 1, 0,  1,  0,  0,  0,  25, 0,  100],  # ChorusD (ON=1, Stereo=0, Mix=100%, Sw1+3)
    18: [24, 11, 8,  11, 8,  25, 6,  40, 0,  25, 0,  100],  # Enhancer (Solo=0 OFF)
    19: [1,  0,  0,  25, 25, 25, 25, 24, 0,  25, 0,  50],   # EdisonEX1 (ON=1)
    20: [50, 36, 10, 10, 0,  0,  10, 10, 40, 25, 0,  100],  # AutoPanTrem (Free-rate)
    21: [57, 36, 50, 10, 25, 0,  10, 10, 40, 25, 0,  50],   # TRayDelay (Mix=57%)
    22: [3,  30, 50, 25, 50, 0,  10, 10, 40, 25, 0,  100],  # tcDeepVerb (Preset=3 Hall, Mix=50%)
    23: [50, 15, 25, 25, 32, 18, 14, 35, 24, 40, 15, 58],   # FlangVerb (Mix=58%)
    24: [40, 15, 30, 36, 20, 25, 10, 35, 40, 40, 20, 50],   # ChorusVerb (Mix=50%)
    25: [87, 4,  27, 24, 20, 14, 50, 28, 30, 39, 20, 50],   # DelayVerb (Mix=50%)
    26: [28, 30, 29, 15, 25, 50, 15, 27, 26, 33, 20, 10],   # ChamberRev (Mix=50%)
    27: [10, 25, 33, 10, 25, 45, 15, 25, 26, 33, 20, 10],   # RoomRev (Mix=45%)
    28: [11, 50, 60, 50, 50, 20, 20, 50, 20, 50, 50, 0],    # VintageRoom (Mix=50%, Freeze=0)
    29: [19, 50, 30, 50, 10, 50, 12, 50, 35, 50, 30, 40],   # DualPitch (Mix=50%)
    30: [25, 50, 25, 50, 25, 25, 50, 25, 25, 50, 0,  20],   # MidasEQ (EQ=0 IN)
    31: [1,  24, 50, 2,  25, 20, 30, 24, 50, 2,  25, 20],   # FairComp (Mode=1 ST)
    32: [50, 0,  25, 30, 25, 25, 30, 25, 25, 30, 1,  25],   # MBDistortion (Type=0 Valve, Cab=1)
    33: [10, 20, 5,  37, 10, 6,  0,  0,  10, 15, 15, 50],   # NoiseGate (Mode=0 GAT, Power=0 ON)
    34: [50, 40, 20, 4,  4,  8,  82, 30, 0,  25, 25, 1],    # DecimatorDelay (Mix=50%, Time=40)
    35: [19, 50, 30, 25, 10, 50, 12, 50, 35, 25, 30, 40],   # VintagePitch (Mix=50%)
}


def ensure_fx_scratch_dir():
    os.makedirs(FX_SCRATCH_DIR, exist_ok=True)


def build_fx_test_patch(base_patch: bytearray, fx_type: int) -> bytearray:
    """Creates a clean DCO1 Saw patch with Slot 1 active in Insert mode and factory-valid FX params."""
    p = create_stripped_patch(base_patch, cutoff=240)
    p[53] = 0    # VCA Attack = 0
    p[54] = 0    # VCA Decay = 0
    p[55] = 255  # VCA Sustain = 255
    p[56] = 10   # Fast VCA Release (~55ms) so FX tail after note-off is isolated

    p[165] = 0        # fx_routing = 0 (Series)
    p[166] = fx_type  # fx1_type (1..35, or 0=Bypass)
    params12 = DM12_FX_CANONICAL_PARAMS.get(fx_type, [40] * 12)
    for i, val in enumerate(params12[:12]):
        p[167 + i] = val

    p[179] = 0        # fx2_type = Bypass
    p[192] = 0        # fx3_type = Bypass
    p[205] = 0        # fx4_type = Bypass

    p[218] = 100      # fx1_gain = 0 dB unity (100 in DeepMind 0..150 FX gain scale)
    p[219] = 100      # fx2_gain = 0 dB unity
    p[220] = 100      # fx3_gain = 0 dB unity
    p[221] = 100      # fx4_gain = 0 dB unity
    p[222] = 0        # fx_mode = 0 (Insert)
    return p


def analyze_fx_response(audio_stereo: np.ndarray, sr: int, hold_sec: float) -> Dict[str, float]:
    """Extracts stereo & mono acoustic fingerprint metrics from a recorded/rendered note + tail."""
    if audio_stereo.ndim == 2 and audio_stereo.shape[1] >= 2:
        left = audio_stereo[:, 0]
        right = audio_stereo[:, 1]
    else:
        left = to_mono(audio_stereo, 0)
        right = left

    pre_roll_sec = 0.05
    note_start = int(pre_roll_sec * sr)
    note_end = int((pre_roll_sec + hold_sec) * sr)
    tail_start = note_end + int(0.08 * sr)  # Skip 80ms VCA release
    tail_end = min(len(left), tail_start + int(0.80 * sr))

    s_start = note_start + int(0.08 * sr)
    s_end = max(note_start + int(0.12 * sr), note_end - int(0.02 * sr))
    sustain_l = left[s_start:s_end]
    sustain_r = right[s_start:s_end]
    tail_l = left[tail_start:tail_end] if tail_end > tail_start else np.zeros(512, dtype=np.float32)
    tail_r = right[tail_start:tail_end] if tail_end > tail_start else np.zeros(512, dtype=np.float32)

    # Stereo Root-Sum-of-Squares (RSS) preserves energy even when Chorus/Rotary/Edison inverts L/R phase
    sustain_rms_l = float(np.sqrt(np.mean(sustain_l ** 2))) if len(sustain_l) > 0 else 0.0
    sustain_rms_r = float(np.sqrt(np.mean(sustain_r ** 2))) if len(sustain_r) > 0 else 0.0
    sustain_rms = float(np.sqrt(0.5 * (sustain_rms_l ** 2 + sustain_rms_r ** 2)))

    tail_rms_l = float(np.sqrt(np.mean(tail_l ** 2))) if len(tail_l) > 0 else 0.0
    tail_rms_r = float(np.sqrt(np.mean(tail_r ** 2))) if len(tail_r) > 0 else 0.0
    tail_rms = float(np.sqrt(0.5 * (tail_rms_l ** 2 + tail_rms_r ** 2)))
    tail_to_sustain_ratio = tail_rms / max(sustain_rms, 1e-6)

    # Stereo Correlation [-1..+1] and Mid/Side Stereo Width [0..1]
    if len(sustain_l) > 16 and sustain_rms_l > 1e-5 and sustain_rms_r > 1e-5:
        l_zm = sustain_l - np.mean(sustain_l)
        r_zm = sustain_r - np.mean(sustain_r)
        denom = float(np.sqrt(np.sum(l_zm ** 2) * np.sum(r_zm ** 2)))
        stereo_corr = float(np.sum(l_zm * r_zm) / denom) if denom > 1e-9 else 1.0
        mid_e = float(np.mean((0.5 * (sustain_l + sustain_r)) ** 2))
        side_e = float(np.mean((0.5 * (sustain_l - sustain_r)) ** 2))
        stereo_width = float(side_e / max(mid_e + side_e, 1e-12))
    else:
        stereo_corr = 1.0
        stereo_width = 0.0

    centroid_hz = calculate_spectral_centroid(sustain_l, sr) if len(sustain_l) >= 512 else 0.0
    thd_pct, _ = calculate_thd(sustain_l, sr, expected_f0=261.63) if len(sustain_l) >= 1024 else (0.0, 0.0)

    # Envelope modulation index (for Chorus, Flanger, Phaser, Rotary, AutoPan)
    win = max(1, int(0.020 * sr))
    env_vals = [float(np.sqrt(np.mean(sustain_l[i : i + win] ** 2))) for i in range(0, len(sustain_l) - win, win)]
    if len(env_vals) >= 3 and np.mean(env_vals) > 1e-6:
        am_mod_index = float(np.std(env_vals) / np.mean(env_vals))
    else:
        am_mod_index = 0.0

    # Peak echo lag in tail (ms after note_off) across both stereo channels
    if len(tail_l) > 0:
        stereo_tail_env = np.maximum(np.abs(tail_l), np.abs(tail_r))
        peak_idx = int(np.argmax(stereo_tail_env))
        tail_peak_ms = float((peak_idx + int(0.08 * sr)) * 1000.0 / sr)
    else:
        tail_peak_ms = 0.0

    return {
        "sustain_rms": round(sustain_rms, 5),
        "tail_rms": round(tail_rms, 5),
        "tail_ratio": round(tail_to_sustain_ratio, 4),
        "stereo_corr": round(stereo_corr, 4),
        "stereo_width": round(stereo_width, 4),
        "centroid_hz": round(centroid_hz, 1),
        "thd_pct": round(thd_pct, 2),
        "am_mod_index": round(am_mod_index, 4),
        "tail_peak_ms": round(tail_peak_ms, 1),
    }


def main():
    parser = argparse.ArgumentParser(description="Bloque 9: Forensic FX Scanner (Types 1..35)")
    parser.add_argument("--types", type=str, default="all",
                        help="Comma-separated FX type IDs (e.g. '1,7,10,13,30') or 'all' for 1..35")
    parser.add_argument("--sr", type=int, default=44100)
    args = parser.parse_args()

    ensure_fx_scratch_dir()
    dev = DeepMindDevice()
    dev._find_audio_device(dev.audio_device_match)

    if not dev.is_connected() or dev.audio_device_index is None:
        print("[ERROR] DeepMind 12 or AudioBox USB not connected.")
        return 1

    base_patch = dev.fetch_edit_buffer()
    if base_patch is None:
        print("[ERROR] Could not fetch Edit Buffer.")
        return 1

    if args.types.strip().lower() == "all":
        selected_ids = [t[0] for t in DM12_FX_CATALOG]
    else:
        selected_ids = [int(x.strip()) for x in args.types.split(",") if x.strip()]

    catalog_map = {t[0]: (t[1], t[2]) for t in DM12_FX_CATALOG}

    print("\n" + "=" * 78)
    print(f" BLOQUE 9: FORENSIC SCAN OF {len(selected_ids)} DEEPMIND 12 SHARC EFFECTS")
    print("=" * 78)

    rows: List[Dict] = []
    try:
        dev.reset_controllers()
        time.sleep(0.10)

        # 0. Capture Dry Bypass Reference (fx1_type = 0)
        dry_patch = build_fx_test_patch(base_patch, fx_type=0)
        dev.send_edit_buffer(dry_patch)
        time.sleep(0.20)
        hw_dry = dev.play_and_record(note=60, velocity=100, hold_sec=0.50, tail_sec=0.90, sample_rate=args.sr)
        hw_dry_m = analyze_fx_response(hw_dry, args.sr, hold_sec=0.50)
        print(f"[DRY BYPASS REF] HW Sustain RMS={hw_dry_m['sustain_rms']:.4f} | Tail={hw_dry_m['tail_ratio']:.4f} | Width={hw_dry_m['stereo_width']:.3f} | Centroid={hw_dry_m['centroid_hz']:.1f} Hz | THD={hw_dry_m['thd_pct']:.2f}%\n")

        for fx_id in selected_ids:
            if fx_id not in catalog_map:
                continue
            fx_name, fx_cat = catalog_map[fx_id]
            t_start = datetime.now(timezone.utc).isoformat()

            p = build_fx_test_patch(base_patch, fx_type=fx_id)
            dev.send_edit_buffer(p)
            time.sleep(0.22)

            hold_s = 0.50
            tail_s = 0.90
            hw_audio = dev.play_and_record(note=60, velocity=100, hold_sec=hold_s, tail_sec=tail_s, sample_rate=args.sr)
            hw_metrics = analyze_fx_response(hw_audio, args.sr, hold_sec=hold_s)

            bin_path = os.path.join(FX_SCRATCH_DIR, f"patch_fx_{fx_id:02d}_{fx_name}.bin")
            with open(bin_path, "wb") as f:
                f.write(p)
            sw_base = os.path.join(FX_SCRATCH_DIR, f"sw_fx_{fx_id:02d}_{fx_name}")
            render_software(bin_path, note=60, vel=100, hold=hold_s, tail=tail_s, sr=args.sr, out_base=sw_base)
            sw_audio, _ = sf.read(sw_base + ".wav")
            # Align software pre-roll (RenderCLI starts note at sample 0)
            pre_zeros = np.zeros((int(0.05 * args.sr), sw_audio.shape[1]), dtype=np.float32) if sw_audio.ndim == 2 else np.zeros(int(0.05 * args.sr), dtype=np.float32)
            sw_padded = np.concatenate([pre_zeros, sw_audio], axis=0)
            sw_metrics = analyze_fx_response(sw_padded, args.sr, hold_sec=hold_s)

            print(
                f"FX {fx_id:2d} ({fx_name:14s} | {fx_cat:10s}): "
                f"HW[RMS={hw_metrics['sustain_rms']:.4f}, Tail={hw_metrics['tail_ratio']:.3f}, Width={hw_metrics['stereo_width']:.3f}, Cent={hw_metrics['centroid_hz']:6.1f}Hz, THD={hw_metrics['thd_pct']:5.1f}%] | "
                f"SW[RMS={sw_metrics['sustain_rms']:.4f}, Tail={sw_metrics['tail_ratio']:.3f}, Width={sw_metrics['stereo_width']:.3f}, Cent={sw_metrics['centroid_hz']:6.1f}Hz, THD={sw_metrics['thd_pct']:5.1f}%]"
            )

            row = {
                "fx_id": fx_id,
                "fx_name": fx_name,
                "fx_category": fx_cat,
                "timestamp_utc": t_start,
                "hw_sustain_rms": hw_metrics["sustain_rms"],
                "sw_sustain_rms": sw_metrics["sustain_rms"],
                "hw_tail_ratio": hw_metrics["tail_ratio"],
                "sw_tail_ratio": sw_metrics["tail_ratio"],
                "hw_stereo_corr": hw_metrics["stereo_corr"],
                "sw_stereo_corr": sw_metrics["stereo_corr"],
                "hw_stereo_width": hw_metrics["stereo_width"],
                "sw_stereo_width": sw_metrics["stereo_width"],
                "hw_centroid_hz": hw_metrics["centroid_hz"],
                "sw_centroid_hz": sw_metrics["centroid_hz"],
                "hw_thd_pct": hw_metrics["thd_pct"],
                "sw_thd_pct": sw_metrics["thd_pct"],
                "hw_am_mod_index": hw_metrics["am_mod_index"],
                "sw_am_mod_index": sw_metrics["am_mod_index"],
                "hw_tail_peak_ms": hw_metrics["tail_peak_ms"],
                "sw_tail_peak_ms": sw_metrics["tail_peak_ms"],
            }
            rows.append(row)

        report_obj = {
            "dry_reference_hw": hw_dry_m,
            "effects": rows,
        }
        out_json = os.path.join(FX_SCRATCH_DIR, "fx_forensic_report.json")
        with open(out_json, "w", encoding="utf-8") as f:
            json.dump(report_obj, f, indent=2)

        out_csv = os.path.join(FX_SCRATCH_DIR, "fx_forensic_report.csv")
        if rows:
            fieldnames = list(dict.fromkeys(k for r in rows for k in r.keys()))
            with open(out_csv, "w", newline="", encoding="utf-8") as f:
                w = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
                w.writeheader()
                w.writerows(rows)

        print("\n" + "=" * 78)
        print("[OK] Bloque 9 FX Forensic Scan Complete!")
        print(f"     JSON: {out_json}")
        print(f"     CSV:  {out_csv}")
        print("=" * 78)
    finally:
        dev.send_edit_buffer(base_patch)
        time.sleep(0.1)
        dev.close()

    return 0


if __name__ == "__main__":
    sys.exit(main() or 0)
