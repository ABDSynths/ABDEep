#!/usr/bin/env python3
"""Records Unison modes and Unison Detune spread directly from physical DeepMind 12."""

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

OUTPUT_DIR = os.path.join(REPO_ROOT, "scratch", "live", "unison_hw_suite")
os.makedirs(OUTPUT_DIR, exist_ok=True)

def run():
    print("Conectando con DeepMind 12...")
    dev = DeepMindDevice()
    if dev.midi_out is None:
        print("[ERROR] DeepMind 12 MIDI interface not found!")
        return 1

    orig = dev.fetch_edit_buffer()
    print("Edit buffer respaldado.")

    sr = 44100
    hold = 1.2
    tail = 0.3

    # -------------------------------------------------------------
    # UNISON SUITE:
    # 1. Unison-2, Unison-3, Unison-4, Unison-6, Unison-12 (Byte 85: voice_mode)
    #    0=Poly, 1=Uni2, 2=Uni3, 3=Uni4, 4=Uni6, 5=Uni12, 6=Mono, 7=Mono2...
    # 2. Unison Detune Sweep (Byte 84: unison_detune: 0, 40, 100, 200)
    # -------------------------------------------------------------
    print("\nGrabando Modos de Unison y Barrido de Detune...")
    unison_cases = [
        ("Uni_2_Voices_Detune50", 1, 50),
        ("Uni_3_Voices_Detune50", 2, 50),
        ("Uni_4_Voices_Detune50", 3, 50),
        ("Uni_6_Voices_Detune50", 4, 50),
        ("Uni_12_Voices_Detune50", 5, 50),
        ("Uni_12_Zero_Detune", 5, 0),
        ("Uni_12_Max_Detune", 5, 255),
        ("Mono_Single_Voice", 6, 0),
    ]

    for label, mode, detune in unison_cases:
        p = create_init_patch(cutoff=255, name=label[:14])
        p = strip_fx_from_patch(p, zero_drift=True)
        p[14] = 1; p[18] = 0; p[19] = 1 # 8' Saw
        p[39] = 255 # open filter
        p[53] = 15; p[54] = 0; p[55] = 255; p[56] = 20
        p[80] = 255; p[81] = 255; p[82] = 0; p[83] = 128
        p[84] = detune # Unison detune amount
        p[85] = mode   # Voice Mode (Uni 2, 3, 4, 6, 12, Mono)
        p[222] = 2

        dev.send_edit_buffer(p)
        time.sleep(0.08)
        reset_hw_controllers_symmetric(dev)
        time.sleep(0.05)

        audio = dev.play_and_record(note=60, velocity=100, hold_sec=hold, tail_sec=tail, sample_rate=sr)
        wav_path = os.path.join(OUTPUT_DIR, f"{label}.wav")
        sf.write(wav_path, audio, sr)
        print(f"  {label} (Mode={mode}, Detune={detune}) grabado.")

    if orig:
        dev.send_edit_buffer(orig)
        print("\nEdit buffer restaurado.")
    dev.close()
    print(f"\n¡Unison Suite grabada con éxito en: {OUTPUT_DIR}!")
    return 0

if __name__ == "__main__":
    sys.exit(run())
