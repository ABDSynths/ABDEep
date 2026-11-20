#!/usr/bin/env python3
"""Medición del piso de resonancia en auto-oscilación pura (sin osciladores).

Al apagar completamente osc1, osc2 y noise, el sintetizador emite únicamente
el seno puro de la auto-oscilación del VCF (resonancia = 230..255).
Esto aísla por completo el polo del filtro de los armónicos de la nota (evitando
que el pico dominante sea el armónico de 32.8 Hz de la saw).
"""

from __future__ import annotations

import json
import os
import sys
import time
from typing import Tuple

import numpy as np
import soundfile as sf
import sounddevice as sd

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if REPO_ROOT not in sys.path:
    sys.path.insert(0, REPO_ROOT)

from scripts.calibration.deepmind_device import DeepMindDevice
from scripts.calibration.factory_presets_ab_suite import (
    strip_fx_from_patch,
    reset_hw_controllers_symmetric,
)

A008 = os.path.join(REPO_ROOT, "scratch", "live",
                    "factory_ab_20261110_002311", "patches", "A008_242.bin")
OUT_DIR = os.path.join(REPO_ROOT, "scratch", "live", "ota_self_osc")
os.makedirs(OUT_DIR, exist_ok=True)

FADERS = [0, 5, 10, 20, 30, 40, 50, 60, 70, 80, 100]
SR = 44100
HOLD = 2.5
TAIL = 0.5


def build_self_osc_patch(cutoff_fader: int, poles: int = 4, resonance: int = 240) -> bytearray:
    p = bytearray(open(A008, "rb").read())
    p = strip_fx_from_patch(p, zero_drift=False)
    for slot in range(8):
        base = 93 + slot * 3
        p[base] = 0; p[base + 1] = 0; p[base + 2] = 128
    
    # OSCILADORES 100% APAGADOS: auto-oscilación pura
    p[14] = 0    # osc1 range 16'
    p[18] = 0    # square off
    p[19] = 0    # saw OFF
    p[26] = 0    # osc2 off
    p[33] = 0    # noise off
    p[85] = 0    # poly
    p[87] = 0    # unison detune 0
    p[80] = 255  # vca level
    p[81] = 255  # vca env depth
    p[82] = 0    # vel sens
    p[55] = 255  # env1 sustain 100%
    p[40] = 0    # hpf al minimo
    p[39] = max(0, min(255, cutoff_fader))
    p[41] = resonance  # auto-oscilación
    p[42] = 0    # env depth
    p[45] = 0    # vcf lfo depth
    p[49] = 0    # keytrack 0
    p[46] = 1 if poles == 2 else 0  # byte 46 en DM12: 0=4-pole, 1=2-pole
    return p


def record_patch(dev: DeepMindDevice, patch_bytes: bytearray, note: int = 60) -> np.ndarray:
    dev.send_edit_buffer(bytes(patch_bytes))
    time.sleep(0.12)
    dev.all_notes_off()
    time.sleep(0.05)
    
    total_sec = HOLD + TAIL
    frames_to_record = int(total_sec * SR)
    
    audio = sd.rec(frames_to_record, samplerate=SR, channels=2, dtype='float32')
    time.sleep(0.1)
    
    dev.send_note_on(note, 100)
    time.sleep(HOLD)
    dev.send_note_off(note)
    time.sleep(TAIL)
    sd.wait()
    
    return audio


def find_self_osc_peak(audio: np.ndarray, sr: int = SR) -> Tuple[float, float, float]:
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    
    span = slice(int(0.5 * sr), int(2.0 * sr))
    seg = audio[span]
    
    nfft = 65536
    w = np.hanning(len(seg))
    fft = np.abs(np.fft.rfft(seg * w, n=nfft))
    freqs = np.fft.rfftfreq(nfft, 1.0 / sr)
    
    # Rango de búsqueda: 5 Hz a 250 Hz
    mask = (freqs >= 5.0) & (freqs <= 250.0)
    sub_freqs = freqs[mask]
    sub_fft = fft[mask]
    
    peak_idx = np.argmax(sub_fft)
    peak_freq = float(sub_freqs[peak_idx])
    peak_mag = float(sub_fft[peak_idx])
    median_floor = float(np.median(sub_fft) + 1e-12)
    snr = 20.0 * np.log10((peak_mag + 1e-12) / median_floor)
    peak_db = 20.0 * np.log10(peak_mag / (len(seg) * 0.5) + 1e-12)
    
    return peak_freq, peak_db, snr


def main():
    print("=== AUTO-OSCILACIÓN PURA DEL VCF (SIN OSCILADORES, RES=240) ===")
    
    dev = DeepMindDevice()
    print("Conectado a DeepMind 12")
    
    results = []
    
    for fader in FADERS:
        p = build_self_osc_patch(fader, poles=4, resonance=240)
        audio = record_patch(dev, p, note=60)
        
        wav_path = os.path.join(OUT_DIR, f"self_osc_4pole_fader{fader:03d}.wav")
        sf.write(wav_path, audio, SR)
        
        peak_hz, peak_db, snr = find_self_osc_peak(audio, SR)
        results.append({
            "fader": fader,
            "peak_hz": round(peak_hz, 2),
            "peak_db": round(peak_db, 1),
            "snr_db": round(snr, 1)
        })
        print(f"  Fader {fader:3d}: Resonant Peak = {peak_hz:5.2f} Hz | Peak = {peak_db:5.1f} dBFS | SNR = {snr:4.1f} dB")
    
    out_json = os.path.join(OUT_DIR, "self_osc_floor_results.json")
    with open(out_json, "w") as f:
        json.dump(results, f, indent=2)
    
    dev.all_notes_off()
    reset_hw_controllers_symmetric(dev)
    print(f"\nResultados guardados en: {out_json}")


if __name__ == "__main__":
    main()
