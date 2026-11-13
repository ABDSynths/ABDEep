#!/usr/bin/env python3
"""Records VCF Resonance sweep (Bass Drop & Self-Oscillation onset) directly from physical DM12."""

import os
import sys
import time
import soundfile as sf

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from scripts.calibration.deepmind_device import DeepMindDevice
from scripts.calibration.factory_presets_ab_suite import (
    create_init_patch,
    strip_fx_from_patch,
    reset_hw_controllers_symmetric,
)

OUTPUT_DIR = os.path.join(REPO_ROOT, "scratch", "live", "vcf_hw_resonance")
os.makedirs(OUTPUT_DIR, exist_ok=True)

RES_STEPS = [0, 32, 64, 96, 128, 160, 192, 224, 255]

def run():
    print("Conectando con DeepMind 12...")
    dev = DeepMindDevice()
    if dev.midi_out is None:
        print("[ERROR] DeepMind 12 MIDI interface not found!")
        return 1

    orig = dev.fetch_edit_buffer()
    print("Edit buffer respaldado.")

    hold = 0.8
    tail = 0.2
    sr = 44100

    print(f"\nGrabando barrido Resonancia ({len(RES_STEPS)} puntos en C2 y C4 con Cutoff=150)...")
    for i, res in enumerate(RES_STEPS, start=1):
        p = create_init_patch(cutoff=150, name=f"RES_R{res:03d}")
        p = strip_fx_from_patch(p, zero_drift=True)
        p[14] = 1 # 8' Saw
        p[18] = 0
        p[19] = 1
        p[39] = 150 # Cutoff fijo en ~550 Hz
        p[40] = 0   # HPF off
        p[41] = res # Resonancia variable
        p[42] = 0
        p[45] = 0
        p[49] = 0   # Keytrack 0
        p[53] = 15; p[54] = 0; p[55] = 255; p[56] = 20
        p[80] = 255; p[81] = 255; p[82] = 0; p[83] = 128
        p[222] = 2 # bypass fx

        dev.send_edit_buffer(p)
        time.sleep(0.08)
        reset_hw_controllers_symmetric(dev)
        time.sleep(0.05)

        for note in [36, 60]:
            audio = dev.play_and_record(note=note, velocity=100, hold_sec=hold, tail_sec=tail, sample_rate=sr)
            wav_path = os.path.join(OUTPUT_DIR, f"vcf_res_{res:03d}_n{note}.wav")
            sf.write(wav_path, audio, sr)
        print(f"  [{i:02d}/{len(RES_STEPS)}] Resonancia={res:3d} grabado.")

    if orig:
        dev.send_edit_buffer(orig)
        print("Edit buffer restaurado.")
    dev.close()
    print(f"\n¡Éxito! Todas las tomas guardadas en: {OUTPUT_DIR}")
    return 0

if __name__ == "__main__":
    sys.exit(run())
