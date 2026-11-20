#!/usr/bin/env python3
"""Records:
1. LFO 1 vs LFO 2 behavioral parity & rates.
2. Complete Modulation Matrix Destinations audit across all functional blocks
   (Pitch, Filter, VCA, Envelopes, HPF, Noise, Pan) with Mod Wheel excitation.
"""

import argparse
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
from scripts.calibration.lfo_metrics import hold_for_rate_bytes

OUTPUT_DIR = os.path.join(REPO_ROOT, "scratch", "live", "lfos_and_matrix_audit")
os.makedirs(OUTPUT_DIR, exist_ok=True)

def run(only="all"):
    print("Conectando con DeepMind 12...")
    dev = DeepMindDevice()
    if dev.midi_out is None:
        print("[ERROR] DeepMind 12 MIDI interface not found!")
        return 1

    orig = dev.fetch_edit_buffer()
    print("Edit buffer respaldado.")

    sr = 44100

    # -------------------------------------------------------------
    # 1. LFO 1 vs LFO 2 (Pitch Vibrato & Filter Wah)
    # -------------------------------------------------------------
    if only in ("all", "lfo"):
        print("\n[1/2] Grabando Comparativa Directa LFO 1 vs LFO 2...")
    lfo_tests = [
        ("LFO1_Pitch_Tri_Rate80", 1, 80, 1),
        ("LFO2_Pitch_Tri_Rate80", 2, 80, 1),
        ("LFO1_Filter_Square_Rate90", 1, 90, 2),
        ("LFO2_Filter_Square_Rate90", 2, 90, 2),
    ]

    for label, lfo_idx, rate, shape in (lfo_tests if only in ("all", "lfo") else []):
        p = create_init_patch(cutoff=140, name=f"LFO_{lfo_idx}")
        p = strip_fx_from_patch(p, zero_drift=True)
        p[14] = 1; p[18] = 0; p[19] = 1 # Saw

        if "Pitch" in label:
            p[39] = 255 # open filter
            p[21] = 60  # osc1_pitch_mod depth
            # Set LFO rate & shape
            if lfo_idx == 1:
                p[0] = rate; p[2] = shape
            else:
                p[7] = rate; p[9] = shape
        else: # Filter Wah
            p[39] = 130 # cutoff
            p[45] = 80  # vcf_lfo_depth
            p[46] = (lfo_idx - 1) # vcf_lfo_select: 0=LFO1, 1=LFO2
            if lfo_idx == 1:
                p[0] = rate; p[2] = shape
            else:
                p[7] = rate; p[9] = shape

        p[80] = 255; p[81] = 255; p[82] = 0; p[83] = 128
        p[222] = 2

        dev.send_edit_buffer(p)
        time.sleep(0.08)
        reset_hw_controllers_symmetric(dev)
        time.sleep(0.05)

        # The hold follows the LFO byte: a slow LFO needs four cycles before its
        # rate is measurable, otherwise only the depth can be compared.
        hold = hold_for_rate_bytes(rate)
        audio = dev.play_and_record(note=60, velocity=100, hold_sec=hold, tail_sec=0.2, sample_rate=sr)
        wav_path = os.path.join(OUTPUT_DIR, f"{label}.wav")
        sf.write(wav_path, audio, sr)
        print(f"  {label} grabado.")

    # -------------------------------------------------------------
    # 2. AUDIT COMPLETO DE DESTINOS DE MATRIZ DE MODULACIÓN
    # Verificamos los IDs físicos del manual para confirmar el mapa 1:1
    # -------------------------------------------------------------
    if only in ("all", "matrix"):
        print("\n[2/2] Grabando Batería de Destinos de Matriz (Mod Wheel -> Destinos)...")
    matrix_dest_suite = [
        ("DEST_09_OSC1_Pitch", 9),
        ("DEST_13_OSC2_Pitch", 13),
        ("DEST_16_OSC1_PWM", 16),
        ("DEST_17_OSC2_ToneMod", 17),
        ("DEST_20_VCF_Cutoff", 20),
        ("DEST_21_VCF_Resonance", 21),
        ("DEST_22_VCF_EnvDepth", 22),
        ("DEST_23_VCF_LfoDepth", 23),
        ("DEST_32_Env1_Attack", 32),
        ("DEST_33_Env1_Decay", 33),
        ("DEST_56_VCA_All", 56),
        ("DEST_59_Pan_Spread", 59),
        ("DEST_60_Pan", 60),
        ("DEST_61_OSC2_Level", 61),
        ("DEST_62_Noise_Level", 62),
        ("DEST_63_HPF_Cutoff", 63),
    ]

    for d_name, dest_id in (matrix_dest_suite if only in ("all", "matrix") else []):
        p = create_init_patch(cutoff=120, name=f"MAT_{dest_id}")
        p = strip_fx_from_patch(p, zero_drift=True)
        p[14] = 1; p[18] = 1; p[19] = 1 # Saw + Square
        p[26] = 160 # OSC2 level
        p[33] = 40  # Noise base level
        p[39] = 120 # half cutoff
        p[40] = 40  # HPF cutoff base
        p[41] = 40  # some res
        p[80] = 255; p[81] = 255; p[82] = 0; p[83] = 128
        p[222] = 2

        # Route Slot 1: Mod Wheel -> dest_id
        p[93] = 2       # Mod Wheel
        p[94] = dest_id # Destination ID
        p[95] = 255     # Max positive depth (+1.0)

        dev.send_edit_buffer(p)
        time.sleep(0.08)
        reset_hw_controllers_symmetric(dev)
        time.sleep(0.05)

        # Send Mod Wheel UP (CC 1 = 127)
        dev.send_cc(1, 127)
        time.sleep(0.05)

        audio = dev.play_and_record(note=60, velocity=100, hold_sec=0.8, tail_sec=0.2, sample_rate=sr)
        dev.send_cc(1, 0) # reset wheel

        wav_path = os.path.join(OUTPUT_DIR, f"matrix_{d_name}_id{dest_id:02d}.wav")
        sf.write(wav_path, audio, sr)
        print(f"  Destino {d_name} (ID={dest_id:02d}) grabado.")

    if orig:
        dev.send_edit_buffer(orig)
        print("\nEdit buffer restaurado.")
    dev.close()
    print(f"\n¡Auditoría de Matriz y LFOs grabada con éxito en: {OUTPUT_DIR}!")
    return 0

def main():
    ap = argparse.ArgumentParser(description="Grabacion de LFOs y destinos de matriz")
    ap.add_argument("--only", choices=("all", "lfo", "matrix"), default="all",
                    help="Grabar solo una seccion (por defecto todas)")
    return run(ap.parse_args().only)


if __name__ == "__main__":
    sys.exit(main())
