#!/usr/bin/env python3
"""LFO 1 rate table: byte -> Hz measured on hardware and on the engine.

The Step 4 suite compared rates only at bytes 40/90/150 and its 4 s vibrato
window could not resolve the slow end of the range (byte 40 ran below 0.5 Hz,
so the take held barely one cycle). This sweep covers the whole byte range with
windows long enough for at least three cycles whenever the rate allows it, and
re-measures with a longer window automatically when a take comes out short.

Carrier: a single saw with triangle vibrato (byte 21 pitch mod = 50). Pitch is
the carrier that stays measurable at every rate, and unlike the filter it is not
distorted by resonance or by the cutoff law.

Usage:
    python scripts/calibration/lfo_rate_table_ab.py [--bytes 0,20,...] [--note 60]
"""

from __future__ import annotations

import argparse
import os
import sys
import time

import numpy as np
import soundfile as sf

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from scripts.calibration.deepmind_device import DeepMindDevice, UNPACKED_PATCH_SIZE
from scripts.calibration.factory_presets_ab_suite import (
    render_software_bin,
    reset_hw_controllers_symmetric,
)
from scripts.calibration.lfo_metrics import analyze_take
from scripts.calibration.step4_lfo_drift_ab import make_clean_lfo_patch

OUTPUT_BASE_DIR = os.path.join(REPO_ROOT, "scratch", "live")

# Bytes spread across the whole fader travel. The three reference points already
# measured in Step 4 (40, 90, 150) stay in so the new table can be cross-checked
# against the old session.
DEFAULT_RATE_BYTES = [0, 20, 40, 60, 70, 90, 110, 128, 150, 180, 210, 240, 255]

# A slow LFO needs a long window: at 0.3 Hz, 8 s is only 2.4 cycles and the
# autocorrelation needs three to be unambiguous.
HOLD_DEFAULT_SEC = 8.0
HOLD_SLOW_SEC = 14.0
SLOW_BYTES = 60          # bytes at or below this run at the bottom of the range
# Deep vibrato on purpose: after the depth calibration of 2026-11-10 the engine
# tracks the hardware at ~0.15 oct, which is too shallow for the f0 tracker to
# lock a period at the slow end. Rate does not depend on depth, so the rate table
# uses a large excursion to keep the series above the tracker's noise.
PITCH_MOD_DEPTH = 200
# At the top of the range that same excursion is what breaks the tracker: the
# pitch jumps octave to octave and the series reads an artefact near f0/4 (42 Hz
# from a 261 Hz note) instead of the LFO. A shallow vibrato of ~0.1 oct is
# plenty for a rate and keeps the tracker locked, so the depth steps down there.
PITCH_MOD_DEPTH_FAST = 60
FAST_DEPTH_FROM_BYTE = 220


def _hold_for(byte_value: int) -> float:
    return HOLD_SLOW_SEC if byte_value <= SLOW_BYTES else HOLD_DEFAULT_SEC


def _measure(
    audio: np.ndarray, sr: int, hold_sec: float, kind: str = "pitch"
) -> tuple[float, float, int]:
    m = analyze_take(audio, sr, kind=kind, pre_roll_sec=0.1, hold_sec=hold_sec)
    return float(m.rate_hz), float(m.depth_oct), int(m.cycles_used)


def _build_patch(byte_value: int, carrier: str, vcf_depth: int, cutoff: int):
    """Patch for one rate byte.

    The vibrato carrier needs a deep excursion so the f0 tracker can lock at the
    slow end, but at the top of the range that same depth breaks it: the tracked
    pitch jumps between frames and the series reads an artefact near f0/4
    instead of the LFO. Above the last usable vibrato byte the rate is measured
    on the filter instead, where it is the band energy that is modulated and no
    phase tracking is involved.
    """
    if carrier == "vcf":
        return make_clean_lfo_patch(
            lfo1_rate=byte_value,
            lfo1_shape=1,
            pitch_mod=0,
            vcf_lfo_mod=vcf_depth,
            cutoff=cutoff,
            name=f"Rate{byte_value}",
        )
    depth = (
        PITCH_MOD_DEPTH if byte_value < FAST_DEPTH_FROM_BYTE else PITCH_MOD_DEPTH_FAST
    )
    return make_clean_lfo_patch(
        lfo1_rate=byte_value,
        lfo1_shape=1,          # triangle: one clean period per cycle
        pitch_mod=depth,
        name=f"Rate{byte_value}",
    )


