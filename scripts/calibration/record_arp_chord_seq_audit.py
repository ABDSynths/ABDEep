#!/usr/bin/env python3
"""Records Arp, Chord and Control Sequencer voice allocation directly from physical DM12."""

import os
import sys
import time
import soundfile as sf
import sounddevice as sd

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from scripts.calibration.deepmind_device import DeepMindDevice
from scripts.calibration.factory_presets_ab_suite import (
    create_init_patch,
    strip_fx_from_patch,
    reset_hw_controllers_symmetric,
)

OUTPUT_DIR = os.path.join(REPO_ROOT, "scratch", "live", "arp_chord_seq_audit")
os.makedirs(OUTPUT_DIR, exist_ok=True)

def record_stream(dev, duration_sec=2.2, sample_rate=44100):
    total_samples = int(duration_sec * sample_rate)
    rec = sd.rec(frames=total_samples, samplerate=sample_rate, channels=2, dtype="float32", device=dev.audio_device_index)
    return rec

def run():
    print("Conectando con DeepMind 12...")
    dev = DeepMindDevice()
    if dev.midi_out is None:
        print("[ERROR] DeepMind 12 MIDI interface not found!")
        return 1

    orig = dev.fetch_edit_buffer()
    print("Edit buffer respaldado.")

    sr = 44100

    try:
        # -------------------------------------------------------------
        # 1. ARP RUNNING (120 BPM, 1/16 Clock, Up mode)
        # -------------------------------------------------------------
        print("\n[1/3] Grabando Arpegiador en Ejecución (BPM=120, Gate=50%)...")
        p = create_init_patch(cutoff=200, name="ARP_AUDIT")
        p = strip_fx_from_patch(p, zero_drift=True)
        p[14] = 1; p[18] = 0; p[19] = 1 # Saw
        p[39] = 200 # Filter
        p[53] = 10; p[54] = 40; p[55] = 180; p[56] = 30 # Plucky ADSR
        p[80] = 255; p[81] = 255; p[82] = 0; p[83] = 128

        # Arp settings:
        p[154] = 1   # Arp Enable ON
        p[155] = 0   # Arp Mode: Up
        p[156] = 120 # Arp Rate / BPM = 120
        p[157] = 9   # Arp Clock Div: 1/16
        p[160] = 128 # Arp Gate Time: 50%
        p[222] = 2

        dev.send_edit_buffer(p)
        time.sleep(0.08)
        reset_hw_controllers_symmetric(dev)
        time.sleep(0.05)

        rec_buf = record_stream(dev, duration_sec=2.2, sample_rate=sr)
        time.sleep(0.05)

        # Send chord
        dev.send_note_on(note=60, velocity=100)
        dev.send_note_on(note=64, velocity=100)
        dev.send_note_on(note=67, velocity=100)

        time.sleep(1.8)

        dev.send_note_off(note=60)
        dev.send_note_off(note=64)
        dev.send_note_off(note=67)

        sd.wait()
        sf.write(os.path.join(OUTPUT_DIR, "arp_running_c_major_triad.wav"), rec_buf, sr)
        print("  Arpegiador grabado con éxito.")

        # -------------------------------------------------------------
        # 2. CHORD MEMORY (Triad Major Chord expansion, 1 single note trigger)
        # -------------------------------------------------------------
        print("\n[2/3] Grabando Chord Memory (Single Note Trigger)...")
        p = create_init_patch(cutoff=220, name="CHORD_AUDIT")
        p = strip_fx_from_patch(p, zero_drift=True)
        p[14] = 1; p[18] = 0; p[19] = 1
        p[39] = 220
        p[53] = 15; p[54] = 0; p[55] = 255; p[56] = 20
        p[80] = 255; p[81] = 255; p[82] = 0; p[83] = 128
        p[87] = 1 # Chord Enable ON
        p[222] = 2

        dev.send_edit_buffer(p)
        time.sleep(0.08)
        reset_hw_controllers_symmetric(dev)
        time.sleep(0.05)

        audio = dev.play_and_record(note=60, velocity=100, hold_sec=1.2, tail_sec=0.3, sample_rate=sr)
        sf.write(os.path.join(OUTPUT_DIR, "chord_memory_single_note60.wav"), audio, sr)
        print("  Chord Memory grabado con éxito.")

        # -------------------------------------------------------------
        # 3. CONTROL SEQUENCER (Stepped filter modulation without choking)
        # -------------------------------------------------------------
        print("\n[3/3] Grabando Control Sequencer Modulando Cutoff...")
        p = create_init_patch(cutoff=100, name="SEQ_AUDIT")
        p = strip_fx_from_patch(p, zero_drift=True)
        p[14] = 1; p[18] = 0; p[19] = 1
        p[39] = 100
        p[53] = 15; p[54] = 0; p[55] = 255; p[56] = 20
        p[80] = 255; p[81] = 255; p[82] = 0; p[83] = 128

        # Route Sequencer to Cutoff: Slot 1 Src=15 (Seq), Dest=20 (VCF Cutoff), Depth=255
        p[93] = 15; p[94] = 20; p[95] = 255
        p[222] = 2

        dev.send_edit_buffer(p)
        time.sleep(0.08)
        reset_hw_controllers_symmetric(dev)
        time.sleep(0.05)

        audio = dev.play_and_record(note=60, velocity=100, hold_sec=1.5, tail_sec=0.3, sample_rate=sr)
        sf.write(os.path.join(OUTPUT_DIR, "control_seq_vcf_mod.wav"), audio, sr)
        print("  Control Sequencer grabado con éxito.")

    finally:
        dev.all_notes_off()
        dev.reset_controllers()
        if orig:
            dev.send_edit_buffer(orig)
            print("\nEdit buffer restaurado.")
        dev.close()
    print(f"\n¡Auditoría de Arpegio, Acordes y Secuenciador completada en: {OUTPUT_DIR}!")
    return 0

if __name__ == "__main__":
    sys.exit(run())
