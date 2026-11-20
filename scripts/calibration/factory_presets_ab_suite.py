#!/usr/bin/env python3
"""Factory Presets Point-to-Point A/B Suite (Hardware DeepMind 12 vs ABDEep).

Automates systematic dry (FX-bypassed) A/B comparison across 25-30 real Factory
Presets with multiple MIDI notes and hold/release durations:
  1. Backs up current hardware Edit Buffer (e.g. INIT SAW TEST) and restores on exit.
  2. Captures Step-0 Anchor ("INIT SAW TEST") to calibrate AudioBox L/R gain & noise floor.
  3. Extracts factory presets from official Synth Bank A..H .syx files, strips FX
     (FX1..4 = Off, FX Mode = Bypass), sends to hardware Edit Buffer, verifies
     round-trip 242-byte identity, records hardware audio, and renders exact same
     242-byte binary via ABDEep_Render.exe.
  4. Performs point-to-point time-frequency analysis and generates forensic reports
     (REPORT.md, summary_metrics.csv, session_manifest.json).
  5. Supports fast offline C++ iteration via `--rerender-sw` against saved HW WAVs!

Usage Examples:
  # Check hardware connection & list curated 30 presets
  python scripts/calibration/factory_presets_ab_suite.py --probe
  python scripts/calibration/factory_presets_ab_suite.py --list-presets

  # Run full 30-preset x 3-note live hardware A/B capture & comparison (~4.5 min)
  python scripts/calibration/factory_presets_ab_suite.py --run

  # Quick smoke test on first 5 presets x 2 notes (~35 sec)
  python scripts/calibration/factory_presets_ab_suite.py --run --limit 5 --quick

  # Custom bank & program range (e.g., first 25 non-arp presets of Bank A)
  python scripts/calibration/factory_presets_ab_suite.py --run --bank A --programs 0-29

  # Re-render ONLY software C++ against already-recorded hardware session (~6 sec!)
  python scripts/calibration/factory_presets_ab_suite.py --rerender-sw
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import subprocess
import sys
import time
from datetime import datetime
from typing import Dict, List, Optional, Tuple, Any

import numpy as np
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deepmind_device import (
    DeepMindDevice,
    UNPACKED_PATCH_SIZE,
    unpack_deepmind_sysex,
    pack_deepmind_sysex,
)
from init_patch import create_init_patch
from preset_ab_analyzer import (
    AnchorCalibration,
    PointToPointResult,
    calibrate_anchor_from_pair,
    analyze_preset_pair,
    extract_patch_features,
    OSC_RANGE_NAMES,
    generate_markdown_report,
)

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BANKS_DIR = os.path.join(REPO_ROOT, "resources", "banks", "Factory Banks V1.1.2")
LIVE_ROOT = os.path.join(REPO_ROOT, "scratch", "live")
LATEST_PTR_FILE = os.path.join(LIVE_ROOT, "latest_factory_ab_session.txt")
RENDER_EXE = os.path.join(
    REPO_ROOT, "build", "ABDEep_Render_artefacts", "Release", "ABDEep_Render.exe"
)

# Curated 30 Factory Presets across Banks A, B, C covering all subtractive/mod topologies:
# Basses, Sync Leads, 2-Pole/4-Pole Filters, High Resonance, Unison/Mono/Poly,
# Brass, Vintage Strings, EP/Keys/Plucks, Pads, ModMatrix & Control Sequencer (all Arp=OFF).
CURATED_30_SPECS: List[Tuple[str, int, str]] = [
    # --- Bank A (12 presets) ---
    ("A", 0,  "Poly Keys / ModMatrix (Blue Dolphin BC)"),
    ("A", 2,  "Control Seq Pad (Heaven Pad KA)"),
    ("A", 3,  "Hard Sync + 2-Pole + Uni2 (Rich Rises DK)"),
    ("A", 4,  "Mono4 Sync Bass + 2-Pole (Hammer Bass KA)"),
    ("A", 7,  "Inv Filter Env Poly (Robbie2 RBr)"),
    ("A", 8,  "High Reso Sync Uni3 (Outer Rim JD)"),
    ("A", 11, "Mono2 Saw+Pulse Bass (Bullish DG)"),
    ("A", 15, "Warm Analog Pad Uni2 (AfterGlow RD)"),
    ("A", 16, "Classic 2-Pole Brass (Brassy KA)"),
    ("A", 21, "Sync + Reso Morph (Phat Morph KA)"),
    ("A", 28, "Poly8 FM/Sync EP Keys (TineEP1 DG)"),
    ("A", 31, "Jupiter Reso Synth (Juppy Synth KA)"),

    # --- Bank B (10 presets) ---
    ("B", 0,  "Sync Pluck Pad InvEnv (PluckPad BC)"),
    ("B", 1,  "2-Pole Pulse Strings (2P Strings BC)"),
    ("B", 2,  "Mono4 Bright Lead (Britelead BC)"),
    ("B", 6,  "Mono2 Reso Lead (Mean Lead BC)"),
    ("B", 8,  "4-Pole Pure Saw Brass (Brass BC)"),
    ("B", 16, "2-Pole Funk Clav/Sync (Funkin'FilthyBC)"),
    ("B", 25, "Dual-Osc Vox Pad (SoftVox BC)"),
    ("B", 26, "Mono Sync Lead (DeepLeadBC)"),
    ("B", 27, "Mono Sync Bass (OD Bass BC)"),
    ("B", 33, "2-Pole Vintage Poly (DeepCheez BC)"),

    # --- Bank C (8 presets) ---
    ("C", 0,  "High-Reso Pluck Bass (Bass Pong RD)"),
    ("C", 1,  "2-Pole Reso Tines (Soft Tines RD)"),
    ("C", 3,  "Mono Pulse+OSC2 Bass (ClassicBass RD)"),
    ("C", 7,  "8-Slot ModMatrix Pluck (TexturePluck RD)"),
    ("C", 10, "PWM + Reso Pad (Changin ColorRD)"),
    ("C", 15, "Mono4 Reso Pulse Bass (Pulse Bass RD)"),
    ("C", 18, "Uni3 Lush Pad (Weaver Pad RD)"),
    ("C", 27, "Uni12 Sub/Murk Bass (Murk Bass RD)"),
]

STIMULUS_PROFILES: Dict[str, List[Dict[str, Any]]] = {
    "multi3": [
        {"tag": "C2_short",   "note": 36, "vel": 100, "hold": 0.40, "tail": 0.45},
        {"tag": "C4_sustain", "note": 60, "vel": 100, "hold": 1.10, "tail": 0.70},
        {"tag": "C5_bright",  "note": 72, "vel": 115, "hold": 0.55, "tail": 0.45},
    ],
    "quick2": [
        {"tag": "C2_short",   "note": 36, "vel": 100, "hold": 0.40, "tail": 0.40},
        {"tag": "C4_sustain", "note": 60, "vel": 100, "hold": 1.00, "tail": 0.60},
    ],
    "single": [
        {"tag": "C4_sustain", "note": 60, "vel": 100, "hold": 1.10, "tail": 0.70},
    ],
}


def load_bank_patches(bank_letter: str) -> List[bytearray]:
    """Loads all 128 unpacked 242-byte patches from a Factory Bank .syx file."""
    syx_path = os.path.join(BANKS_DIR, f"Synth Bank {bank_letter.upper()}.syx")
    if not os.path.isfile(syx_path):
        raise FileNotFoundError(f"Factory bank file not found: {syx_path}")

    raw = open(syx_path, "rb").read()
    patches: List[Optional[bytearray]] = [None] * 128
    idx = 0
    seq_prog = 0
    while idx < len(raw):
        if raw[idx] == 0xF0:
            end = raw.find(0xF7, idx)
            if end == -1:
                break
            frame = raw[idx : end + 1]
            if len(frame) >= 290 and frame[6] == 0x02:
                prog_num = frame[9] & 0x7F
                unpacked = unpack_deepmind_sysex(frame[10:end])
                if len(unpacked) == UNPACKED_PATCH_SIZE:
                    target_idx = prog_num if patches[prog_num] is None else seq_prog
                    if 0 <= target_idx < 128:
                        patches[target_idx] = unpacked
                    seq_prog += 1
            idx = end + 1
        else:
            idx += 1

    return [p if p is not None else bytearray(UNPACKED_PATCH_SIZE) for p in patches]


def get_patch_name(patch_242: bytes | bytearray) -> str:
    raw = bytes(patch_242[223:239])
    # Recortar en el primer byte nulo para evitar contaminar CSVs y Markdown con \x00
    if b"\x00" in raw:
        raw = raw.split(b"\x00", 1)[0]
    return raw.decode("ascii", errors="replace").strip()


def strip_fx_from_patch(patch_242: bytes | bytearray, zero_drift: bool = False) -> bytearray:
    """Disables all 4 FX slots and sets global FX Mode to Bypass (2) without altering synth/mod bytes."""
    out = bytearray(patch_242)
    out[166] = 0  # FX1 Type = Off
    out[179] = 0  # FX2 Type = Off
    out[192] = 0  # FX3 Type = Off
    out[205] = 0  # FX4 Type = Off
    out[222] = 2  # FX Mode  = Bypass (0=Insert, 1=Send, 2=Bypass)
    if zero_drift:
        out[88] = 0  # Voice Drift = 0
        out[89] = 0  # Param Drift = 0
    return out


def build_edit_buffer_syx_bytes(patch_242: bytes | bytearray, device_id: int = 0) -> bytes:
    """Builds a standalone 289-byte DeepMind 12 Edit Buffer Dump (.syx) message."""
    packed = pack_deepmind_sysex(patch_242)
    msg = bytearray([0xF0, 0x00, 0x20, 0x32, 0x20, device_id & 0x7F, 0x04, 0x07])
    msg.extend(packed)
    msg.append(0xF7)
    return bytes(msg)


def reset_hw_controllers_symmetric(dev: DeepMindDevice, channel: int = 0):
    """Sets all MIDI controllers on hardware to 0 so HW matches ABDEep_Render initial state."""
    dev.all_notes_off(channel=channel)
    dev.send_cc(120, 0, channel=channel)  # All Sound Off
    for cc in (1, 2, 4, 11, 64):          # ModWheel, Breath, Foot, Expression, Sustain -> 0
        dev.send_cc(cc, 0, channel=channel)
    dev.send_aftertouch(0, channel=channel)
    dev.send_pitchwheel(0, channel=channel)


def render_software_bin(
    patch_bin_path: str,
    out_base: str,
    note: int,
    vel: int,
    hold: float,
    tail: float,
    sr: int = 44100,
    calib_path: Optional[str] = None,
    cc_at: Optional[str] = None,
) -> str:
    """Renders exact 242-byte patch binary through ABDEep_Render.exe.

    `cc_at` passes a controller event to the renderer so the software side sees
    the same hand position as the hardware take (format T:CC=VAL, e.g. "0:1=127").
    """
    if not os.path.isfile(RENDER_EXE):
        raise FileNotFoundError(
            f"ABDEep_Render.exe not found at {RENDER_EXE}. Build target ABDEep_Render first."
        )
    cmd = [
        RENDER_EXE,
        "--raw-bin", patch_bin_path,
        "--note", str(note),
        "--vel", str(vel),
        "--hold", f"{hold:g}",
        "--tail", f"{tail:g}",
        "--sr", str(sr),
        "--out", out_base,
    ]
    if calib_path:
        cmd.extend(["--calib", calib_path])
    if cc_at:
        cmd.extend(["--cc-at", cc_at])

    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(
            f"ABDEep_Render failed ({res.returncode}):\n{res.stdout}\n{res.stderr}"
        )
    return out_base + ".wav"


def parse_programs_spec(spec: str) -> List[int]:
    out: List[int] = []
    for part in spec.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            a, b = part.split("-", 1)
            for p in range(int(a), int(b) + 1):
                if 0 <= p < 128 and p not in out:
                    out.append(p)
        else:
            p = int(part)
            if 0 <= p < 128 and p not in out:
                out.append(p)
    return out


def parse_custom_notes(spec: str) -> List[Dict[str, Any]]:
    """Parses e.g. '36:0.4:0.45,60:1.1:0.7,72:0.55:0.45'."""
    items = []
    for idx, chunk in enumerate(spec.split(",")):
        parts = [x.strip() for x in chunk.split(":")]
        note = int(parts[0])
        hold = float(parts[1]) if len(parts) > 1 else 1.0
        tail = float(parts[2]) if len(parts) > 2 else 0.6
        vel = int(parts[3]) if len(parts) > 3 else 100
        items.append({"tag": f"N{note}_{idx}", "note": note, "vel": vel, "hold": hold, "tail": tail})
    return items


def build_preset_list(args: argparse.Namespace) -> List[Dict[str, Any]]:
    """Builds target list of factory presets to test."""
    bank_cache: Dict[str, List[bytearray]] = {}

    def get_bank(b: str) -> List[bytearray]:
        b = b.upper()
        if b not in bank_cache:
            bank_cache[b] = load_bank_patches(b)
        return bank_cache[b]

    entries: List[Dict[str, Any]] = []

    if args.bank:
        b = args.bank.upper()
        patches = get_bank(b)
        progs = parse_programs_spec(args.programs) if args.programs else list(range(128))
        for p in progs:
            raw_patch = patches[p]
            if not args.include_arp and raw_patch[155] != 0:
                continue
            pname = get_patch_name(raw_patch)
            entries.append({
                "id": f"{b}{p:03d}",
                "bank": b,
                "program": p,
                "name": pname,
                "desc": f"Bank {b} Prog {p + 1}",
                "raw_patch": raw_patch,
            })
    else:
        for b, p, desc in CURATED_30_SPECS:
            raw_patch = get_bank(b)[p]
            pname = get_patch_name(raw_patch)
            entries.append({
                "id": f"{b}{p:03d}",
                "bank": b,
                "program": p,
                "name": pname,
                "desc": desc,
                "raw_patch": raw_patch,
            })

    if args.limit and args.limit > 0:
        entries = entries[: args.limit]
    return entries


def save_csv_summary(
    csv_path: str,
    results: List[PointToPointResult],
    patch_features_by_id: Dict[str, Dict[str, Any]] | None = None,
):
    if not results:
        return
    rows = [r.to_dict() for r in results]
    feats_by_id = patch_features_by_id or {}
    for row in rows:
        # Rangos de oscilador y pitch real del patch, para que el CSV no dependa
        # de la linea "Arquitectura Patch" del Markdown.
        feat = feats_by_id.get(row.get("preset_id"), {}) or {}
        o1 = feat.get("osc1_range")
        o2 = feat.get("osc2_range")
        row["osc1_range"] = o1
        row["osc1_range_oct"] = OSC_RANGE_NAMES.get(o1, "?") if o1 is not None else None
        row["osc2_range"] = o2
        row["osc2_range_oct"] = OSC_RANGE_NAMES.get(o2, "?") if o2 is not None else None
        row["osc2_pitch_st"] = feat.get("osc2_pitch")
        row["tags"] = ";".join(row.get("tags", []))
    fieldnames = list(rows[0].keys())
    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def cmd_list_presets(args: argparse.Namespace) -> int:
    entries = build_preset_list(args)
    print(f"Selected Factory Presets ({len(entries)} total):")
    print("-" * 92)
    print(f"{'ID':<6} {'Name':<18} {'VoiceMode':<10} {'VCF':<18} {'OSC2':<6} {'Mod':<4} {'Role / Notes'}")
    print("-" * 92)
    for e in entries:
        feat = extract_patch_features(e["raw_patch"])
        vcf_s = f"{'2P' if feat['vcf_2pole'] else '4P'} C={feat['vcf_cutoff']:3d} R={feat['vcf_reso']:3d}"
        print(
            f"{e['id']:<6} {e['name']:<18} {feat['voice_mode_name']:<10} {vcf_s:<18} "
            f"{feat['osc2_level']:>4d}   {feat['mod_slot_count']:>2d}   {e['desc']}"
        )
    return 0


def cmd_probe() -> int:
    print("==================================================================")
    print(" Hardware DeepMind 12 + AudioBox USB Readiness Probe              ")
    print("==================================================================")
    dev = DeepMindDevice()
    dev._find_audio_device(dev.audio_device_match)
    print(f"MIDI In:   {dev.midi_in.name if dev.midi_in else '[MISSING]'}")
    print(f"MIDI Out:  {dev.midi_out.name if dev.midi_out else '[MISSING]'}")
    print(f"Audio In:  {dev.audio_device_name if dev.audio_device_name else '[MISSING]'} (idx={dev.audio_device_index})")
    print(f"RenderCLI: {'[OK] ' + RENDER_EXE if os.path.isfile(RENDER_EXE) else '[MISSING] ' + RENDER_EXE}")

    if not dev.is_connected() or dev.audio_device_index is None:
        dev.close()
        return 1

    patch = dev.fetch_edit_buffer()
    if patch is None:
        print("[FAIL] Could not fetch Edit Buffer via SysEx 0x03.")
        dev.close()
        return 1

    feat = extract_patch_features(patch)
    print(f"[OK] Current Hardware Edit Buffer: \"{get_patch_name(patch)}\"")
    print(
        f"     Voice={feat['voice_mode_name']}, Cutoff={feat['vcf_cutoff']}, Reso={feat['vcf_reso']}, "
        f"Env1(A={feat['env1_atk']},D={feat['env1_dec']},S={feat['env1_sus']},R={feat['env1_rel']})"
    )
    dev.close()
    return 0


def cmd_run_live(args: argparse.Namespace) -> int:
    entries = build_preset_list(args)
    if not entries:
        print("[ERROR] No presets matched selection criteria.")
        return 1

    if args.notes:
        stimuli = parse_custom_notes(args.notes)
    elif args.quick:
        stimuli = STIMULUS_PROFILES["quick2"]
    elif args.single:
        stimuli = STIMULUS_PROFILES["single"]
    else:
        stimuli = STIMULUS_PROFILES["multi3"]

    sr = args.sr
    pre_roll_sec = 0.22

    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    session_dir = args.session_dir or os.path.join(LIVE_ROOT, f"factory_ab_{stamp}")
    patches_dir = os.path.join(session_dir, "patches")
    hw_wav_dir = os.path.join(session_dir, "wav_hw")
    sw_wav_dir = os.path.join(session_dir, "wav_sw")
    os.makedirs(patches_dir, exist_ok=True)
    os.makedirs(hw_wav_dir, exist_ok=True)
    os.makedirs(sw_wav_dir, exist_ok=True)

    dev = DeepMindDevice()
    dev._find_audio_device(dev.audio_device_match)
    if not dev.is_connected() or dev.audio_device_index is None:
        print("[ERROR] DeepMind 12 MIDI or AudioBox USB input not available.")
        dev.close()
        return 1

    total_takes = len(entries) * len(stimuli)
    est_sec = sum(pre_roll_sec + s["hold"] + s["tail"] + 0.22 for s in stimuli) * len(entries) + 3.0

    print("==========================================================================")
    print(f" ABDEep Factory Presets Point-to-Point Live A/B Suite")
    print(f" Presets: {len(entries)} | Stimuli/preset: {len(stimuli)} | Total captures: {total_takes}")
    print(f" FX Strip: {'OFF (Keeping FX)' if args.keep_fx else 'ON (FX Mode=Bypass, Slots=0)'}")
    print(f" Session Dir: {session_dir}")
    print(f" Estimated Duration: ~{est_sec / 60.0:.1f} minutes")
    print("==========================================================================")

    # Backup user's current hardware Edit Buffer (e.g. INIT SAW TEST)
    backup_patch = dev.fetch_edit_buffer()
    if backup_patch is not None:
        backup_path = os.path.join(session_dir, "backup_user_edit_buffer.bin")
        with open(backup_path, "wb") as f:
            f.write(backup_patch)
        print(f"[BACKUP] Saved initial hardware Edit Buffer (\"{get_patch_name(backup_patch)}\")")

    results: List[PointToPointResult] = []
    patch_features_by_id: Dict[str, Dict[str, Any]] = {}

    try:
        # ------------------------------------------------------------------
        # STEP 0: Reference Anchor Calibration ("INIT SAW TEST")
        # ------------------------------------------------------------------
        print("\n[Step 0] Recording Reference Anchor (INIT SAW TEST @ C4)...")
        # Warm up Windows audio input driver once so Step 0 has zero stream-open click
        import sounddevice as sd
        _ = sd.rec(frames=int(0.15 * sr), samplerate=sr, channels=2, dtype="float32", device=dev.audio_device_index)
        sd.wait()

        anchor_patch = create_init_patch(cutoff=255, name="INIT SAW ANCHOR")
        anchor_patch = strip_fx_from_patch(anchor_patch, zero_drift=True)
        anchor_patch[83] = 128  # vca_pan_spread = 128 (bipolar center 0 -> strictly centered L=R on HW)
        anchor_patch[92] = 1  # osc_key_reset = ON for deterministic anchor

        dev.send_edit_buffer(anchor_patch)
        time.sleep(0.15)
        reset_hw_controllers_symmetric(dev)
        time.sleep(0.12)

        verified_anchor = dev.fetch_edit_buffer() or anchor_patch
        anchor_bin = os.path.join(patches_dir, "ANCHOR_INIT_SAW.bin")
        with open(anchor_bin, "wb") as f:
            f.write(verified_anchor)

        anchor_hold, anchor_tail = 1.0, 0.4
        hw_anchor_audio = dev.play_and_record(
            note=60, velocity=100, hold_sec=anchor_hold, tail_sec=anchor_tail,
            sample_rate=sr, pre_roll_sec=pre_roll_sec,
        )
        hw_anchor_wav = os.path.join(hw_wav_dir, "ANCHOR_INIT_SAW.wav")
        sf.write(hw_anchor_wav, hw_anchor_audio, sr)

        sw_anchor_base = os.path.join(sw_wav_dir, "ANCHOR_INIT_SAW")
        sw_anchor_wav = render_software_bin(
            anchor_bin, sw_anchor_base, note=60, vel=100, hold=anchor_hold, tail=anchor_tail,
            sr=sr, calib_path=args.calib,
        )
        sw_anchor_audio, _ = sf.read(sw_anchor_wav)

        anchor = calibrate_anchor_from_pair(
            sw_anchor_audio, hw_anchor_audio, sr=sr, pre_roll_sec=pre_roll_sec, hold_sec=anchor_hold
        )
        print(
            f"  -> Mode: {'STEREO (L+R)' if anchor.stereo_active else f'SINGLE-CH ({anchor.active_single_channel})'} | "
            f"Interface Gain Offset L={anchor.gain_offset_L_db:+.2f} dB, R={anchor.gain_offset_R_db:+.2f} dB | "
            f"Noise Floor={anchor.noise_floor_L_db:.1f} dBFS (Cal={anchor.calibrated_floor_db:.1f} dBFS)"
        )

        if anchor.hw_anchor_rms_db < -60.0:
            print("[ERROR] Hardware anchor signal is silent (< -60 dBFS)! Check DeepMind volume / cables.")
            return 1

        # ------------------------------------------------------------------
        # STEP 1: Capture & Compare All Selected Factory Presets
        # ------------------------------------------------------------------
        take_idx = 0
        for p_idx, entry in enumerate(entries, start=1):
            pid = entry["id"]
            pname = entry["name"]
            raw_p = entry["raw_patch"]
            test_patch = bytearray(raw_p) if args.keep_fx else strip_fx_from_patch(raw_p, zero_drift=args.zero_drift)

            # Send to DeepMind 12 Edit Buffer & verify round-trip bytes
            reset_hw_controllers_symmetric(dev)
            dev.send_edit_buffer(test_patch)
            time.sleep(0.14)  # Let analog control voltages & voice state settle

            hw_echo = dev.fetch_edit_buffer()
            active_patch = hw_echo if (hw_echo is not None and len(hw_echo) == UNPACKED_PATCH_SIZE) else test_patch
            diff_bytes = [
                i for i in range(UNPACKED_PATCH_SIZE)
                if active_patch[i] != test_patch[i] and not (223 <= i <= 241)
            ]

            patch_bin_path = os.path.join(patches_dir, f"{pid}_242.bin")
            patch_syx_path = os.path.join(patches_dir, f"{pid}.syx")
            with open(patch_bin_path, "wb") as f:
                f.write(active_patch)
            with open(patch_syx_path, "wb") as f:
                f.write(build_edit_buffer_syx_bytes(active_patch, device_id=dev.device_id))

            feat = extract_patch_features(active_patch)
            patch_features_by_id[pid] = feat

            print(
                f"\n[{p_idx:02d}/{len(entries):02d}] {pid} \"{pname}\" "
                f"({feat['voice_mode_name']}, {'2P' if feat['vcf_2pole'] else '4P'}, "
                f"Cut={feat['vcf_cutoff']}, Res={feat['vcf_reso']}, Mod={feat['mod_slot_count']})"
                + (f" [HW clamped {len(diff_bytes)}B]" if diff_bytes else "")
            )

            for stim in stimuli:
                take_idx += 1
                stag = stim["tag"]
                note = stim["note"]
                vel = stim["vel"]
                hold = stim["hold"]
                base_tail = stim["tail"]

                # Adaptive release tail: if preset has long release (env1_rel or env2_rel),
                # extend tail so we don't truncate the physical decaying tail.
                if getattr(args, "adaptive_release", True):
                    rel_byte = max(feat["env1_rel"], feat["env2_rel"])
                    t_env = 0.03884 * (math.exp(5.77 * (rel_byte / 255.0)) - 1.0)
                    needed_tail = t_env * 1.5
                    tail = max(base_tail, min(3.5, needed_tail))
                else:
                    tail = base_tail

                # Silence any residual tail between notes (extra settle time for long-release pads)
                reset_hw_controllers_symmetric(dev)
                settle_s = 0.42 if feat["env1_rel"] >= 90 else 0.20
                time.sleep(settle_s)

                hw_audio = dev.play_and_record(
                    note=note, velocity=vel, hold_sec=hold, tail_sec=tail,
                    sample_rate=sr, pre_roll_sec=pre_roll_sec,
                )
                hw_wav = os.path.join(hw_wav_dir, f"{pid}_{stag}.wav")
                sf.write(hw_wav, hw_audio, sr)

                sw_base = os.path.join(sw_wav_dir, f"{pid}_{stag}")
                sw_wav = render_software_bin(
                    patch_bin_path, sw_base, note=note, vel=vel, hold=hold, tail=tail,
                    sr=sr, calib_path=args.calib,
                )
                sw_audio, _ = sf.read(sw_wav)

                res = analyze_preset_pair(
                    preset_id=pid, preset_name=pname,
                    sw_audio=sw_audio, hw_audio=hw_audio, sr=sr,
                    note=note, velocity=vel, hold_sec=hold, tail_sec=tail,
                    pre_roll_sec=pre_roll_sec, anchor=anchor,
                )
                results.append(res)

                tag_disp = ", ".join(res.tags[:3]) if res.tags else "OK"
                print(
                    f"  ({take_idx:02d}/{total_takes:02d}) n={note:<3d} ({hold:.2f}s) -> "
                    f"[{res.status.upper():<4s}] Score={res.parity_score:5.1f}% | "
                    f"Lvl={res.rel_rms_err_db:+5.1f}dB | CentSus={res.cent_sustain_oct_err:+5.2f}oct | "
                    f"1/3Oct={res.spec_third_oct_mae_db:4.1f}dB | EnvMAE={res.env_shape_mae_db:4.1f}dB | {tag_disp}"
                )

            # Incremental manifest save in case of interruption
            manifest = {
                "created_at": stamp,
                "sample_rate": sr,
                "pre_roll_sec": pre_roll_sec,
                "keep_fx": bool(args.keep_fx),
                "zero_drift": bool(args.zero_drift),
                "stimuli": stimuli,
                "anchor": anchor.to_dict(),
                "presets": [
                    {"id": e["id"], "name": e["name"], "bank": e["bank"], "program": e["program"], "desc": e["desc"]}
                    for e in entries[:p_idx]
                ],
                "results": [r.to_dict() for r in results],
            }
            with open(os.path.join(session_dir, "session_manifest.json"), "w", encoding="utf-8") as mf:
                json.dump(manifest, mf, indent=2)

        # Save final reports
        report_md = generate_markdown_report(anchor, results, patch_features_by_id)
        report_path = os.path.join(session_dir, "REPORT.md")
        with open(report_path, "w", encoding="utf-8") as rf:
            rf.write(report_md)

        csv_path = os.path.join(session_dir, "summary_metrics.csv")
        save_csv_summary(csv_path, results, patch_features_by_id)

        os.makedirs(LIVE_ROOT, exist_ok=True)
        with open(LATEST_PTR_FILE, "w", encoding="utf-8") as pf:
            pf.write(session_dir)

        mean_sc = float(np.mean([r.parity_score for r in results if r.status != "silent"])) if results else 0.0
        print("\n==========================================================================")
        print(f" COMPLETED! Mean Perceptual Parity Score: {mean_sc:.1f}%")
        print(f" Forensic Markdown Report: {report_path}")
        print(f" Point-to-Point CSV:       {csv_path}")
        print("==========================================================================")

    finally:
        if backup_patch is not None and dev.is_connected():
            reset_hw_controllers_symmetric(dev)
            dev.send_edit_buffer(backup_patch)
            print(f"[RESTORE] Restored initial Edit Buffer (\"{get_patch_name(backup_patch)}\") on DeepMind 12.")
        dev.close()

    return 0


def cmd_rerender_sw(args: argparse.Namespace) -> int:
    """Re-renders ONLY software WAVs via ABDEep_Render.exe against an existing hardware capture session!"""
    session_dir = args.session_dir
    if not session_dir:
        if os.path.isfile(LATEST_PTR_FILE):
            session_dir = open(LATEST_PTR_FILE, "r", encoding="utf-8").read().strip()
        else:
            print("[ERROR] No --session-dir provided and no latest session pointer found.")
            return 1

    manifest_path = os.path.join(session_dir, "session_manifest.json")
    if not os.path.isfile(manifest_path):
        print(f"[ERROR] session_manifest.json not found in {session_dir}")
        return 1

    manifest = json.load(open(manifest_path, "r", encoding="utf-8"))
    sr = int(manifest["sample_rate"])
    pre_roll_sec = float(manifest.get("pre_roll_sec", 0.12))
    stimuli = manifest["stimuli"]
    prev_results = manifest.get("results", [])
    prev_mean = float(np.mean([r["parity_score"] for r in prev_results if r.get("status") != "silent"])) if prev_results else 0.0

    patches_dir = os.path.join(session_dir, "patches")
    hw_wav_dir = os.path.join(session_dir, "wav_hw")
    sw_rerender_dir = os.path.join(session_dir, "wav_sw_rerender")
    os.makedirs(sw_rerender_dir, exist_ok=True)

    print("==========================================================================")
    print(f" Offline C++ Re-Render & Point-to-Point Re-Comparison")
    print(f" Hardware Session: {session_dir}")
    print(f" Baseline Score:   {prev_mean:.1f}%")
    print("==========================================================================")

    # Re-render Anchor
    anchor_bin = os.path.join(patches_dir, "ANCHOR_INIT_SAW.bin")
    hw_anchor_wav = os.path.join(hw_wav_dir, "ANCHOR_INIT_SAW.wav")
    sw_anchor_wav = render_software_bin(
        anchor_bin, os.path.join(sw_rerender_dir, "ANCHOR_INIT_SAW"),
        note=60, vel=100, hold=1.0, tail=0.4, sr=sr, calib_path=args.calib,
    )
    hw_anchor_audio, _ = sf.read(hw_anchor_wav)
    sw_anchor_audio, _ = sf.read(sw_anchor_wav)
    anchor = calibrate_anchor_from_pair(sw_anchor_audio, hw_anchor_audio, sr=sr, pre_roll_sec=pre_roll_sec, hold_sec=1.0)

    results: List[PointToPointResult] = []
    patch_features_by_id: Dict[str, Dict[str, Any]] = {}

    for p_info in manifest["presets"]:
        pid = p_info["id"]
        pname = p_info["name"]
        patch_bin = os.path.join(patches_dir, f"{pid}_242.bin")
        if not os.path.isfile(patch_bin):
            continue
        patch_bytes = open(patch_bin, "rb").read()
        patch_features_by_id[pid] = extract_patch_features(patch_bytes)

        for stim in stimuli:
            stag = stim["tag"]
            hw_wav = os.path.join(hw_wav_dir, f"{pid}_{stag}.wav")
            if not os.path.isfile(hw_wav):
                continue
            sw_wav = render_software_bin(
                patch_bin, os.path.join(sw_rerender_dir, f"{pid}_{stag}"),
                note=stim["note"], vel=stim["vel"], hold=stim["hold"], tail=stim["tail"],
                sr=sr, calib_path=args.calib,
            )
            hw_audio, _ = sf.read(hw_wav)
            sw_audio, _ = sf.read(sw_wav)
            res = analyze_preset_pair(
                preset_id=pid, preset_name=pname,
                sw_audio=sw_audio, hw_audio=hw_audio, sr=sr,
                note=stim["note"], velocity=stim["vel"],
                hold_sec=stim["hold"], tail_sec=stim["tail"],
                pre_roll_sec=pre_roll_sec, anchor=anchor,
            )
            results.append(res)

    new_mean = float(np.mean([r.parity_score for r in results if r.status != "silent"])) if results else 0.0
    delta_score = new_mean - prev_mean

    report_md = generate_markdown_report(
        anchor, results, patch_features_by_id,
        title=f"ABDEep Re-Render Report (New: {new_mean:.1f}% vs Baseline: {prev_mean:.1f}%, Delta: {delta_score:+.1f}%)"
    )
    out_md = os.path.join(session_dir, "REPORT_rerender.md")
    with open(out_md, "w", encoding="utf-8") as f:
        f.write(report_md)
    save_csv_summary(os.path.join(session_dir, "summary_metrics_rerender.csv"), results, patch_features_by_id)

    print(f" -> New Mean Score: {new_mean:.1f}% (Delta vs initial capture: {delta_score:+.2f}%)")
    print(f" -> Updated Report: {out_md}")
    return 0


def cmd_rescore(args: argparse.Namespace) -> int:
    """Re-scores an existing session's captured WAVs with the current analyzer (no HW, no re-render)."""
    session_dir = args.session_dir
    if not session_dir:
        if os.path.isfile(LATEST_PTR_FILE):
            session_dir = open(LATEST_PTR_FILE, "r", encoding="utf-8").read().strip()
        else:
            print("[ERROR] No --session-dir provided and no latest session pointer found.")
            return 1

    manifest_path = os.path.join(session_dir, "session_manifest.json")
    if not os.path.isfile(manifest_path):
        print(f"[ERROR] session_manifest.json not found in {session_dir}")
        return 1

    manifest = json.load(open(manifest_path, "r", encoding="utf-8"))
    sr = int(manifest["sample_rate"])
    pre_roll_sec = float(manifest.get("pre_roll_sec", 0.22))
    stimuli = manifest["stimuli"]
    prev_results = manifest.get("results", [])
    prev_mean = float(np.mean([r["parity_score"] for r in prev_results if r.get("status") != "silent"])) if prev_results else 0.0

    hw_dir = os.path.join(session_dir, "wav_hw")
    sw_dir = os.path.join(session_dir, "wav_sw")
    hw_anchor_wav = os.path.join(hw_dir, "ANCHOR_INIT_SAW.wav")
    sw_anchor_wav = os.path.join(sw_dir, "ANCHOR_INIT_SAW.wav")
    if not (os.path.isfile(hw_anchor_wav) and os.path.isfile(sw_anchor_wav)):
        print("[ERROR] Anchor WAVs missing (ANCHOR_INIT_SAW.wav in wav_hw/wav_sw).")
        return 1

    hw_anchor_audio, _ = sf.read(hw_anchor_wav)
    sw_anchor_audio, _ = sf.read(sw_anchor_wav)
    anchor = calibrate_anchor_from_pair(sw_anchor_audio, hw_anchor_audio, sr=sr, pre_roll_sec=pre_roll_sec, hold_sec=1.0)

    patches_dir = os.path.join(session_dir, "patches")
    results: List[PointToPointResult] = []
    patch_features_by_id: Dict[str, Dict[str, Any]] = {}
    for p_info in manifest["presets"]:
        pid, pname = p_info["id"], p_info["name"]
        patch_bin = os.path.join(patches_dir, f"{pid}_242.bin")
        if os.path.isfile(patch_bin):
            patch_features_by_id[pid] = extract_patch_features(open(patch_bin, "rb").read())
        for stim in stimuli:
            hw_wav = os.path.join(hw_dir, f"{pid}_{stim['tag']}.wav")
            sw_wav = os.path.join(sw_dir, f"{pid}_{stim['tag']}.wav")
            if not (os.path.isfile(hw_wav) and os.path.isfile(sw_wav)):
                continue
            hw_audio, _ = sf.read(hw_wav)
            sw_audio, _ = sf.read(sw_wav)
            results.append(analyze_preset_pair(
                preset_id=pid, preset_name=pname,
                sw_audio=sw_audio, hw_audio=hw_audio, sr=sr,
                note=stim["note"], velocity=stim["vel"],
                hold_sec=stim["hold"], tail_sec=stim["tail"],
                pre_roll_sec=pre_roll_sec, anchor=anchor,
            ))

    new_mean = float(np.mean([r.parity_score for r in results if r.status != "silent"])) if results else 0.0
    delta = new_mean - prev_mean
    report_md = generate_markdown_report(
        anchor, results, patch_features_by_id,
        title=f"ABDEep Re-Score Report (New: {new_mean:.1f}% vs Baseline: {prev_mean:.1f}%, Delta: {delta:+.1f}%)",
    )
    out_md = os.path.join(session_dir, "REPORT_rescore.md")
    with open(out_md, "w", encoding="utf-8") as f:
        f.write(report_md)
    save_csv_summary(os.path.join(session_dir, "summary_metrics_rescore.csv"), results, patch_features_by_id)

    unvalidated = [r for r in results if r.pitch_confident and not r.pitch_octave_validated]
    folded = [r for r in results if r.pitch_octave_shift != 0]
    print(f"[MEDIA] Baseline {prev_mean:.2f}%  ->  Re-score {new_mean:.2f}%  (Delta {delta:+.2f}%)")
    print(f"[PITCH] plegadas validadas: {len(folded)} | octava no validada: {len(unvalidated)} | "
          f"confiadas: {sum(1 for r in results if r.pitch_confident)}")
    print(f"[REPORT] {out_md}")
    for r in results:
        if r.pitch_confident:
            print(f"  {r.preset_id} n{r.note:<3d} HW={r.hw_f0_hz:8.2f} SW={r.sw_f0_hz:8.2f} "
                  f"raw={r.pitch_raw_err_cents:+8.1f}c shift={r.pitch_octave_shift:+d} "
                  f"valid={str(r.pitch_octave_validated):5s} err={r.pitch_err_cents:+8.1f}c "
                  f"score={r.parity_score:5.1f}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Factory Presets Point-to-Point A/B Suite")
    parser.add_argument("--probe", action="store_true", help="Verify MIDI, AudioBox & RenderCLI readiness")
    parser.add_argument("--list-presets", action="store_true", help="List selected factory presets without recording")
    parser.add_argument("--run", action="store_true", help="Run live hardware recording + software A/B comparison")
    parser.add_argument("--rerender-sw", action="store_true", help="Re-render software C++ only against existing HW session")
    parser.add_argument("--rescore", action="store_true", help="Re-score already captured WAVs with the current analyzer (no HW, no re-render)")

    parser.add_argument("--bank", type=str, default=None, help="Optional specific Factory Bank letter (A..H)")
    parser.add_argument("--programs", type=str, default=None, help="Program range/list e.g. '0-29' or '0,3,4,7'")
    parser.add_argument("--include-arp", action="store_true", help="Include arpeggiator-enabled presets when using --bank")
    parser.add_argument("--limit", type=int, default=0, help="Limit number of presets (e.g. --limit 5 for quick check)")

    parser.add_argument("--quick", action="store_true", help="Use 2 stimuli per preset (C2 short + C4 sustain)")
    parser.add_argument("--single", action="store_true", help="Use 1 stimulus per preset (C4 sustain)")
    parser.add_argument("--notes", type=str, default=None, help="Custom stimuli 'note:hold:tail[:vel],...'")

    parser.add_argument("--keep-fx", action="store_true", help="Do NOT strip FX (compare wet factory patches)")
    parser.add_argument("--no-adaptive-release", dest="adaptive_release", action="store_false", default=True, help="Disable dynamic release tail monitoring based on patch ENV release")
    parser.add_argument("--zero-drift", action="store_true", help="Zero out voice_drift and param_drift bytes")
    parser.add_argument("--sr", type=int, default=44100, help="Sample rate (default: 44100)")
    parser.add_argument("--calib", type=str, default=None, help="Optional custom calibration.json path")
    parser.add_argument("--session-dir", type=str, default=None, help="Target session directory")

    args = parser.parse_args()

    if args.probe:
        return cmd_probe()
    if args.list_presets:
        return cmd_list_presets(args)
    if args.rerender_sw:
        return cmd_rerender_sw(args)
    if args.rescore:
        return cmd_rescore(args)
    if args.run:
        return cmd_run_live(args)

    parser.print_help()
    return 0


if __name__ == "__main__":
    sys.exit(main())