def run(
    rate_bytes: list[int],
    note: int,
    carrier: str = "pitch",
    vcf_depth: int = 80,
    cutoff: int = 120,
) -> int:
    ts = time.strftime("%Y%m%d_%H%M%S")
    session_dir = os.path.join(OUTPUT_BASE_DIR, f"lfo_rate_table_{ts}")
    patches_dir = os.path.join(session_dir, "patches")
    hw_dir = os.path.join(session_dir, "wav_hw")
    sw_dir = os.path.join(session_dir, "wav_sw")
    for d in (patches_dir, hw_dir, sw_dir):
        os.makedirs(d, exist_ok=True)

    print("=" * 78)
    print(" LFO 1 RATE TABLE — HARDWARE vs ENGINE")
    print(f" Bytes: {rate_bytes} | Note: {note} | Carrier: {carrier} | Output: {session_dir}")
    print("=" * 78)

    dev = DeepMindDevice()
    if dev.midi_out is None:
        print("[ERROR] DeepMind 12 MIDI interface not found.")
        return 1
    dev._find_audio_device(dev.audio_device_match)
    if dev.audio_device_index is None:
        print("[ERROR] AudioBox USB audio device not found.")
        return 1

    orig_patch = dev.fetch_edit_buffer()
    if orig_patch is None or len(orig_patch) != UNPACKED_PATCH_SIZE:
        orig_patch = None
        print("[WARN] No se pudo respaldar el edit buffer.")
    else:
        print("[BACKUP] Edit buffer respaldado.")

    sr = 44100
    rows = []

    try:
        for idx, byte_value in enumerate(rate_bytes, start=1):
            hold_sec = _hold_for(byte_value)
            patch = _build_patch(byte_value, carrier, vcf_depth, cutoff)
            patch_bin = os.path.join(patches_dir, f"RATE_{byte_value:03d}.bin")
            with open(patch_bin, "wb") as f:
                f.write(patch)

            dev.send_edit_buffer(patch)
            time.sleep(0.12)
            reset_hw_controllers_symmetric(dev)
            time.sleep(0.08)

            hw_audio = dev.play_and_record(
                note=note, velocity=100, hold_sec=hold_sec, tail_sec=0.3,
                sample_rate=sr, pre_roll_sec=0.1,
            )
            sf.write(os.path.join(hw_dir, f"RATE_{byte_value:03d}_n{note}.wav"), hw_audio, sr)

            sw_base = os.path.join(sw_dir, f"RATE_{byte_value:03d}_n{note}")
            sw_wav = render_software_bin(
                patch_bin, sw_base, note=note, vel=100,
                hold=hold_sec, tail=0.3, sr=sr,
            )
            sw_audio, _ = sf.read(sw_wav)

            hw_rate, hw_depth, hw_cycles = _measure(hw_audio, sr, hold_sec, carrier)
            sw_rate, sw_depth, sw_cycles = _measure(sw_audio, sr, hold_sec, carrier)

            # A window that resolved too few cycles is re-measured once with a
            # longer hold instead of being reported as NO DATA.
            retried = False
            if hw_cycles < 2 or sw_cycles < 2:
                retried = True
                hold_long = HOLD_SLOW_SEC if hold_sec < HOLD_SLOW_SEC else 24.0
                print(f"  [RETRY] byte {byte_value}: ciclos HW/SW {hw_cycles}/{sw_cycles}, "
                      f"repito con {hold_long:g} s")
                hw_audio = dev.play_and_record(
                    note=note, velocity=100, hold_sec=hold_long, tail_sec=0.3,
                    sample_rate=sr, pre_roll_sec=0.1,
                )
                sf.write(os.path.join(hw_dir, f"RATE_{byte_value:03d}_n{note}_long.wav"), hw_audio, sr)
                sw_base = os.path.join(sw_dir, f"RATE_{byte_value:03d}_n{note}_long")
                sw_wav = render_software_bin(
                    patch_bin, sw_base, note=note, vel=100,
                    hold=hold_long, tail=0.3, sr=sr,
                )
                sw_audio, _ = sf.read(sw_wav)
                hold_sec = hold_long
                hw_rate, hw_depth, hw_cycles = _measure(hw_audio, sr, hold_sec, carrier)
                sw_rate, sw_depth, sw_cycles = _measure(sw_audio, sr, hold_sec, carrier)

            ratio_oct = float(np.log2(hw_rate / sw_rate)) if hw_rate > 0 and sw_rate > 0 else 0.0
            rows.append({
                "byte": byte_value,
                "hold": hold_sec,
                "retried": retried,
                "hw_rate": hw_rate, "sw_rate": sw_rate,
                "hw_depth": hw_depth, "sw_depth": sw_depth,
                "hw_cycles": hw_cycles, "sw_cycles": sw_cycles,
                "ratio_oct": ratio_oct,
            })

            print(f"[{idx:02d}/{len(rate_bytes)}] byte {byte_value:3d} hold {hold_sec:5.1f}s | "
                  f"HW {hw_rate:6.3f} Hz ({hw_cycles:2d} ciclos, {hw_depth:.3f} oct) | "
                  f"SW {sw_rate:6.3f} Hz ({sw_cycles:2d} ciclos, {sw_depth:.3f} oct) | "
                  f"{ratio_oct:+.3f} oct")

    finally:
        if orig_patch is not None:
            dev.send_edit_buffer(orig_patch)
            print("[RESTORE] Edit buffer restaurado.")

    _write_outputs(session_dir, rows, carrier)
    return 0


