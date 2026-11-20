#!/usr/bin/env python3
"""Barrido de profundidad de matriz (§6.7): Env3→VCF y ModWheel→VCF.

Objetivo: decidir si el fader de LFO y la profundidad de matriz comparten escala.
El informe forense dejó dos observaciones del hardware que no cuadran:

  * LFO→VCF con el fader en 80/255: 3.0 "oct" de tilt ≈ 10 dB de banda
    (ver kVcfLfoOctPerDepth en SynthVoice_Filter.cpp).
  * ModWheel→VCF con profundidad +1.0: 96 Hz → ~800 Hz ≈ +3.19 oct.

Este barrido mide las dos rutas con la MISMA métrica y el MISMO patch, a dos
posiciones de fader, y con la matriz a cinco profundidades bipolares
(0 = −1.0, 64 = −0.5, 128 = neutro, 192 = +0.5, 255 = +1.0).

Métrica por toma: frecuencia del pico dominante en ventanas de 50 ms, con
interpolación parabólica. La excursión en octavas es log2(f_ataque / f_final).

Uso: python scripts/calibration/matrix_depth_sweep_ab.py [--quick]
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
    create_init_patch,
    strip_fx_from_patch,
    render_software_bin,
    reset_hw_controllers_symmetric,
)

OUTPUT_BASE_DIR = os.path.join(REPO_ROOT, "scratch", "live")

SRC_ENV3 = 10
SRC_MODWHEEL = 2
DEST_VCF_FREQ = 17

CUTOFF_BLOCKS = (1, 60)          # dos posiciones del fader, como pide §6.7
DEPTHS = (0, 64, 128, 192, 255)  # bipolar: 128 = 0.0
HOLD_SEC = 2.0
TAIL_SEC = 0.5

WIN = 1024
HOP = 128
PEAK_LO_HZ = 40.0
PEAK_HI_HZ = 12000.0
EARLY_WIN = (0.08, 0.30)   # Env3 cerca de su máximo
LATE_WIN = (1.60, 1.90)    # Env3 ya decaída (d=255, s=0)


def make_depth_patch(cutoff: int, source: int, depth: int, name: str) -> bytearray:
    """Patch plano: sierra única, VCF sin reso ni keytrack, Env3 como modulador."""
    p = create_init_patch(cutoff=cutoff, name=name)
    p = strip_fx_from_patch(p, zero_drift=True)

    p[14] = 1          # OSC1 8'
    p[18] = 0
    p[19] = 1          # sierra
    p[26] = 0          # OSC2 apagado
    p[33] = 0          # ruido apagado

    p[39] = cutoff     # VCF Freq
    p[41] = 0          # resonancia 0
    p[42] = 0          # VCF Env Depth 0 (Env2 fuera del experimento)
    p[45] = 0          # VCF LFO Depth 0
    p[49] = 0          # keytrack 0
    p[50] = 1          # polaridad normal

    # Env1 (VCA): nota plana y larga
    p[53] = 15
    p[54] = 0
    p[55] = 255
    p[56] = 20
    p[80] = 255        # VCA Env Depth
    p[81] = 255

    # Env3 (Mod): one-shot rápido, decay largo, sustain 0
    p[71] = 0          # attack
    p[72] = 255        # decay
    p[73] = 0          # sustain
    p[74] = 0          # release
    p[75] = 0          # trigger: Key

    # Matriz: todas las ranuras neutras, y la A con la ruta en estudio.
    for slot in range(8):
        p[93 + 3 * slot] = 0
        p[94 + 3 * slot] = 0
        p[95 + 3 * slot] = 128
    p[93] = source
    p[94] = DEST_VCF_FREQ
    p[95] = depth

    p[83] = 128        # pan centrado
    p[85] = 6          # Mono: una sola voz, sin batido entre capas
    p[222] = 2
    return p


def peak_trajectory(audio: np.ndarray, sr: int) -> tuple[np.ndarray, float]:
    """Frecuencia del pico dominante por trama, con interpolación parabólica."""
    x = audio if audio.ndim == 1 else audio.mean(axis=1)
    win = np.hanning(WIN)
    freqs = np.fft.rfftfreq(WIN, 1.0 / sr)
    band = (freqs >= PEAK_LO_HZ) & (freqs <= PEAK_HI_HZ)
    fb = freqs[band]
    out = []
    for start in range(0, len(x) - WIN, HOP):
        seg = x[start:start + WIN]
        if np.max(np.abs(seg)) < 1e-6:
            continue
        mag = np.abs(np.fft.rfft(seg * win))[band]
        k = int(np.argmax(mag))
        hz = float(fb[k])
        if 0 < k < len(mag) - 1:
            a, b, c = np.log(mag[k - 1] + 1e-20), np.log(mag[k] + 1e-20), np.log(mag[k + 1] + 1e-20)
            den = a - 2 * b + c
            if abs(den) > 1e-12:
                delta = 0.5 * (a - c) / den
                hz *= 1.0 + delta * (fb[1] - fb[0]) / max(hz, 1e-9)
        out.append(hz)
    return np.array(out), WIN / HOP


def take_metrics(audio: np.ndarray, sr: int) -> dict:
    traj, fps = peak_trajectory(audio, sr)
    if len(traj) < 16:
        return {"early": 0.0, "late": 0.0, "oct": 0.0}
    t = np.arange(len(traj)) / fps
    early = traj[(t >= EARLY_WIN[0]) & (t <= EARLY_WIN[1])]
    late = traj[(t >= LATE_WIN[0]) & (t <= LATE_WIN[1])]
    fe = float(np.median(early)) if len(early) else 0.0
    fl = float(np.median(late)) if len(late) else 0.0
    octaves = float(np.log2(fe / fl)) if (fe > 0 and fl > 0) else 0.0
    return {"early": fe, "late": fl, "oct": octaves}


def run(quick: bool) -> int:
    ts = time.strftime("%Y%m%d_%H%M%S")
    session = os.path.join(OUTPUT_BASE_DIR, f"matrix_depth_{ts}")
    patches = os.path.join(session, "patches")
    hw_dir = os.path.join(session, "wav_hw")
    sw_dir = os.path.join(session, "wav_sw")
    for d in (patches, hw_dir, sw_dir):
        os.makedirs(d, exist_ok=True)

    cases = []
    for cutoff in CUTOFF_BLOCKS:
        for source, sname in ((SRC_ENV3, "Env3"), (SRC_MODWHEEL, "ModWheel")):
            for depth in DEPTHS:
                cases.append({"cutoff": cutoff, "source": source, "sname": sname,
                              "depth": depth, "note": 60})
    if quick:
        cases = [c for c in cases if c["depth"] in (0, 128, 255)]

    print("=" * 80)
    print(" [6.7] MATRIX DEPTH SWEEP - Env3/ModWheel -> VCF Freq")
    print(f" Tomas: {len(cases)} | Salida: {session}")
    print("=" * 80)

    dev = DeepMindDevice()
    if dev.midi_out is None:
        print("[ERROR] DeepMind 12 MIDI interface not found.")
        return 1
    dev._find_audio_device(dev.audio_device_match)
    if dev.audio_device_index is None:
        print("[ERROR] AudioBox USB audio device not found.")
        return 1

    orig = dev.fetch_edit_buffer()
    if orig is None or len(orig) != UNPACKED_PATCH_SIZE:
        orig = None
        print("[WARN] Edit buffer no respaldado.")
    else:
        print("[BACKUP] Edit buffer respaldado.")

    rows = []
    try:
        for idx, c in enumerate(cases, start=1):
            tid = f"C{c['cutoff']:03d}_{c['sname']}_{c['depth']:03d}"
            patch = make_depth_patch(c["cutoff"], c["source"], c["depth"], tid)
            patch_bin = os.path.join(patches, f"{tid}.bin")
            with open(patch_bin, "wb") as f:
                f.write(patch)

            dev.send_edit_buffer(patch)
            time.sleep(0.12)
            reset_hw_controllers_symmetric(dev)
            time.sleep(0.06)
            if c["source"] == SRC_MODWHEEL:
                dev.send_cc(1, 127)
                time.sleep(0.05)

            hw = dev.play_and_record(note=c["note"], velocity=100, hold_sec=HOLD_SEC,
                                     tail_sec=TAIL_SEC, sample_rate=SR, pre_roll_sec=0.1)
            sf.write(os.path.join(hw_dir, f"{tid}.wav"), hw, SR)
            dev.send_cc(1, 0)

            sw_base = os.path.join(sw_dir, tid)
            sw_wav = render_software_bin(
                patch_bin, sw_base, note=c["note"], vel=100,
                hold=HOLD_SEC, tail=TAIL_SEC, sr=SR,
                cc_at=("0:1=127" if c["source"] == SRC_MODWHEEL else None),
            )
            sw, _ = sf.read(sw_wav)

            mh = take_metrics(hw, SR)
            ms = take_metrics(sw, SR)
            row = {**c, "hw": mh, "sw": ms}
            rows.append(row)
            print(f"[{idx:02d}/{len(cases)}] {tid:22s} cut {c['cutoff']:3d} | "
                  f"HW {mh['early']:7.1f}→{mh['late']:7.1f} Hz ({mh['oct']:+5.2f} oct) | "
                  f"SW {ms['early']:7.1f}→{ms['late']:7.1f} Hz ({ms['oct']:+5.2f} oct)")
    finally:
        if orig is not None:
            dev.send_edit_buffer(orig)
            print("[RESTORE] Edit buffer restaurado.")

    _write_outputs(session, rows)
    _summarize(rows)
    return 0


def _summarize(rows: list[dict]) -> None:
    print("\nResumen por fuente (octavas de excursión a profundidad dada):")
    for source in (SRC_ENV3, SRC_MODWHEEL):
        name = "Env3" if source == SRC_ENV3 else "ModWheel"
        for cutoff in CUTOFF_BLOCKS:
            sel = [r for r in rows if r["source"] == source and r["cutoff"] == cutoff]
            if not sel:
                continue
            line = "  ".join(f"d{r['depth']:3d}: {r['hw']['oct']:+5.2f}/{r['sw']['oct']:+5.2f}"
                             for r in sel)
            print(f"  {name:8s} cut {cutoff:3d}  (HW/SW)  {line}")


def _write_outputs(session: str, rows: list[dict]) -> None:
    csv_path = os.path.join(session, "matrix_depth.csv")
    with open(csv_path, "w", encoding="utf-8") as f:
        f.write("cutoff,source,depth,note,hw_early_hz,hw_late_hz,hw_oct,sw_early_hz,sw_late_hz,sw_oct\n")
        for r in rows:
            f.write(f"{r['cutoff']},{r['sname']},{r['depth']},{r['note']},"
                    f"{r['hw']['early']:.1f},{r['hw']['late']:.1f},{r['hw']['oct']:+.3f},"
                    f"{r['sw']['early']:.1f},{r['sw']['late']:.1f},{r['sw']['oct']:+.3f}\n")

    md = ["# Matriz → VCF Freq: profundidad medida (HW vs motor)", "",
          "Patch plano (sierra única, res 0, keytrack 0, Env1 sostenida), nota C4, "
          f"hold {HOLD_SEC:g} s. Profundidad bipolar: 128 = neutro.", "",
          "| fader | fuente | depth (byte) | HW ataque → final | HW oct | SW ataque → final | SW oct |",
          "|---:|---|---:|---:|---:|---:|---:|"]
    for r in rows:
        md.append(f"| {r['cutoff']} | {r['sname']} | {r['depth']} | "
                  f"{r['hw']['early']:.1f} → {r['hw']['late']:.1f} Hz | {r['hw']['oct']:+.3f} | "
                  f"{r['sw']['early']:.1f} → {r['sw']['late']:.1f} Hz | {r['sw']['oct']:+.3f} |")
    path = os.path.join(session, "MATRIX_DEPTH.md")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(md) + "\n")
    print(f"\n-> {path}\n-> {csv_path}")


SR = 44100


def main() -> int:
    ap = argparse.ArgumentParser(description="§6.7 matrix depth sweep")
    ap.add_argument("--quick", action="store_true", help="solo depths 0/128/255")
    args = ap.parse_args()
    return run(args.quick)


if __name__ == "__main__":
    sys.exit(main())
