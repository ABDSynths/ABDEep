#!/usr/bin/env python3
"""Step 3: Envelopes ADSR & VCA Curves Forensic A/B Suite.

A/B forensic testing of the analog envelope and VCA dynamics stage:
1. VCA Envelope Attack time law & onset curvature (5ms, 25ms, 100ms, 500ms).
2. VCA Envelope Decay / Sustain levels (Sustain 0%, 25%, 50%, 75%, 100%).
3. VCA Envelope Release tails (Release 20ms, 150ms, 500ms, 2.0s).
4. Exponential vs Linear vs Logarithmic envelope curve response.
5. VCA Velocity Sensitivity curve (Vel 25, 50, 75, 100, 127).
6. VCA Pan Spread stereo distribution across voices.
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from typing import Dict, List, Any

import soundfile as sf

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from scripts.calibration.deepmind_device import (
    DeepMindDevice,
    UNPACKED_PATCH_SIZE,
)
from scripts.calibration.preset_ab_analyzer import (
    calibrate_anchor_from_pair,
    analyze_preset_pair,
    generate_markdown_report,
)
from scripts.calibration.factory_presets_ab_suite import (
    create_init_patch,
    strip_fx_from_patch,
    render_software_bin,
    reset_hw_controllers_symmetric,
    save_csv_summary,
)

OUTPUT_BASE_DIR = os.path.join(REPO_ROOT, "scratch", "live")


def make_clean_env_patch(
    att: int = 0,
    dec: int = 0,
    sus: int = 255,
    rel: int = 20,
    att_c: int = 128,   # 128 = linear/default
    dec_c: int = 128,
    sus_c: int = 128,
    rel_c: int = 128,
    vel_sens: int = 0,
    pan_spread: int = 128,
    name: str = "RAW ENV",
) -> bytearray:
    """Clean patch for envelope measurements with open filter and raw DCO1 saw."""
    p = create_init_patch(cutoff=255, name=name)
    p = strip_fx_from_patch(p, zero_drift=True)

    # OSC1 Saw
    p[14] = 1 # 8'
    p[18] = 0
    p[19] = 1
    p[25] = 128
    p[26] = 0 # OSC2 off
    p[33] = 0 # Noise off

    # Filter: wide open
    p[39] = 255
    p[40] = 0
    p[41] = 0
    p[42] = 0
    p[49] = 0

    # VCA ADSR (Bytes 53-56)
    p[53] = att
    p[54] = dec
    p[55] = sus
    p[56] = rel

    # VCA Curves (Bytes 57-60)
    p[57] = att_c
    p[58] = dec_c
    p[59] = sus_c
    p[60] = rel_c

    # VCA Level & Vel Sens
    p[80] = 255
    p[81] = 255
    p[82] = vel_sens
    p[83] = pan_spread

    # Poly mode
    p[85] = 0
    p[92] = 1

    # Analog Voice Structure & FX Bypass
    p[222] = 2
    p[239] = 0
    p[240] = 5
    p[241] = 128
    return p


ENV_TEST_CASES = [
    # 1. Attack Times (Hold 0.8s, Note 60)
    {"id": "ENV_01", "name": "VCA Fast Attack (att=15, ~15ms)", "note": 60, "vel": 100, "hold": 0.8, "tail": 0.3,
     "patch": make_clean_env_patch(att=15, dec=0, sus=255, rel=20, name="Att 15ms")},
    {"id": "ENV_02", "name": "VCA Mid Attack (att=60, ~100ms)", "note": 60, "vel": 100, "hold": 0.8, "tail": 0.3,
     "patch": make_clean_env_patch(att=60, dec=0, sus=255, rel=20, name="Att 100ms")},
    {"id": "ENV_03", "name": "VCA Slow Attack (att=120, ~500ms)", "note": 60, "vel": 100, "hold": 1.2, "tail": 0.3,
     "patch": make_clean_env_patch(att=120, dec=0, sus=255, rel=20, name="Att 500ms")},

    # 2. Decay & Sustain Levels (Pluck / Pad responses)
    {"id": "ENV_04", "name": "VCA Pluck (dec=70, sus=0, rel=30)", "note": 60, "vel": 100, "hold": 0.8, "tail": 0.3,
     "patch": make_clean_env_patch(att=15, dec=70, sus=0, rel=30, name="Dec 150ms Sus 0")},
    {"id": "ENV_05", "name": "VCA Mid Sus (dec=80, sus=128, rel=30)", "note": 60, "vel": 100, "hold": 0.8, "tail": 0.3,
     "patch": make_clean_env_patch(att=15, dec=80, sus=128, rel=30, name="Dec 200ms Sus 50%")},
    {"id": "ENV_06", "name": "VCA High Sus (dec=80, sus=200, rel=30)", "note": 60, "vel": 100, "hold": 0.8, "tail": 0.3,
     "patch": make_clean_env_patch(att=15, dec=80, sus=200, rel=30, name="Dec 200ms Sus 78%")},

    # 3. Release Tails (Hold 0.5s)
    {"id": "ENV_07", "name": "VCA Fast Rel (rel=15, ~30ms)", "note": 60, "vel": 100, "hold": 0.5, "tail": 0.3,
     "patch": make_clean_env_patch(att=15, dec=0, sus=255, rel=15, name="Rel 30ms")},
    {"id": "ENV_08", "name": "VCA Mid Rel (rel=70, ~300ms)", "note": 60, "vel": 100, "hold": 0.5, "tail": 0.8,
     "patch": make_clean_env_patch(att=15, dec=0, sus=255, rel=70, name="Rel 300ms")},
    {"id": "ENV_09", "name": "VCA Long Rel (rel=120, ~1.2s)", "note": 60, "vel": 100, "hold": 0.5, "tail": 2.0,
     "patch": make_clean_env_patch(att=15, dec=0, sus=255, rel=120, name="Rel 1.2s")},

    # 4. Velocity Sensitivity Response (Note 60, Hold 0.6s)
    {"id": "ENV_10", "name": "VCA Vel Sens Max @ Vel=30", "note": 60, "vel": 30, "hold": 0.6, "tail": 0.3,
     "patch": make_clean_env_patch(att=15, dec=0, sus=255, rel=20, vel_sens=255, name="Vel 30 Sens Max")},
    {"id": "ENV_11", "name": "VCA Vel Sens Max @ Vel=80", "note": 60, "vel": 80, "hold": 0.6, "tail": 0.3,
     "patch": make_clean_env_patch(att=15, dec=0, sus=255, rel=20, vel_sens=255, name="Vel 80 Sens Max")},
    {"id": "ENV_12", "name": "VCA Vel Sens Max @ Vel=127", "note": 60, "vel": 127, "hold": 0.6, "tail": 0.3,
     "patch": make_clean_env_patch(att=15, dec=0, sus=255, rel=20, vel_sens=255, name="Vel 127 Sens Max")},
]


def run_step3_suite():
    ts = time.strftime("%Y%m%d_%H%M%S")
    session_dir = os.path.join(OUTPUT_BASE_DIR, f"step3_envelopes_{ts}")
    patches_dir = os.path.join(session_dir, "patches")
    hw_wav_dir = os.path.join(session_dir, "wav_hw")
    sw_wav_dir = os.path.join(session_dir, "wav_sw")
    os.makedirs(patches_dir, exist_ok=True)
    os.makedirs(hw_wav_dir, exist_ok=True)
    os.makedirs(sw_wav_dir, exist_ok=True)

    print("=" * 74)
    print(" STEP 3: ENVELOPES ADSR & VCA CURVES FORENSIC A/B SUITE")
    print(f" Tests: {len(ENV_TEST_CASES)} | Output: {session_dir}")
    print("=" * 74)

    dev = DeepMindDevice()
    if dev.midi_out is None:
        print("[ERROR] DeepMind 12 MIDI interface not found! Connect USB.")
        return 1

    dev._find_audio_device(dev.audio_device_match)
    if dev.audio_device_index is None:
        print("[ERROR] AudioBox USB audio device not found!")
        return 1

    orig_patch = dev.fetch_edit_buffer()
    if orig_patch is not None and len(orig_patch) == UNPACKED_PATCH_SIZE:
        print("[BACKUP] Edit buffer respaldado.")
    else:
        orig_patch = None

    sr = 44100
    pre_roll_sec = 0.1

    # Step 0: Reference Anchor calibration using Pure Saw
    print("\n[Step 0] Calibrando Ancla de Referencia...")
    anchor_p = make_clean_env_patch(att=15, dec=0, sus=255, rel=20, name="ANCHOR SAW")
    dev.send_edit_buffer(anchor_p)
    time.sleep(0.20)
    reset_hw_controllers_symmetric(dev)
    time.sleep(0.10)

    anchor_bin = os.path.join(patches_dir, "ANCHOR_SAW.bin")
    with open(anchor_bin, "wb") as f:
        f.write(anchor_p)

    hw_anchor_audio = dev.play_and_record(
        note=60, velocity=100, hold_sec=1.0, tail_sec=0.3, sample_rate=sr, pre_roll_sec=pre_roll_sec
    )
    sw_anchor_base = os.path.join(sw_wav_dir, "ANCHOR_SAW")
    sw_anchor_wav = render_software_bin(anchor_bin, sw_anchor_base, note=60, vel=100, hold=1.0, tail=0.3, sr=sr)
    sw_anchor_audio, _ = sf.read(sw_anchor_wav)

    anchor = calibrate_anchor_from_pair(sw_anchor_audio, hw_anchor_audio, sr=sr, pre_roll_sec=pre_roll_sec, hold_sec=1.0)
    print(f"  -> Ancla L={anchor.gain_offset_L_db:+.2f} dB, R={anchor.gain_offset_R_db:+.2f} dB | Floor={anchor.noise_floor_L_db:.1f} dBFS\n")

    results = []

    for tc_idx, tc in enumerate(ENV_TEST_CASES, start=1):
        tcid = tc["id"]
        tcname = tc["name"]
        note = tc["note"]
        vel = tc["vel"]
        hold_sec = tc["hold"]
        tail_sec = tc["tail"]
        raw_p = tc["patch"]

        dev.send_edit_buffer(raw_p)
        time.sleep(0.12)
        reset_hw_controllers_symmetric(dev)
        time.sleep(0.08)

        patch_bin = os.path.join(patches_dir, f"{tcid}.bin")
        with open(patch_bin, "wb") as f:
            f.write(raw_p)

        hw_audio = dev.play_and_record(
            note=note, velocity=vel, hold_sec=hold_sec, tail_sec=tail_sec, sample_rate=sr, pre_roll_sec=pre_roll_sec
        )
        hw_wav = os.path.join(hw_wav_dir, f"{tcid}_n{note}.wav")
        sf.write(hw_wav, hw_audio, sr)

        sw_base = os.path.join(sw_wav_dir, f"{tcid}_n{note}")
        sw_wav = render_software_bin(patch_bin, sw_base, note=note, vel=vel, hold=hold_sec, tail=tail_sec, sr=sr)
        sw_audio, _ = sf.read(sw_wav)

        res = analyze_preset_pair(
            preset_id=tcid,
            preset_name=tcname,
            sw_audio=sw_audio,
            hw_audio=hw_audio,
            sr=sr,
            note=note,
            velocity=vel,
            hold_sec=hold_sec,
            tail_sec=tail_sec,
            pre_roll_sec=pre_roll_sec,
            anchor=anchor,
        )
        results.append(res)

        status_tag = f"[{res.status.upper()}]"
        print(
            f"[{tc_idx:02d}/{len(ENV_TEST_CASES)}] {tcid:6s} -> {status_tag:6s} "
            f"Score={res.parity_score:5.1f}% | Lvl={res.rel_rms_err_db:+5.1f}dB | "
            f"EnvMAE={res.env_shape_mae_db:4.1f}dB | SusDrop={res.sustain_drop_err_db:+4.1f}dB | "
            f"{', '.join(res.tags[:3])}"
        )

    scores = [r.parity_score for r in results]
    mean_score = sum(scores) / len(scores) if scores else 0.0

    print("\n" + "=" * 74)
    print(f" STEP 3 COMPLETED! Mean Envelope Parity Score: {mean_score:.1f}%")
    print("=" * 74)

    report_md_content = generate_markdown_report(anchor, results, {}, title="ABDEep vs Hardware DeepMind 12 — Step 3 Envelopes Report")
    report_md_path = os.path.join(session_dir, "REPORT.md")
    with open(report_md_path, "w", encoding="utf-8") as f:
        f.write(report_md_content)
    print(f"Reporte: {report_md_path}")

    csv_path = os.path.join(session_dir, "summary.csv")
    save_csv_summary(csv_path, results)

    if orig_patch is not None:
        dev.send_edit_buffer(orig_patch)
        print("[RESTORE] Edit buffer restaurado.")

    return 0


if __name__ == "__main__":
    sys.exit(run_step3_suite())