def _write_outputs(session_dir: str, rows: list[dict], carrier: str = "pitch") -> None:
    csv_path = os.path.join(session_dir, "lfo_rate_table.csv")
    with open(csv_path, "w", encoding="utf-8") as f:
        f.write("byte,hold_sec,retried,hw_rate_hz,sw_rate_hz,ratio_oct,"
                "hw_depth_oct,sw_depth_oct,hw_cycles,sw_cycles\n")
        for r in rows:
            f.write(f"{r['byte']},{r['hold']:g},{int(r['retried'])},"
                    f"{r['hw_rate']:.4f},{r['sw_rate']:.4f},{r['ratio_oct']:+.4f},"
                    f"{r['hw_depth']:.4f},{r['sw_depth']:.4f},"
                    f"{r['hw_cycles']},{r['sw_cycles']}\n")

    md = ["# LFO 1 — tabla byte → Hz (hardware vs motor)", ""]
    if carrier == "vcf":
        md.append("Portador: wah de filtro (vcf_lfo_depth, triángulo, key sync), "
                  "serie = energía 700-5000 Hz.")
    else:
        md.append("Portador: vibrato de sierra (pitch mod, triángulo, key sync), "
                  "serie = f0 seguida.")
    md.append("")
    md.append("| byte | hold (s) | HW Hz | SW Hz | HW/SW (oct) | prof. HW (oct) | prof. SW (oct) | ciclos HW/SW |")
    md.append("|---:|---:|---:|---:|---:|---:|---:|---:|")
    for r in rows:
        md.append(
            f"| {r['byte']} | {r['hold']:g} | {r['hw_rate']:.3f} | {r['sw_rate']:.3f} | "
            f"{r['ratio_oct']:+.3f} | {r['hw_depth']:.3f} | {r['sw_depth']:.3f} | "
            f"{r['hw_cycles']}/{r['sw_cycles']} |"
        )

    valid = [r for r in rows if r["hw_rate"] > 0 and r["sw_rate"] > 0]
    if valid:
        errs = [abs(r["ratio_oct"]) for r in valid]
        md += ["", f"Error absoluto medio de tasa: **{sum(errs) / len(errs):.3f} oct** "
                   f"(máx {max(errs):.3f} oct) sobre {len(valid)} puntos."]
        ratios = [r["sw_depth"] / r["hw_depth"] for r in valid if r["hw_depth"] > 0]
        if ratios:
            md.append(f"Profundidad SW/HW media del vibrato: **×{sum(ratios) / len(ratios):.2f}**.")

    md_path = os.path.join(session_dir, "LFO_RATE_TABLE.md")
    with open(md_path, "w", encoding="utf-8") as f:
        f.write("\n".join(md) + "\n")
    print(f"\n-> {md_path}\n-> {csv_path}")


def main() -> int:
    global PITCH_MOD_DEPTH
    ap = argparse.ArgumentParser(description="LFO 1 rate table A/B")
    ap.add_argument("--bytes", default=",".join(str(b) for b in DEFAULT_RATE_BYTES))
    ap.add_argument("--note", type=int, default=60)
    ap.add_argument("--pitch-mod", type=int, default=PITCH_MOD_DEPTH)
    ap.add_argument("--carrier", choices=("pitch", "vcf"), default="pitch",
                    help="Portadora de la medida (vcf para el techo del recorrido)")
    ap.add_argument("--vcf-depth", type=int, default=80)
    ap.add_argument("--cutoff", type=int, default=120)
    args = ap.parse_args()
    rate_bytes = [int(x) for x in args.bytes.split(",") if x.strip()]
    PITCH_MOD_DEPTH = args.pitch_mod
    return run(rate_bytes, args.note, args.carrier, args.vcf_depth, args.cutoff)


if __name__ == "__main__":
    sys.exit(main())
