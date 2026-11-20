#!/usr/bin/env python3
"""Step 4: LFOs & Analog Voice Drift Forensic A/B Suite.

A/B forensic testing of low frequency modulation generators & analog voice spread:
1. LFO 1 Rates (0.1 Hz, 1.0 Hz, 5.0 Hz, 15.0 Hz).
2. LFO 1 Waveform Shapes (Sine, Triangle, Square, Ramp Up, Ramp Down, S&H).
3. LFO Slew Rate smoothing behavior.
4. Voice Pan Spread across 6 discrete voices.
5. Voice & Parameter Drift analog detune range.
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
from scripts.calibration.lfo_metrics import (
    compare_lfo_pair,
    format_pair_line,
    lfo_report_lines,
    write_lfo_csv,
)

OUTPUT_BASE_DIR = os.path.join(REPO_ROOT, "scratch", "live")


def make_clean_lfo_patch(
    lfo1_rate: int = 64,
    lfo1_shape: int = 1,     # 0=Sine, 1=Tri, 2=Square, 3=RampUp, 4=RampDn, 5=S&H
    lfo1_slew: int = 0,
    pitch_mod: int = 0,      # Byte 21 (osc1_pitch_mod depth)
    vcf_lfo_mod: int = 0,    # Byte 45 (vcf_lfo_depth)
    pan_spread: int = 128,   # Byte 83
    voice_drift: int = 0,    # Byte 86
    cutoff: int = 255,
    name: str = "RAW LFO",
) -> bytearray:
    """Clean patch for LFO measurements."""
    p = create_init_patch(cutoff=cutoff, name=name)
    p = strip_fx_from_patch(p, zero_drift=(voice_drift == 0))

    # LFO 1 (Bytes 0-6)
    p[0] = lfo1_rate
    p[1] = 0     # delay
    p[2] = lfo1_shape
    p[3] = 1     # key sync
    p[4] = 0     # arp sync
    p[5] = 0     # poly mode
    p[6] = lfo1_slew

    # OSC1 Saw
    p[14] = 1 # 8'
    p[18] = 0
    p[19] = 1
    p[21] = pitch_mod  # OSC1 LFO pitch mod
    p[25] = 128
    p[26] = 0 # OSC2 off
    p[33] = 0 # Noise off

    # Filter
    p[39] = cutoff
    p[40] = 0
    p[41] = 0
    p[42] = 0
    p[45] = vcf_lfo_mod
    p[49] = 0

    # VCA flat sustain
    p[53] = 15
    p[54] = 0
    p[55] = 255
    p[56] = 20
    p[80] = 255
    p[81] = 255
    p[82] = 0
    p[83] = pan_spread
    p[86] = voice_drift

    # Poly mode
    p[85] = 0
    p[92] = 1

    # Analog Voice Structure & FX Bypass
    p[222] = 2
    p[239] = 0
    p[240] = 5
    p[241] = 128
    return p


# `lfo` carries the modulation carrier used by the rate/waveform metrics: the
# vibrato cases move pitch, the filter cases move the spectral centroid. The
# pan/drift cases carry no LFO and are measured by the RMS suite alone.
#
# The filter cases hold for 6 s: the session of 2026-11-10 showed the software
# LFO at rate byte 70 running slower than the old 1.2 s window, so there was not
# even one cycle to measure. 6 s covers 3 cycles down to 0.5 Hz.
LFO_TEST_CASES = [
    # 1. LFO Pitch Vibrato Rates (Triangle shape, pitch mod = 50)
    {"id": "LFO_01", "name": "LFO Vibrato Slow (Rate=40, ~1.5Hz)", "note": 60, "hold": 4.0, "tail": 0.3,
     "lfo": "pitch",
     "patch": make_clean_lfo_patch(lfo1_rate=40, lfo1_shape=1, pitch_mod=50, name="Vibrato 1.5Hz")},
    {"id": "LFO_02", "name": "LFO Vibrato Medium (Rate=90, ~5.5Hz)", "note": 60, "hold": 4.0, "tail": 0.3,
     "lfo": "pitch",
     "patch": make_clean_lfo_patch(lfo1_rate=90, lfo1_shape=1, pitch_mod=50, name="Vibrato 5.5Hz")},
    {"id": "LFO_03", "name": "LFO Vibrato Fast (Rate=150, ~12Hz)", "note": 60, "hold": 4.0, "tail": 0.3,
     "lfo": "pitch",
     "patch": make_clean_lfo_patch(lfo1_rate=150, lfo1_shape=1, pitch_mod=50, name="Vibrato 12Hz")},

    # 2. LFO Waveform Shapes (Filter Wah-Wah modulation, Cutoff=120, Mod=80)
    {"id": "LFO_04", "name": "LFO Filter Sine (Shape=0, Rate=70)", "note": 60, "hold": 6.0, "tail": 0.3,
     "lfo": "vcf",
     "patch": make_clean_lfo_patch(lfo1_rate=70, lfo1_shape=0, cutoff=120, vcf_lfo_mod=80, name="LFO Sine VCF")},
    {"id": "LFO_05", "name": "LFO Filter Square (Shape=2, Rate=70)", "note": 60, "hold": 6.0, "tail": 0.3,
     "lfo": "vcf",
     "patch": make_clean_lfo_patch(lfo1_rate=70, lfo1_shape=2, cutoff=120, vcf_lfo_mod=80, name="LFO Sqr VCF")},
    {"id": "LFO_06", "name": "LFO Filter RampDn (Shape=4, Rate=70)", "note": 60, "hold": 6.0, "tail": 0.3,
     "lfo": "vcf",
     "patch": make_clean_lfo_patch(lfo1_rate=70, lfo1_shape=4, cutoff=120, vcf_lfo_mod=80, name="LFO RampDn VCF")},
    {"id": "LFO_07", "name": "LFO Filter S&H (Shape=5, Rate=70)", "note": 60, "hold": 6.0, "tail": 0.3,
     "lfo": "vcf",
     "patch": make_clean_lfo_patch(lfo1_rate=70, lfo1_shape=5, cutoff=120, vcf_lfo_mod=80, name="LFO S&H VCF")},

    # 3. LFO Slew Rate Smoothing
    {"id": "LFO_08", "name": "LFO Square Slewed (Shape=2, Slew=150)", "note": 60, "hold": 6.0, "tail": 0.3,
     "lfo": "vcf",
     "patch": make_clean_lfo_patch(lfo1_rate=70, lfo1_shape=2, lfo1_slew=150, cutoff=120, vcf_lfo_mod=80, name="LFO Sqr Slew")},

    # 4. Pan Spread & Analog Voice Drift (Poly voice cycling across 3 notes)
    {"id": "LFO_09", "name": "Voice Pan Spread Max (Spread=255) n=36", "note": 36, "hold": 0.8, "tail": 0.3,
     "patch": make_clean_lfo_patch(pan_spread=255, name="Pan Spread 255")},
    {"id": "LFO_10", "name": "Voice Pan Spread Max (Spread=255) n=60", "note": 60, "hold": 0.8, "tail": 0.3,
     "patch": make_clean_lfo_patch(pan_spread=255, name="Pan Spread 255")},
    {"id": "LFO_11", "name": "Voice Pan Spread Max (Spread=255) n=72", "note": 72, "hold": 0.8, "tail": 0.3,
     "patch": make_clean_lfo_patch(pan_spread=255, name="Pan Spread 255")},
    {"id": "LFO_12", "name": "Analog Voice Drift High (Drift=200)", "note": 60, "hold": 1.2, "tail": 0.3,
     "patch": make_clean_lfo_patch(voice_drift=200, name="Voice Drift High")},
]


def run_step4_suite():
    ts = time.strftime("%Y%m%d_%H%M%S")
    session_dir = os.path.join(OUTPUT_BASE_DIR, f"step4_lfo_drift_{ts}")
    patches_dir = os.path.join(session_dir, "patches")
    hw_wav_dir = os.path.join(session_dir, "wav_hw")
    sw_wav_dir = os.path.join(session_dir, "wav_sw")
    os.makedirs(patches_dir, exist_ok=True)
    os.makedirs(hw_wav_dir, exist_ok=True)
    os.makedirs(sw_wav_dir, exist_ok=True)

    print("=" * 74)
    print(" STEP 4: LFOS & ANALOG VOICE DRIFT FORENSIC A/B SUITE")
    print(f" Tests: {len(LFO_TEST_CASES)} | Output: {session_dir}")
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
    anchor_p = make_clean_lfo_patch(name="ANCHOR SAW")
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
    lfo_rows = []

    for tc_idx, tc in enumerate(LFO_TEST_CASES, start=1):
        tcid = tc["id"]
        tcname = tc["name"]
        note = tc["note"]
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
            note=note, velocity=100, hold_sec=hold_sec, tail_sec=tail_sec, sample_rate=sr, pre_roll_sec=pre_roll_sec
        )
        hw_wav = os.path.join(hw_wav_dir, f"{tcid}_n{note}.wav")
        sf.write(hw_wav, hw_audio, sr)

        sw_base = os.path.join(sw_wav_dir, f"{tcid}_n{note}")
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
            f"[{tc_idx:02d}/{len(LFO_TEST_CASES)}] {tcid:6s} -> {status_tag:6s} "
            f"Score={res.parity_score:5.1f}% | Lvl={res.rel_rms_err_db:+5.1f}dB | "
            f"CentSus={res.cent_sustain_oct_err:+5.2f}oct | 1/3Oct={res.spec_third_oct_mae_db:4.1f}dB | "
            f"{', '.join(res.tags[:3])}"
        )

        # Rate and waveform of the modulation itself: the RMS/spectral pair
        # above says how loud and how bright the take is, not how fast the LFO
        # runs or what shape it has.
        lfo_kind = tc.get("lfo")
        if lfo_kind:
            pair = compare_lfo_pair(
                hw_audio=hw_audio,
                sw_audio=sw_audio,
                sr=sr,
                kind=lfo_kind,
                pre_roll_sec=pre_roll_sec,
                hold_sec=hold_sec,
            )
            print(format_pair_line(tcid, pair))
            lfo_rows.append((tcid, tcname, pair))

    scores = [r.parity_score for r in results]
    mean_score = sum(scores) / len(scores) if scores else 0.0

    print("\n" + "=" * 74)
    print(f" STEP 4 COMPLETED! Mean LFO/Drift Parity Score: {mean_score:.1f}%")
    print("=" * 74)

    report_md_content = generate_markdown_report(anchor, results, {}, title="ABDEep vs Hardware DeepMind 12 — Step 4 LFOs Report")
    report_md_path = os.path.join(session_dir, "REPORT.md")
    with open(report_md_path, "w", encoding="utf-8") as f:
        f.write(report_md_content)
    print(f"Reporte: {report_md_path}")

    csv_path = os.path.join(session_dir, "summary.csv")
    save_csv_summary(csv_path, results)

    if lfo_rows:
        with open(report_md_path, "a", encoding="utf-8") as f:
            f.write("\n".join(lfo_report_lines(lfo_rows)))
        lfo_csv_path = os.path.join(session_dir, "lfo_metrics.csv")
        write_lfo_csv(lfo_csv_path, lfo_rows)
        print(f"Métricas LFO: {lfo_csv_path}")

    if orig_patch is not None:
        dev.send_edit_buffer(orig_patch)
        print("[RESTORE] Edit buffer restaurado.")

    return 0


if __name__ == "__main__":
    sys.exit(run_step4_suite())
