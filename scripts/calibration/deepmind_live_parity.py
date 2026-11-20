#!/usr/bin/env python3
"""DeepMind 12 Live Hardware Parity & Calibration Master Tool.

Orchestrates live MIDI SysEx communication with the Behringer DeepMind 12,
audio capture via Presonus AudioBox USB, offline software rendering via
ABDEep_Render, and comprehensive acoustical parity analysis.

Usage:
  python scripts/calibration/deepmind_live_parity.py probe
  python scripts/calibration/deepmind_live_parity.py dump [--out-dir DIR]
  python scripts/calibration/deepmind_live_parity.py live-compare [--note N] [--hold S]
  python scripts/calibration/deepmind_live_parity.py sweep --offset 39 --values 0,32,64,96,128,160,192,224,255
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import subprocess
import sys
import time
from typing import Optional, List

import numpy as np
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deepmind_device import DeepMindDevice, UNPACKED_PATCH_SIZE
from compare import compare_audio, ParityReport, to_db
from init_patch import create_init_patch, create_stripped_patch

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SCRATCH_DIR = os.path.join(REPO_ROOT, "scratch", "live")
RENDER_EXE = os.path.join(
    REPO_ROOT,
    "build",
    "ABDEep_Render_artefacts",
    "Release",
    "ABDEep_Render.exe"
)


def ensure_scratch_dir():
    os.makedirs(SCRATCH_DIR, exist_ok=True)


def get_patch_name(patch_bytes: bytes | bytearray) -> str:
    if len(patch_bytes) >= 239:
        raw = bytes(patch_bytes[223:239])
        if b"\x00" in raw:
            raw = raw.split(b"\x00", 1)[0]
        return raw.decode("ascii", errors="replace").strip()
    return "Unknown"


def cmd_probe(args: argparse.Namespace):
    print("==================================================")
    print(" Behringer DeepMind 12 & Audio Interface Probe    ")
    print("==================================================")
    dev = DeepMindDevice()

    print(f"MIDI In:  {dev.midi_in.name if dev.midi_in else '[NOT DETECTED]'}")
    print(f"MIDI Out: {dev.midi_out.name if dev.midi_out else '[NOT DETECTED]'}")

    if not dev.is_connected():
        print("\n[FAIL] DeepMind 12 MIDI ports could not be opened.")
        return 1

    print("\nSending Edit Buffer Dump Request (0x03)...")
    patch = dev.fetch_edit_buffer(timeout=1.5)
    if patch is not None:
        name = get_patch_name(patch)
        print(f"[OK] Handshake successful! Response received.")
        print(f"     Current Edit Buffer Patch: \"{name}\" ({len(patch)} bytes)")
        print(f"     VCF Cutoff:   {patch[39]}")
        print(f"     VCF Reso:     {patch[40]}")
        print(f"     VCA Attack:   {patch[49]}")
        print(f"     VCA Sustain:  {patch[51]}")
        print(f"     VCA Release:  {patch[52]}")
        print(f"     Unison Mode:  {patch[33]}")
        print(f"     Unison Det:   {patch[34]}")
        print(f"     Voice Drift:  {patch[35]}")
    else:
        print("[FAIL] Synthesizer did not respond to SysEx dump request.")
        return 1

    dev._find_audio_device(dev.audio_device_match)
    print(f"\nAudio In: {dev.audio_device_name if dev.audio_device_name else '[NOT DETECTED]'} (index={dev.audio_device_index})")

    dev.close()
    return 0


def cmd_dump(args: argparse.Namespace):
    ensure_scratch_dir()
    out_dir = args.out_dir or SCRATCH_DIR
    os.makedirs(out_dir, exist_ok=True)

    dev = DeepMindDevice()
    if not dev.is_connected():
        print("[ERROR] DeepMind 12 MIDI ports not available.")
        return 1

    print("Fetching Edit Buffer from DeepMind 12...")
    patch = dev.fetch_edit_buffer()
    if patch is None:
        print("[ERROR] Timeout waiting for Edit Buffer dump.")
        return 1

    name = get_patch_name(patch)
    clean_name = "".join(c if c.isalnum() or c in " _-" else "_" for c in name)
    bin_path = os.path.join(out_dir, f"{clean_name}_242.bin")
    hex_path = os.path.join(out_dir, f"{clean_name}_242.hex")

    with open(bin_path, "wb") as f:
        f.write(patch)

    with open(hex_path, "w") as f:
        f.write(patch.hex())

    print(f"[OK] Dumped patch \"{name}\":")
    print(f"     Binary: {bin_path}")
    print(f"     Hex:    {hex_path}")

    dev.close()
    return 0


def render_software(
    patch_bin_path: str,
    note: int,
    vel: int,
    hold: float,
    tail: float,
    sr: int,
    out_base: str,
    patch_overrides: Optional[dict[int, int]] = None,
    calib_path: Optional[str] = None,
    extra_args: Optional[List[str]] = None,
) -> str:
    """Invokes ABDEep_Render.exe to synthesize the identical patch offline."""
    if not os.path.isfile(RENDER_EXE):
        raise FileNotFoundError(f"ABDEep_Render executable not found at: {RENDER_EXE}")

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

    if patch_overrides:
        for off, val in patch_overrides.items():
            cmd.extend(["--patch", f"{off}={val}"])

    if extra_args:
        cmd.extend(extra_args)

    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ABDEep_Render failed (exit code {res.returncode}):\n{res.stdout}\n{res.stderr}")

    return out_base + ".wav"


def cmd_live_compare(args: argparse.Namespace):
    ensure_scratch_dir()

    dev = DeepMindDevice()
    dev._find_audio_device(dev.audio_device_match)
    if not dev.is_connected():
        print("[ERROR] DeepMind 12 MIDI ports not available.")
        return 1

    if dev.audio_device_index is None:
        print("[ERROR] Audio interface (AudioBox USB) not detected.")
        return 1

    print("--------------------------------------------------")
    print(" Step 1: Querying patch from hardware...          ")
    print("--------------------------------------------------")
    patch = dev.fetch_edit_buffer()
    if patch is None:
        print("[ERROR] Synthesizer did not respond to SysEx dump.")
        return 1

    name = get_patch_name(patch)
    print(f"Target Patch: \"{name}\"")

    patch_bin = os.path.join(SCRATCH_DIR, "current_patch.bin")
    with open(patch_bin, "wb") as f:
        f.write(patch)

    note = args.note
    vel = args.velocity
    hold = args.hold
    tail = args.tail
    sr = args.sr

    print(f"\nStep 2: Capturing physical audio from DeepMind 12...")
    print(f"        Note: {note} (vel {vel}), Hold: {hold}s, Tail: {tail}s @ {sr} Hz")
    hw_audio = dev.play_and_record(
        note=note,
        velocity=vel,
        hold_sec=hold,
        tail_sec=tail,
        sample_rate=sr,
    )

    hw_wav = os.path.join(SCRATCH_DIR, "hardware_capture.wav")
    sf.write(hw_wav, hw_audio, sr)
    print(f"        Hardware capture saved to: {hw_wav}")

    print(f"\nStep 3: Rendering software reference with ABDEep_Render...")
    sw_base = os.path.join(SCRATCH_DIR, "software_render")
    render_software(
        patch_bin_path=patch_bin,
        note=note,
        vel=vel,
        hold=hold,
        tail=tail,
        sr=sr,
        out_base=sw_base,
    )
    sw_wav = sw_base + ".wav"
    sw_audio, _ = sf.read(sw_wav)
    print(f"        Software render saved to: {sw_wav}")

    print("\n--------------------------------------------------")
    print(" Step 4: Running Acoustical Parity Analysis       ")
    print("--------------------------------------------------")
    channel = getattr(args, "channel", 0)
    report = compare_audio(sw_audio, hw_audio, sr=sr, channel=channel)

    # Print Report
    status_tag = f"[{report.status.upper()}]"
    print(f"VERDICT: {status_tag} — Reason: {report.reason_code} (Composite Parity: {report.composite_score:.1f}%)")
    print("--------------------------------------------------")
    print("TEMPORAL & GAIN ALIGNMENT:")
    print(f"  Sample Offset:     {report.alignment.sample_offset} samples ({report.alignment.time_offset_ms:+.2f} ms)")
    print(f"  Correlation Peak:  {report.alignment.correlation_peak:.4f}")
    print(f"  Hardware Peak:     {report.time.cap_peak_db:.2f} dBFS | Software Peak: {report.time.ref_peak_db:.2f} dBFS (Delta: {report.time.peak_delta_db:+.2f} dB)")
    print(f"  Hardware RMS:      {report.time.cap_rms_db:.2f} dBFS | Software RMS:  {report.time.ref_rms_db:.2f} dBFS (Delta: {report.time.rms_delta_db:+.2f} dB)")
    print(f"  Residual RMS:      {report.time.residual_rms_db:.2f} dBFS (RMSE: {report.time.rmse:.5f})")
    print("SPECTRAL FIDELITY:")
    print(f"  Spectral Centroid: HW={report.spectral.cap_centroid_hz:.1f} Hz vs SW={report.spectral.ref_centroid_hz:.1f} Hz (Err: {report.spectral.centroid_oct_err:+.3f} oct)")
    print(f"  Spectral Cosine:   {report.spectral.spectral_cosine_sim:.2f}%")
    print(f"  Low Band (<250Hz): {report.spectral.low_band_delta_db:+.2f} dB")
    print(f"  Mid Band (250-4k): {report.spectral.mid_band_delta_db:+.2f} dB")
    print(f"  High Band (>4kHz): {report.spectral.high_band_delta_db:+.2f} dB")

    if report.notes:
        print("\nDiagnostic Notes:")
        for n in report.notes:
            print(f"  * {n}")

    # Save JSON summary
    summary_path = os.path.join(SCRATCH_DIR, "parity_report.json")
    with open(summary_path, "w") as f:
        json.dump(report.to_dict(), f, indent=2)
    print(f"\nFull report JSON: {summary_path}")

    dev.close()
    return 0 if report.status in ("pass", "warn") else 1


def cmd_sweep(args: argparse.Namespace):
    ensure_scratch_dir()
    offset = args.offset
    values = [int(v.strip()) for v in args.values.split(",") if v.strip()]
    use_init = getattr(args, "init_patch", False)
    use_strip = getattr(args, "strip", True)
    restore_on_exit = getattr(args, "restore", True)
    channel = getattr(args, "channel", 0)

    dev = DeepMindDevice()
    dev._find_audio_device(dev.audio_device_match)
    if not dev.is_connected() or dev.audio_device_index is None:
        print("[ERROR] DeepMind 12 or Audio interface not ready.")
        return 1

    print(f"Starting Parameter Sweep on Byte Offset {offset} across {len(values)} steps: {values}")
    if use_init:
        print("[MODE] Using pure synthetic INIT Sawtooth patch")
    elif use_strip:
        print("[MODE: PRUEBA A] Stripped FX, filter modulations, key tracking and OSC2 from current preset")
    else:
        print("[MODE] Raw current preset (all FX and modulations active)")

    original_patch = dev.fetch_edit_buffer()
    if original_patch is None:
        print("[ERROR] Could not fetch base patch.")
        return 1

    # Save backup of current hardware patch
    backup_bin = os.path.join(SCRATCH_DIR, "original_backup_patch.bin")
    with open(backup_bin, "wb") as f:
        f.write(original_patch)

    if use_init:
        patch = create_init_patch(cutoff=values[0])
    elif use_strip:
        patch = create_stripped_patch(original_patch, cutoff=values[0])
    else:
        patch = bytearray(original_patch)

    patch_bin = os.path.join(SCRATCH_DIR, "base_sweep_patch.bin")
    with open(patch_bin, "wb") as f:
        f.write(patch)

    results = []
    sr = args.sr
    note = args.note
    hold = args.hold
    tail = args.tail

    try:
        for val in values:
            print(f"\n--- Sweep Step: Offset {offset} = {val} ---")
            # 1. Update hardware parameter
            patch[offset] = val
            dev.send_edit_buffer(patch)
            time.sleep(0.12)  # Hardware settling time

            # 2. Capture hardware audio
            hw_audio = dev.play_and_record(note=note, velocity=args.velocity, hold_sec=hold, tail_sec=tail, sample_rate=sr)
            hw_wav = os.path.join(SCRATCH_DIR, f"hw_sweep_{offset}_{val}.wav")
            sf.write(hw_wav, hw_audio, sr)

            # 3. Render software audio
            sw_base = os.path.join(SCRATCH_DIR, f"sw_sweep_{offset}_{val}")
            render_software(
                patch_bin_path=patch_bin,
                note=note,
                vel=args.velocity,
                hold=hold,
                tail=tail,
                sr=sr,
                out_base=sw_base,
                patch_overrides={offset: val},
            )
            sw_audio, _ = sf.read(sw_base + ".wav")

            # 4. Compare (channel 0 = Channel L to isolate pristine analog capture)
            rep = compare_audio(sw_audio, hw_audio, sr=sr, channel=channel)
            print(f"Result: [{rep.status.upper()}] Cosine: {rep.spectral.spectral_cosine_sim:.1f}%, "
                  f"Centroid Err: {rep.spectral.centroid_oct_err:+.2f} oct, "
                  f"HW Centroid: {rep.spectral.cap_centroid_hz:.1f} Hz, SW Centroid: {rep.spectral.ref_centroid_hz:.1f} Hz, "
                  f"RMS Delta: {rep.time.rms_delta_db:+.2f} dB")

            results.append({
                "offset": offset,
                "val": val,
                "status": rep.status,
                "composite": rep.composite_score,
                "cosine_pct": rep.spectral.spectral_cosine_sim,
                "hw_cent_hz": rep.spectral.cap_centroid_hz,
                "sw_cent_hz": rep.spectral.ref_centroid_hz,
                "cent_oct_err": rep.spectral.centroid_oct_err,
                "rms_delta_db": rep.time.rms_delta_db,
                "peak_delta_db": rep.time.peak_delta_db,
            })

        # Export CSV
        csv_path = os.path.join(SCRATCH_DIR, f"sweep_offset_{offset}.csv")
        with open(csv_path, "w", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(results[0].keys()))
            writer.writeheader()
            writer.writerows(results)

        print(f"\n[OK] Sweep complete! CSV exported to: {csv_path}")

    finally:
        if restore_on_exit and original_patch is not None:
            print("\nRestoring original patch to hardware Edit Buffer...")
            dev.send_edit_buffer(original_patch)
            time.sleep(0.1)
            print("[OK] Original patch restored to hardware.")

        dev.close()

    return 0


def main():
    parser = argparse.ArgumentParser(description="DeepMind 12 Live Hardware Parity & Calibration Tool")
    subparsers = parser.add_subparsers(dest="command", required=True)

    # probe
    p_probe = subparsers.add_parser("probe", help="Probe MIDI and audio hardware connection")

    # dump
    p_dump = subparsers.add_parser("dump", help="Dump current patch from hardware to file")
    p_dump.add_argument("--out-dir", type=str, default=None)

    # live-compare
    p_comp = subparsers.add_parser("live-compare", help="Compare current hardware patch against ABDEep software")
    p_comp.add_argument("--note", type=int, default=60, help="MIDI note (default: 60)")
    p_comp.add_argument("--velocity", type=int, default=100, help="MIDI velocity (default: 100)")
    p_comp.add_argument("--hold", type=float, default=1.5, help="Hold time in seconds (default: 1.5)")
    p_comp.add_argument("--tail", type=float, default=1.0, help="Tail time in seconds (default: 1.0)")
    p_comp.add_argument("--sr", type=int, default=44100, help="Sample rate (default: 44100)")
    p_comp.add_argument("--channel", type=int, default=0, help="Audio input channel (0 = Channel L, 1 = Channel R, None = mix; default: 0)")

    # sweep
    p_sw = subparsers.add_parser("sweep", help="Sweep a parameter on hardware and software")
    p_sw.add_argument("--offset", type=int, required=True, help="Byte offset (0-241)")
    p_sw.add_argument("--values", type=str, required=True, help="Comma-separated values, e.g. 0,32,64,128,255")
    p_sw.add_argument("--init-patch", action="store_true", help="Inject clean INIT Sawtooth patch (no FX, no modulations) before sweep")
    p_sw.add_argument("--no-strip", dest="strip", action="store_false", help="Do NOT strip FX and modulations (sweep raw preset)")
    p_sw.add_argument("--channel", type=int, default=0, help="Audio input channel (0 = Channel L, 1 = Channel R, None = mix; default: 0)")
    p_sw.add_argument("--no-restore", dest="restore", action="store_false", help="Do NOT restore original patch upon completion")
    p_sw.add_argument("--note", type=int, default=60)
    p_sw.add_argument("--velocity", type=int, default=100)
    p_sw.add_argument("--hold", type=float, default=1.2)
    p_sw.add_argument("--tail", type=float, default=0.8)
    p_sw.add_argument("--sr", type=int, default=44100)

    args = parser.parse_args()

    if args.command == "probe":
        return cmd_probe(args)
    elif args.command == "dump":
        return cmd_dump(args)
    elif args.command == "live-compare":
        return cmd_live_compare(args)
    elif args.command == "sweep":
        return cmd_sweep(args)


if __name__ == "__main__":
    sys.exit(main() or 0)
