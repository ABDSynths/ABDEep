#!/usr/bin/env python3
"""Records:
1. The 3 hardware envelope curve modes / shapes (Lin, Exp, Log).
2. Key modulation matrix destinations to confirm 1:1 hardware translation.
"""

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

OUTPUT_DIR = os.path.join(REPO_ROOT, "scratch", "live", "env_curves_mod_dests")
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

    # -------------------------------------------------------------
    # 1. ENVELOPE CURVES (Bytes 57, 58, 59, 60: AttC, DecC, SusC, RelC)
    # Hardware DM12 envelope curve: 0 = Log, 128 = Lin, 255 = Exp (or vice-versa)
    # Let's test with Attack=100 (~300ms) and Decay=100 across 3 curve settings: 0, 128, 255
    # -------------------------------------------------------------
    print("\n[1/2] Grabando las 3 Curvas de Envolvente (Curve=0, 128, 255)...")
    curve_steps = [("log_or_steep", 0), ("linear_or_mid", 128), ("exp_or_slow", 255)]

    for label, c_val in curve_steps:
        p = create_init_patch(cutoff=255, name=f"ENV_C_{c_val}")
        p = strip_fx_from_patch(p, zero_drift=True)
        p[14] = 1; p[18] = 0; p[19] = 1 # Saw
        p[39] = 255 # open filter
        p[53] = 90  # Attack ~200ms
        p[54] = 90  # Decay ~200ms
        p[55] = 0   # Sustain 0 (pure attack + decay ramp)
        p[56] = 20  # Release fast
        p[57] = c_val # VCA Attack Curve
        p[58] = c_val # VCA Decay Curve
        p[80] = 255; p[81] = 255; p[82] = 0; p[83] = 128
        p[222] = 2

        dev.send_edit_buffer(p)
        time.sleep(0.08)
        reset_hw_controllers_symmetric(dev)
        time.sleep(0.05)

        # Hold 0.8s to capture full attack + decay trajectory
        audio = dev.play_and_record(note=60, velocity=100, hold_sec=0.8, tail_sec=0.2, sample_rate=sr)
        wav_path = os.path.join(OUTPUT_DIR, f"env_curve_{label}_{c_val:03d}.wav")
        sf.write(wav_path, audio, sr)
        print(f"  Curva {label} (val={c_val}) grabada.")

    # -------------------------------------------------------------
    # 2. MODULATION DESTINATIONS (ModWheel slot 1 routed to destinations)
    # Test destinations:
    # Dest 16 = OSC1 PWM / Width
    # Dest 17 = OSC2 Tone Mod
    # Dest 20 = VCF Cutoff
    # Dest 21 = VCF Resonance
    # Dest 59 = VCA Pan Spread
    # Dest 60 = VCA Pan
    # -------------------------------------------------------------
    print("\n[2/2] Grabando Destinos de Modulación Clave...")
    mod_dests = [
        ("DEST_16_OSC1_PWM", 16, 255),
        ("DEST_17_OSC2_TONE", 17, 255),
        ("DEST_20_VCF_CUTOFF", 20, 255),
        ("DEST_21_VCF_RESO", 21, 255),
        ("DEST_59_PAN_SPREAD", 59, 255),
        ("DEST_60_PAN", 60, 255),
    ]

    for d_name, dest_id, depth in mod_dests:
        p = create_init_patch(cutoff=120, name=f"MOD_{dest_id}")
        p = strip_fx_from_patch(p, zero_drift=True)
        p[14] = 1; p[18] = 1; p[19] = 1 # Saw + Square
        p[26] = 200 # OSC2 level
        p[39] = 120 # half cutoff
        p[41] = 60  # some res
        p[80] = 255; p[81] = 255; p[82] = 0; p[83] = 128
        p[222] = 2

        # Route Mod Matrix Slot 1: Src = 2 (Mod Wheel), Dest = dest_id, Depth = depth (pos max)
        p[93] = 2       # Src: Mod Wheel
        p[94] = dest_id # Dest: target ID
        p[95] = depth   # Depth: +1.0 full

        dev.send_edit_buffer(p)
        time.sleep(0.08)
        reset_hw_controllers_symmetric(dev)
        time.sleep(0.05)

        # Record with Mod Wheel fully up (CC1 = 127)
        dev.send_cc(1, 127)
        time.sleep(0.05)

        audio = dev.play_and_record(note=60, velocity=100, hold_sec=0.8, tail_sec=0.2, sample_rate=sr)
        dev.send_cc(1, 0) # reset wheel

        wav_path = os.path.join(OUTPUT_DIR, f"mod_dest_{d_name}_d{dest_id:03d}.wav")
        sf.write(wav_path, audio, sr)
        print(f"  Destino {d_name} (ID={dest_id}) grabado.")

    if orig:
        dev.send_edit_buffer(orig)
        print("\nEdit buffer restaurado.")
    dev.close()
    print(f"\n¡Éxito total! Datos guardados en: {OUTPUT_DIR}")
    return 0

if __name__ == "__main__":
    sys.exit(run())
