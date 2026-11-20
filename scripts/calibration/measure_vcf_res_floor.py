#!/usr/bin/env python3
"""Medición de alta precisión del piso de corte del VCF mediante pico de resonancia.

Con resonancia alta (res = 200), el VCF en auto-oscilación / resonancia aguda
produce un pico pronunciado (+15..20 dB SNR) exactamente en la frecuencia de corte
del filtro, permitiendo medir directamente el suelo del OTA en faders 0, 10, 20, 30, 40, 60
y comparar el comportamiento en 2 polos (pole=1) y 4 polos (pole=0).
"""

from __future__ import annotations

import json
import os
import sys
import time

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
OUT_DIR = os.path.join(REPO_ROOT, "scratch", "live", "ota_res_peak")
os.makedirs(OUT_DIR, exist_ok=True)

FADERS = [0, 5, 10, 20, 30, 40, 60, 80, 100]
SR = 44100
HOLD = 2.5
TAIL = 0.5


def build_res_patch(cutoff_fader: int, poles: int = 1, resonance: int = 200) -> bytearray:
    p = bytearray(open(A008, "rb").read())
    p = strip_fx_from_patch(p, zero_drift=False)
    for slot in range(8):
        base = 93 + slot * 3
        p[base] = 0; p[base + 1] = 0; p[base + 2] = 128
    
    # Excitación: osciladores apagados o saw mínima para excitar la resonancia
    # Con saw a 16' (f0 = 32.8 Hz) para alimentar armónicos que exciten el filtro
    p[14] = 0    # osc1 range 16'
    p[18] = 0    # square off
    p[19] = 1    # saw on
    p[26] = 0    # osc2 off
    p[33] = 0    # noise off
    p[85] = 0    # poly
    p[87] = 0    # unison detune 0
    p[80] = 255  # vca level
    p[81] = 255  # vca env depth
    p[82] = 0    # vel sens
    p[55] = 255  # env1 sustain 100%
    p[40] = 0    # hpf al minimo (abierto en graves)
    p[39] = max(0, min(255, cutoff_fader))
    p[41] = resonance  # resonancia alta para generar el pico agudo
    p[42] = 0    # env depth
    p[45] = 0    # vcf lfo depth
    p[49] = 0    # keytrack 0
    p[46] = 1 if poles == 2 else 0  # byte 46 en DM12: 0=4-pole (24dB), 1=2-pole (12dB)
    return p


def record_patch(dev: DeepMindDevice, patch_bytes: bytearray, note: int = 36) -> np.ndarray:
    dev.send_edit_buffer(bytes(patch_bytes))
    time.sleep(0.12)
    dev.all_notes_off()
    time.sleep(0.05)
    
    total_sec = HOLD + TAIL
    frames_to_record = int(total_sec * SR)
    
    # AudioBox o default input
    audio = sd.rec(frames_to_record, samplerate=SR, channels=2, dtype='float32')
    time.sleep(0.1)
    
    dev.send_note_on(note, 100)
    time.sleep(HOLD)
    dev.send_note_off(note)
    time.sleep(TAIL)
    sd.wait()
    
    return audio


def find_resonant_peak(audio: np.ndarray, sr: int = SR, fmin: float = 10.0, fmax: float = 300.0) -> Tuple[float, float, float]:
    """Retorna (peak_freq_hz, peak_db, snr_db) del pico espectral en la ventana de sustain."""
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    
    span = slice(int(0.5 * sr), int(2.0 * sr))
    seg = audio[span]
    
    nfft = 65536  # ~0.67 Hz de resolución espectral
    w = np.hanning(len(seg))
    fft = np.abs(np.fft.rfft(seg * w, n=nfft))
    freqs = np.fft.rfftfreq(nfft, 1.0 / sr)
    
    mask = (freqs >= fmin) & (freqs <= fmax)
    sub_freqs = freqs[mask]
    sub_fft = fft[mask]
    
    peak_idx = np.argmax(sub_fft)
    peak_freq = float(sub_freqs[peak_idx])
    
    # Magnitud relativa
    peak_mag = float(sub_fft[peak_idx])
    median_floor = float(np.median(sub_fft) + 1e-12)
    snr = 20.0 * np.log10((peak_mag + 1e-12) / median_floor)
    
    # dBFS aproximado del pico
    peak_db = 20.0 * np.log10(peak_mag / (len(seg) * 0.5) + 1e-12)
    
    return peak_freq, peak_db, snr


def main():
    print("=== MEDICIÓN DIRECTA DEL PISO DEL VCF (RESONANCIA RES=200) ===")
    
    dev = DeepMindDevice()
    print("Conectado a DeepMind 12 vía DeepMindDevice")
    
    results_2pole = []
    results_4pole = []
    
    # 1. Medición 2 Polos (como A008)
    print("\n--- Modo 2 Polos (12 dB/oct) ---")
    for fader in FADERS:
        p = build_res_patch(fader, poles=2, resonance=200)
        audio = record_patch(dev, p, note=36)
        
        wav_path = os.path.join(OUT_DIR, f"res200_2pole_fader{fader:03d}.wav")
        sf.write(wav_path, audio, SR)
        
        peak_hz, peak_db, snr = find_resonant_peak(audio, SR)
        results_2pole.append({
            "fader": fader,
            "poles": 2,
            "peak_hz": round(peak_hz, 2),
            "peak_db": round(peak_db, 1),
            "snr_db": round(snr, 1)
        })
        print(f"  Fader {fader:3d} (2-pole): Peak = {peak_hz:5.1f} Hz (SNR: {snr:4.1f} dB, Peak dBFS: {peak_db:5.1f})")
    
    # 2. Medición 4 Polos (24 dB/oct, estándar IR3109)
    print("\n--- Modo 4 Polos (24 dB/oct) ---")
    for fader in FADERS:
        p = build_res_patch(fader, poles=4, resonance=200)
        audio = record_patch(dev, p, note=36)
        
        wav_path = os.path.join(OUT_DIR, f"res200_4pole_fader{fader:03d}.wav")
        sf.write(wav_path, audio, SR)
        
        peak_hz, peak_db, snr = find_resonant_peak(audio, SR)
        results_4pole.append({
            "fader": fader,
            "poles": 4,
            "peak_hz": round(peak_hz, 2),
            "peak_db": round(peak_db, 1),
            "snr_db": round(snr, 1)
        })
        print(f"  Fader {fader:3d} (4-pole): Peak = {peak_hz:5.1f} Hz (SNR: {snr:4.1f} dB, Peak dBFS: {peak_db:5.1f})")
    
    out_json = os.path.join(OUT_DIR, "vcf_resonance_floor_results.json")
    with open(out_json, "w") as f:
        json.dump({"pole2": results_2pole, "pole4": results_4pole}, f, indent=2)
    
    dev.all_notes_off()
    reset_hw_controllers_symmetric(dev)
    print(f"\nResultados guardados en: {out_json}")


if __name__ == "__main__":
    main()
