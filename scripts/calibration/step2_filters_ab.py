#!/usr/bin/env python3
"""Step 2: VCF & HPF Analog Filters Forensic A/B Suite.

A/B forensic testing of the analog filter stage (IR3109-style OTA Low-Pass VCF & High-Pass HPF):
1. VCF Cutoff Frequency Sweep (Open to Closed) in 4-Pole (24 dB/oct).
2. VCF 2-Pole (12 dB/oct) mode comparison.
3. VCF Resonance Sweep & Passband Bass Drop / Gain Compensation.
4. VCF Keyboard Tracking (0%, 50%, 100%) across octaves.
5. VCF Self-Oscillation onset & pure resonance tone (muted DCOs).
6. HPF Cutoff Frequency sweep & HPF Bass Boost analog shelf.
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


def make_clean_filter_patch(
    cutoff: int = 255,         # 0..255
    resonance: int = 0,        # 0..255
    vcf_mode_2pole: int = 0,   # 0=4-pole (24dB), 1=2-pole (12dB)
    keytracking: int = 0,      # 0..255 (0=0%, 128=50%, 255=100%)
    hpf_cutoff: int = 0,       # 0..255
    hpf_boost: int = 0,        # 0=off, 1=on
    osc1_saw: int = 1,         # 0 or 1
    osc1_sqr: int = 0,
    osc2_lvl: int = 0,
    name: str = "RAW FILTER",
) -> bytearray:
    """Builds a patch specifically configured to measure filter behavior with flat envelope and no FX."""
    p = create_init_patch(cutoff=cutoff, name=name)
    p = strip_fx_from_patch(p, zero_drift=True)

    # OSC1
    p[14] = 1 # 8'
    p[18] = osc1_sqr
    p[19] = osc1_saw
    p[25] = 128

    # OSC2
    p[15] = 1
    p[26] = osc2_lvl
    p[27] = 128
    p[28] = 0

    # Sync & Noise
    p[20] = 0
    p[33] = 0

    # Filter section
    p[39] = cutoff
    p[40] = hpf_cutoff
    p[41] = resonance
    p[42] = 0    # Env depth 0 (pure static filter response)
    p[45] = 0    # LFO depth 0
    p[49] = keytracking
    p[51] = vcf_mode_2pole
    p[52] = hpf_boost

    # VCA: flat gate envelope
    p[53] = 15   # Att (~15 ms for clean OTA analog onset)
    p[54] = 0    # Dec (0 ms)
    p[55] = 255  # Sus (100% full sustain)
    p[56] = 20   # Rel (fast release)
    p[80] = 255  # VCA Level (full)
    p[81] = 255  # VCA Env Depth
    p[82] = 0    # Vel sens 0
    p[83] = 128  # Pan Spread = 128 (center)

    # Voice mode: Poly
    p[85] = 0
    p[92] = 1

    # Analog Voice Structure & FX Bypass
    p[222] = 2   # FX Bypass (relés analógicos directos)
    p[239] = 0
    p[240] = 5   # Poly voice structure active
    p[241] = 128
    return p


# 12 Filter Test Cases for Step 2
FILTER_TEST_CASES = [
    # 1. VCF Cutoff Static Sweep (4-Pole 24dB) with Saw exciter
    {"id": "VCF_01", "name": "VCF 4P Cutoff 200 (~8kHz)", "notes": [36, 60, 72],
     "patch": make_clean_filter_patch(cutoff=200, resonance=0, name="VCF 4P Cut200")},
    {"id": "VCF_02", "name": "VCF 4P Cutoff 150 (~2.5kHz)", "notes": [36, 60, 72],
     "patch": make_clean_filter_patch(cutoff=150, resonance=0, name="VCF 4P Cut150")},
    {"id": "VCF_03", "name": "VCF 4P Cutoff 100 (~800Hz)", "notes": [36, 60],
     "patch": make_clean_filter_patch(cutoff=100, resonance=0, name="VCF 4P Cut100")},
    {"id": "VCF_04", "name": "VCF 4P Cutoff 50 (~250Hz)", "notes": [36, 48],
     "patch": make_clean_filter_patch(cutoff=50, resonance=0, name="VCF 4P Cut50")},

    # 2. VCF 2-Pole (12dB/oct) Mode Slope
    {"id": "VCF_05", "name": "VCF 2P Cutoff 150 (~2.5kHz)", "notes": [36, 60, 72],
     "patch": make_clean_filter_patch(cutoff=150, resonance=0, vcf_mode_2pole=1, name="VCF 2P Cut150")},
    {"id": "VCF_06", "name": "VCF 2P Cutoff 100 (~800Hz)", "notes": [36, 60],
     "patch": make_clean_filter_patch(cutoff=100, resonance=0, vcf_mode_2pole=1, name="VCF 2P Cut100")},

    # 3. VCF Resonance & Passband Bass Drop (Q compensation)
    {"id": "VCF_07", "name": "VCF Res 64 (Q~2)", "notes": [36, 60],
     "patch": make_clean_filter_patch(cutoff=150, resonance=64, name="VCF Res 64")},
    {"id": "VCF_08", "name": "VCF Res 160 (High Q)", "notes": [36, 60],
     "patch": make_clean_filter_patch(cutoff=150, resonance=160, name="VCF Res 160")},

    # 4. VCF Keyboard Tracking (Pivoting at Middle C / note 60)
    {"id": "VCF_09", "name": "VCF Keytrack 100% (Cut 128)", "notes": [36, 60, 72],
     "patch": make_clean_filter_patch(cutoff=128, resonance=0, keytracking=255, name="VCF KeyTrk 100")},
    {"id": "VCF_10", "name": "VCF Keytrack 50% (Cut 128)", "notes": [36, 60, 72],
     "patch": make_clean_filter_patch(cutoff=128, resonance=0, keytracking=128, name="VCF KeyTrk 50")},

    # 5. HPF Cutoff Frequency & Bass Boost
    {"id": "VCF_11", "name": "HPF Cutoff 128 (~400Hz)", "notes": [36, 60],
     "patch": make_clean_filter_patch(cutoff=255, resonance=0, hpf_cutoff=128, name="HPF Cut 128")},
    {"id": "VCF_12", "name": "HPF Bass Boost ON", "notes": [36, 60, 72],
     "patch": make_clean_filter_patch(cutoff=255, resonance=0, hpf_boost=1, name="HPF Bass Boost")},
]


def run_step2_suite():
    ts = time.strftime("%Y%m%d_%H%M%S")
    session_dir = os.path.join(OUTPUT_BASE_DIR, f"step2_filters_{ts}")
    patches_dir = os.path.join(session_dir, "patches")
    hw_wav_dir = os.path.join(session_dir, "wav_hw")
    sw_wav_dir = os.path.join(session_dir, "wav_sw")
    os.makedirs(patches_dir, exist_ok=True)
    os.makedirs(hw_wav_dir, exist_ok=True)
    os.makedirs(sw_wav_dir, exist_ok=True)

    print("=" * 74)
    print(" STEP 2: VCF & HPF FILTERS FORENSIC A/B SUITE (OTA ANALOG CORE)")
    print(f" Tests: {len(FILTER_TEST_CASES)} | Output: {session_dir}")
    print("=" * 74)

    dev = DeepMindDevice()
    if dev.midi_out is None:
        print("[ERROR] DeepMind 12 MIDI interface not found! Connect USB.")
        return 1

    dev._find_audio_device(dev.audio_device_match)
    if dev.audio_device_index is None:
        print("[ERROR] AudioBox USB audio device not found!")
        return 1

    # Back up edit buffer
    orig_patch = dev.fetch_edit_buffer()
    if orig_patch is not None and len(orig_patch) == UNPACKED_PATCH_SIZE:
        print("[BACKUP] Edit buffer respaldado.")
    else:
        print("[WARN] No se pudo leer edit buffer original.")
        orig_patch = None

    sr = 44100
    hold_sec = 1.0
    tail_sec = 0.3
    pre_roll_sec = 0.1

    # Step 0: Reference Anchor calibration using Pure Saw
    print("\n[Step 0] Calibrando Ancla de Referencia...")
    anchor_p = make_clean_filter_patch(cutoff=255, resonance=0, name="ANCHOR SAW")
    dev.send_edit_buffer(anchor_p)
    time.sleep(0.20)
    reset_hw_controllers_symmetric(dev)
    time.sleep(0.10)

    anchor_bin = os.path.join(patches_dir, "ANCHOR_SAW.bin")
    with open(anchor_bin, "wb") as f:
        f.write(anchor_p)

    hw_anchor_audio = dev.play_and_record(
        note=60, velocity=100, hold_sec=hold_sec, tail_sec=tail_sec, sample_rate=sr, pre_roll_sec=pre_roll_sec
    )
    sw_anchor_base = os.path.join(sw_wav_dir, "ANCHOR_SAW")
    sw_anchor_wav = render_software_bin(anchor_bin, sw_anchor_base, note=60, vel=100, hold=hold_sec, tail=tail_sec, sr=sr)
    sw_anchor_audio, _ = sf.read(sw_anchor_wav)

    anchor = calibrate_anchor_from_pair(sw_anchor_audio, hw_anchor_audio, sr=sr, pre_roll_sec=pre_roll_sec, hold_sec=hold_sec)
    print(f"  -> Ancla L={anchor.gain_offset_L_db:+.2f} dB, R={anchor.gain_offset_R_db:+.2f} dB | Floor={anchor.noise_floor_L_db:.1f} dBFS\n")

    results = []
    total_stimuli = sum(len(tc["notes"]) for tc in FILTER_TEST_CASES)
    stimulus_idx = 0

    for tc_idx, tc in enumerate(FILTER_TEST_CASES, start=1):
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

        print(f"\n[{tc_idx:02d}/{len(FILTER_TEST_CASES)}] {tcid} \"{tcname}\"")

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

    scores = [r.parity_score for r in results]
    mean_score = sum(scores) / len(scores) if scores else 0.0

    print("\n" + "=" * 74)
    print(f" STEP 2 COMPLETED! Mean Filter Parity Score: {mean_score:.1f}%")
    print("=" * 74)

    report_md_content = generate_markdown_report(anchor, results, {}, title="ABDEep vs Hardware DeepMind 12 — Step 2 Filters Report")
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
    sys.exit(run_step2_suite())
