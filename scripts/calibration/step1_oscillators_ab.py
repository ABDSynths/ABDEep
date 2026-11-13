#!/usr/bin/env python3
"""Step 1: Pure Oscillators A/B Suite (Dry / Pure Analog Synthesis Core).

Compares raw hardware DCO waveforms (Saw, Pulse, Square, Tone Mod, Sync, Sub)
against ABDEep_Render without any filters, envelopes, LFOs, modulations or FX.
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from typing import Dict, List, Any

import numpy as np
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
)
from scripts.calibration.factory_presets_ab_suite import (
    create_init_patch,
    strip_fx_from_patch,
    render_software_bin,
    reset_hw_controllers_symmetric,
    build_edit_buffer_syx_bytes,
    generate_markdown_report,
    save_csv_summary,
)

OUTPUT_BASE_DIR = os.path.join(REPO_ROOT, "scratch", "live")


def make_clean_osc_patch(
    osc1_saw: int = 1,
    osc1_sqr: int = 0,
    osc1_pwm: int = 128,
    osc1_range: int = 1,       # 0=16', 1=8', 2=4'
    osc2_lvl: int = 0,         # 0..255
    osc2_range: int = 1,       # 0=16', 1=8', 2=4'
    osc2_pitch: int = 128,     # 128 = 0 st
    osc2_tone_mod: int = 0,    # 0..255
    osc_sync: int = 0,         # 0=off, 1=on
    noise_lvl: int = 0,        # 0..255
    hpf_boost: int = 0,        # 0=off, 1=on
    name: str = "RAW OSC",
) -> bytearray:
    """Builds a raw, totally dry patch with wide-open filter, flat organ VCA, no drift, no LFO, no FX."""
    p = create_init_patch(cutoff=255, name=name)
    p = strip_fx_from_patch(p, zero_drift=True)

    # OSC1
    p[14] = osc1_range
    p[18] = osc1_sqr
    p[19] = osc1_saw
    p[25] = osc1_pwm

    # OSC2
    p[15] = osc2_range
    p[26] = osc2_lvl
    p[27] = osc2_pitch
    p[28] = osc2_tone_mod

    # Sync & Noise
    p[20] = osc_sync
    p[33] = noise_lvl

    # Filter: wide open, 0 resonance, 0 env, 0 lfo, 4-Pole
    p[39] = 255  # Cutoff max
    p[40] = 0    # HPF 0
    p[41] = 0    # Reso 0
    p[42] = 0    # Env depth 0
    p[45] = 0    # LFO depth 0
    p[49] = 0    # Keytrack 0
    p[51] = 0    # 4-pole
    p[52] = hpf_boost

    # VCA: flat gate envelope with clean analog onset
    p[53] = 15   # Att (~15 ms for clean OTA analog onset without click)
    p[54] = 0    # Dec (0 ms)
    p[55] = 255  # Sus (100% full sustain)
    p[56] = 20   # Rel (fast release)
    p[80] = 255  # VCA Level (full)
    p[81] = 255  # VCA Env Depth (255 = standard envelope control)
    p[82] = 0    # Vel sens 0
    p[83] = 128  # Pan Spread = 128 (center)

    # Voice mode: Poly (single voice per note)
    p[85] = 0    # Poly
    p[92] = 1    # Key sync osc on

    # Voice Structure & Category (byte 240 must be 5 for DM12 DCO generators to activate)
    p[222] = 2   # FX Bypass
    p[239] = 0
    p[240] = 5
    p[241] = 128
    return p


# 12 Pure Core Oscillator Tests
OSC_TEST_CASES = [
    # 1. OSC1 Sawtooth solo across octaves
    {"id": "OSC_01", "name": "OSC1 Saw 8ft", "notes": [36, 60, 72],
     "patch": make_clean_osc_patch(osc1_saw=1, osc1_sqr=0, osc1_range=1, name="OSC1 Saw 8ft")},
    {"id": "OSC_02", "name": "OSC1 Saw 16ft", "notes": [36, 60],
     "patch": make_clean_osc_patch(osc1_saw=1, osc1_sqr=0, osc1_range=0, name="OSC1 Saw 16ft")},
    {"id": "OSC_03", "name": "OSC1 Saw 4ft", "notes": [60, 72],
     "patch": make_clean_osc_patch(osc1_saw=1, osc1_sqr=0, osc1_range=2, name="OSC1 Saw 4ft")},

    # 2. OSC1 Square solo & Pulse Width
    {"id": "OSC_04", "name": "OSC1 Square 50%", "notes": [36, 60, 72],
     "patch": make_clean_osc_patch(osc1_saw=0, osc1_sqr=1, osc1_pwm=128, name="OSC1 Sqr 50%")},
    {"id": "OSC_05", "name": "OSC1 Pulse 25%", "notes": [36, 60, 72],
     "patch": make_clean_osc_patch(osc1_saw=0, osc1_sqr=1, osc1_pwm=64, name="OSC1 Pul 25%")},
    {"id": "OSC_06", "name": "OSC1 Pulse 10%", "notes": [36, 60, 72],
     "patch": make_clean_osc_patch(osc1_saw=0, osc1_sqr=1, osc1_pwm=25, name="OSC1 Pul 10%")},

    # 3. OSC1 Dual Wave (Saw + Square simultaneous)
    {"id": "OSC_07", "name": "OSC1 Saw+Square", "notes": [36, 60, 72],
     "patch": make_clean_osc_patch(osc1_saw=1, osc1_sqr=1, osc1_pwm=128, name="OSC1 Saw+Sqr")},

    # 4. OSC2 Solo (Square with Tone Mod variations)
    {"id": "OSC_08", "name": "OSC2 Pure Sqr", "notes": [36, 60, 72],
     "patch": make_clean_osc_patch(osc1_saw=0, osc1_sqr=0, osc2_lvl=255, osc2_tone_mod=0, name="OSC2 Sqr Pure")},
    {"id": "OSC_09", "name": "OSC2 ToneMod 50%", "notes": [36, 60, 72],
     "patch": make_clean_osc_patch(osc1_saw=0, osc1_sqr=0, osc2_lvl=255, osc2_tone_mod=128, name="OSC2 ToneMod 50")},
    {"id": "OSC_10", "name": "OSC2 ToneMod Max", "notes": [36, 60, 72],
     "patch": make_clean_osc_patch(osc1_saw=0, osc1_sqr=0, osc2_lvl=255, osc2_tone_mod=255, name="OSC2 ToneMod Max")},

    # 5. Dual OSC & Hard Sync
    {"id": "OSC_11", "name": "Dual OSC (Saw+Sqr)", "notes": [36, 60, 72],
     "patch": make_clean_osc_patch(osc1_saw=1, osc1_sqr=0, osc2_lvl=255, osc2_pitch=128, name="Dual OSC 1+2")},
    {"id": "OSC_12", "name": "Hard Sync (+7st)", "notes": [36, 60, 72],
     "patch": make_clean_osc_patch(osc1_saw=1, osc1_sqr=0, osc2_lvl=255, osc2_pitch=128+7, osc_sync=1, name="Hard Sync 7st")},
]


def run_step1_suite():
    ts = time.strftime("%Y%m%d_%H%M%S")
    session_dir = os.path.join(OUTPUT_BASE_DIR, f"step1_oscillators_{ts}")
    patches_dir = os.path.join(session_dir, "patches")
    hw_wav_dir = os.path.join(session_dir, "wav_hw")
    sw_wav_dir = os.path.join(session_dir, "wav_sw")
    os.makedirs(patches_dir, exist_ok=True)
    os.makedirs(hw_wav_dir, exist_ok=True)
    os.makedirs(sw_wav_dir, exist_ok=True)

    print("=" * 74)
    print(" STEP 1: PURE OSCILLATORS FORENSIC A/B SUITE (DCO CORE & WAVEFORMS)")
    print(f" Tests: {len(OSC_TEST_CASES)} | Output: {session_dir}")
    print("=" * 74)

    dev = DeepMindDevice()
    if dev.midi_out is None:
        print("[ERROR] DeepMind 12 MIDI interface not found! Connect USB.")
        return 1

    backup_patch = dev.fetch_edit_buffer()
    if backup_patch:
        print(f"[BACKUP] Edit buffer respaldado.")

    sr = 44100
    pre_roll_sec = 0.22
    hold_sec = 1.00
    tail_sec = 0.35

    # ANCHOR
    print("\n[Step 0] Calibrando Ancla de Referencia...")
    anchor_patch = make_clean_osc_patch(osc1_saw=1, osc1_sqr=0, name="ANCHOR SAW")
    dev.send_edit_buffer(anchor_patch)
    time.sleep(0.15)
    reset_hw_controllers_symmetric(dev)
    time.sleep(0.12)

    hw_anchor = dev.play_and_record(note=60, velocity=100, hold_sec=1.0, tail_sec=0.3, sample_rate=sr, pre_roll_sec=pre_roll_sec)
    hw_anchor_wav = os.path.join(hw_wav_dir, "ANCHOR_SAW.wav")
    sf.write(hw_anchor_wav, hw_anchor, sr)

    anchor_bin = os.path.join(patches_dir, "ANCHOR_SAW.bin")
    with open(anchor_bin, "wb") as f:
        f.write(anchor_patch)

    sw_anchor_base = os.path.join(sw_wav_dir, "ANCHOR_SAW")
    sw_anchor_wav = render_software_bin(anchor_bin, sw_anchor_base, note=60, vel=100, hold=1.0, tail=0.3, sr=sr)
    sw_anchor, _ = sf.read(sw_anchor_wav)

    anchor = calibrate_anchor_from_pair(sw_anchor, hw_anchor, sr=sr, pre_roll_sec=pre_roll_sec, hold_sec=1.0)
    print(f"  -> Ancla L={anchor.gain_offset_L_db:+.2f} dB, R={anchor.gain_offset_R_db:+.2f} dB | Floor={anchor.noise_floor_L_db:.1f} dBFS")

    results = []
    stimulus_idx = 0
    total_stimuli = sum(len(tc["notes"]) for tc in OSC_TEST_CASES)

    for tc_idx, tc in enumerate(OSC_TEST_CASES, start=1):
        tcid = tc["id"]
        tcname = tc["name"]
        raw_p = tc["patch"]

        dev.send_edit_buffer(raw_p)
        time.sleep(0.12)
        reset_hw_controllers_symmetric(dev)
        time.sleep(0.08)

        patch_bin = os.path.join(patches_dir, f"{tcid}.bin")
        with open(patch_bin, "wb") as f:
            f.write(raw_p)

        print(f"\n[{tc_idx:02d}/{len(OSC_TEST_CASES)}] {tcid} \"{tcname}\"")

        for note in tc["notes"]:
            stimulus_idx += 1
            stag = f"n{note}"

            hw_audio = dev.play_and_record(note=note, velocity=100, hold_sec=hold_sec, tail_sec=tail_sec, sample_rate=sr, pre_roll_sec=pre_roll_sec)
            hw_wav = os.path.join(hw_wav_dir, f"{tcid}_{stag}.wav")
            sf.write(hw_wav, hw_audio, sr)

            sw_base = os.path.join(sw_wav_dir, f"{tcid}_{stag}")
            sw_wav = render_software_bin(patch_bin, sw_base, note=note, vel=100, hold=hold_sec, tail=tail_sec, sr=sr)
            sw_audio, _ = sf.read(sw_wav)

            res = analyze_preset_pair(
                preset_id=tcid,
                preset_name=tcname,
                sw_audio=sw_audio,
                hw_audio=hw_audio,
                sr=sr,
                note=note,
                velocity=100,
                hold_sec=hold_sec,
                tail_sec=tail_sec,
                pre_roll_sec=pre_roll_sec,
                anchor=anchor,
            )
            results.append(res)

            status_tag = f"[{res.status.upper()}]"
            print(
                f"  ({stimulus_idx:02d}/{total_stimuli}) n={note:2d} -> {status_tag:6s} "
                f"Score={res.parity_score:5.1f}% | Lvl={res.rel_rms_err_db:+5.1f}dB | "
                f"CentSus={res.cent_sustain_oct_err:+5.2f}oct | 1/3Oct={res.spec_third_oct_mae_db:4.1f}dB | "
                f"{', '.join(res.tags[:3])}"
            )

    mean_score = float(np.mean([r.parity_score for r in results]))
    print("\n" + "=" * 74)
    print(f" STEP 1 COMPLETED! Mean Oscillator Parity Score: {mean_score:.1f}%")
    print("=" * 74)

    # Export report
    report_md = os.path.join(session_dir, "REPORT.md")
    with open(report_md, "w", encoding="utf-8") as f:
        f.write(generate_markdown_report(anchor, results, {}))
    print(f"Reporte: {report_md}")

    if backup_patch:
        dev.send_edit_buffer(backup_patch)
        print("[RESTORE] Edit buffer restaurado.")
    dev.close()
    return 0


if __name__ == "__main__":
    sys.exit(run_step1_suite())
