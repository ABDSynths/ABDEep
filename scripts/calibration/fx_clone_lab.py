#!/usr/bin/env python3
"""Lote 1: Laboratorio de Clonación Metrológica de Delays y Multi-Tap (FX 13, 14, 15, 21, 34).

Implementa la Estrategia A (Deconvolución / Ping Acústico Dirac-like de 5 ms):
- Excitación por impulso ultracorto (DCO1 Saw, VCA Attack=0, Decay=5ms, Sustain=0, Release=0).
- Configura Slot 1 en modo Insert con 100% Wet (o el valor de Mix configurado).
- Graba 2.0 segundos de respuesta estéreo real (L y R) desde AudioBox USB.
- Renderiza el equivalente software C++ vía ABDEep_Render.exe.
- Detecta y extrae automáticamente los picos de los taps: tiempo exacto (ms),
  ganancia relativa de cada tap, balance estéreo L/R y ratio de feedback.
- Genera comparativa y exporta reporte detallado en scratch/live/fx_clone/.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import time
from datetime import datetime, timezone
from typing import Dict, List, Tuple

import numpy as np
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from deepmind_device import DeepMindDevice
from deepmind_live_parity import render_software, SCRATCH_DIR
from init_patch import create_stripped_patch

CLONE_SCRATCH_DIR = os.path.join(SCRATCH_DIR, "fx_clone")

# Configuración de pruebas para el Lote 1 (Delays y Multi-Tap)
BATCH_1_FX: List[Dict] = [
    {
        "id": 13,
        "name": "Delay",
        "category": "delay",
        # Mix 100%, Time=50, Mode=ST(0), FactorL=1(4), FactorR=1(4), Offset=0, LC=10, HC=20k, FeedLC=10, FeedL=35, FeedR=35, FeedHC=20k
        "params": [100, 50, 0, 4, 4, 50, 0, 100, 0, 35, 35, 100],
        "description": "Stereo standard delay with 35% feedback"
    },
    {
        "id": 14,
        "name": "3TapDelay",
        "category": "delay",
        # Time=35, GainT=100, PanT=0(center:50), Feedback=30, FactorA=1(4), GainA=80, PanA=HardL(0), FactorB=3/2(6), GainB=70, PanB=HardR(100), XFeed=OFF(0), Mix=100%
        "params": [35, 100, 50, 30, 4, 80, 0, 6, 70, 100, 0, 100],
        "description": "3-Tap Delay with discrete asymmetric L/C/R panning"
    },
    {
        "id": 15,
        "name": "4TapDelay",
        "category": "delay",
        # Time=30, Gain=100, Feedback=25, Spread=3, FactorA=1(4), GainA=80, FactorB=3/2(6), GainB=70, FactorC=2(7), GainC=60, XFeed=OFF(0), Mix=100%
        "params": [30, 100, 25, 3, 4, 80, 6, 70, 7, 60, 0, 100],
        "description": "4-Tap Delay with rhythmic stages"
    },
    {
        "id": 21,
        "name": "TRayDelay",
        "category": "delay",
        # Mix=100%, Delay=40, Sustain=35, Wobble=15, Tone=60
        "params": [100, 40, 35, 15, 60, 0, 0, 0, 0, 0, 0, 0],
        "description": "Tape delay with wow/flutter wobble and tone damping"
    },
    {
        "id": 34,
        "name": "DecimatorDelay",
        "category": "delay",
        # Mix=100%, Time=40, Downsample=0, FactorL=1(4), FactorR=1(4), BitReduce=24, Cutoff=100, Res=10, Type=LP(0), FeedL=30, FeedR=30, Decimate=POST(1)
        "params": [100, 40, 0, 4, 4, 24, 100, 10, 0, 30, 30, 1],
        "description": "Decimator delay with filter in feedback path"
    }
]

# Configuración de pruebas para el Lote 2 (Híbridos y Reverbs Clave)
BATCH_2_FX: List[Dict] = [
    {
        "id": 12,
        "name": "ModDlyRev",
        "category": "hybrid",
        # Time=30, Factor=1(0), Feedback=35, FeedHC=100, Depth=20, Speed=20, Mode=SER(1), RType=HALL(2), Decay=50, Damping=50, Balance=0, Mix=100%
        "params": [30, 0, 35, 100, 20, 20, 1, 2, 50, 50, 50, 100],
        "description": "Modulated Delay + Reverb in Serial Mode"
    },
    {
        "id": 23,
        "name": "FlangVerb",
        "category": "hybrid",
        "params": [50, 20, 30, 25, 30, 20, 15, 40, 30, 50, 20, 100],
        "description": "Flanger cross-coupled with Reverb"
    },
    {
        "id": 24,
        "name": "ChorusVerb",
        "category": "hybrid",
        "params": [45, 20, 35, 30, 25, 25, 15, 40, 40, 50, 20, 100],
        "description": "Stereo Chorus + Reverb tank"
    },
    {
        "id": 25,
        "name": "DelayVerb",
        "category": "hybrid",
        # Time=35, Pattern=1(6), FeedHC=100, Feedback=30, XFeed=20, Balance=0, PreDelay=10, Decay=50, Size=50, Damping=50, LoCut=10, Mix=100%
        "params": [35, 6, 100, 30, 20, 50, 10, 50, 50, 50, 10, 100],
        "description": "Stereo Delay feeding a Reverb tank"
    },
    {
        "id": 1,
        "name": "HallReverb",
        "category": "reverb",
        # PreDelay=10, Decay=50, Size=60, Damping=30, Diffusion=40, Mix=100%, LoCut=10, HiCut=50, ModSpeed=20, ModDepth=20
        "params": [10, 50, 60, 30, 40, 100, 10, 50, 20, 20, 25, 10],
        "description": "TC Electronic Concert Hall Reverb"
    },
    {
        "id": 2,
        "name": "PlateReverb",
        "category": "reverb",
        "params": [30, 50, 55, 20, 30, 100, 10, 45, 30, 30, 20, 5],
        "description": "Classic Studio Plate Reverb"
    },
    {
        "id": 22,
        "name": "tcDeepVerb",
        "category": "reverb",
        # Preset=3 (Hall), Decay=50, Tone=50, PreDelay=15, Mix=100%
        "params": [3, 50, 50, 15, 100, 0, 0, 0, 0, 0, 0, 0],
        "description": "TC Electronic tcDeepVerb Multi-Algorithm"
    }
]

# Configuración de pruebas para el Lote 3: Modulaciones y Filtros Resonantes (Estrategias B y C)
BATCH_3_FX: List[Dict] = [
    {
        "id": 10,
        "name": "StereoChorus",
        "category": "modulation",
        # Speed=30, WidthL=50, WidthR=50, DelayL=20, DelayR=20, Phase=90, Wave=0(Tri), Mix=100%
        "params": [30, 50, 50, 20, 20, 90, 0, 0, 0, 0, 0, 100],
        "description": "Stereo Chorus multi-phase LFO modulation",
        "hold_s": 1.2,
        "tail_s": 0.4
    },
    {
        "id": 11,
        "name": "Flanger",
        "category": "modulation",
        # Speed=25, WidthL=60, WidthR=60, DelayL=10, DelayR=10, Feedback=40, Wave=0, Mix=100%
        "params": [25, 60, 60, 10, 10, 40, 0, 0, 0, 0, 0, 100],
        "description": "Stereo Flanger with resonance comb filtering",
        "hold_s": 1.2,
        "tail_s": 0.4
    },
    {
        "id": 9,
        "name": "Phaser",
        "category": "modulation",
        # Stages=4, Speed=30, Depth=70, Reso=40, Base=50, Mix=100%
        "params": [4, 30, 70, 40, 50, 0, 0, 0, 0, 0, 0, 100],
        "description": "Multi-stage analog phaser sweeping all-pass poles",
        "hold_s": 1.2,
        "tail_s": 0.4
    },
    {
        "id": 8,
        "name": "MoodFilter",
        "category": "filter",
        # Cutoff=60, Reso=50, Drive=40, LFORate=30, LFODepth=40, Type=LP(0), Mix=100%
        "params": [60, 50, 40, 30, 40, 0, 0, 0, 0, 0, 0, 100],
        "description": "Non-linear Moog-style ladder filter with drive",
        "hold_s": 1.0,
        "tail_s": 0.5
    },
    {
        "id": 16,
        "name": "RotarySpeaker",
        "category": "modulation",
        # Speed=FAST(1), Horn=50, Drum=50, Distance=40, Mix=100%
        "params": [1, 50, 50, 40, 0, 0, 0, 0, 0, 0, 0, 100],
        "description": "Leslie Rotary Speaker Doppler emulation",
        "hold_s": 1.2,
        "tail_s": 0.4
    },
    {
        "id": 20,
        "name": "AutoPan",
        "category": "modulation",
        # Rate=35, Depth=100, Wave=0(Sine), Mix=100%
        "params": [35, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 100],
        "description": "Stereo AutoPan LFO routing",
        "hold_s": 1.2,
        "tail_s": 0.4
    },
    {
        "id": 17,
        "name": "ChorusD",
        "category": "modulation",
        # Mode=2, Mix=100%
        "params": [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 100],
        "description": "Roland Dimension D spatial bucket-brigade chorus",
        "hold_s": 1.2,
        "tail_s": 0.4
    }
]

# Configuración de pruebas para el Lote 4: Dinámica, Pitch & Distorsión (Estrategias B y C)
BATCH_4_FX: List[Dict] = [
    {
        "id": 7,
        "name": "RackAmp",
        "category": "distortion",
        # PreAmp=30, Drive=40, Punch=25, Crunch=20, Cabinet=1(4x12), Low=20, High=20, Mix=100%
        "params": [30, 40, 25, 20, 1, 20, 20, 0, 0, 0, 0, 100],
        "description": "Guitar amp & cabinet non-linear saturation",
        "hold_s": 0.8,
        "tail_s": 0.4
    },
    {
        "id": 32,
        "name": "MultiBandDist",
        "category": "distortion",
        # LowDrive=35, MidDrive=40, HighDrive=25, LowLevel=50, MidLevel=50, HighLevel=50, Mix=100%
        "params": [35, 40, 25, 50, 50, 50, 0, 0, 0, 0, 0, 100],
        "description": "Tri-band split saturation with drive per band",
        "hold_s": 0.8,
        "tail_s": 0.4
    },
    {
        "id": 31,
        "name": "FairComp",
        "category": "dynamics",
        # Threshold=40, Ratio=4(4:1), Attack=20, Release=40, Makeup=20, Mix=100%
        "params": [40, 4, 20, 40, 20, 0, 0, 0, 0, 0, 0, 100],
        "description": "Fairchild tube compressor emulation",
        "hold_s": 1.0,
        "tail_s": 0.6
    },
    {
        "id": 33,
        "name": "NoiseGate",
        "category": "dynamics",
        # Threshold=30, Attack=5, Hold=20, Release=30, Range=100
        "params": [30, 5, 20, 30, 100, 0, 0, 0, 0, 0, 0, 100],
        "description": "Studio Noise Gate dynamics processor",
        "hold_s": 0.5,
        "tail_s": 1.0
    },
    {
        "id": 29,
        "name": "DualPitch",
        "category": "pitch",
        # SemiA=+7(7), SemiB=-5(5), DetuneA=5, DetuneB=-5, DelayA=20, DelayB=30, Mix=100%
        "params": [7, 5, 5, 5, 20, 30, 0, 0, 0, 0, 0, 100],
        "description": "Dual Pitch Shifter with harmonic intervals",
        "hold_s": 1.0,
        "tail_s": 0.5
    },
    {
        "id": 35,
        "name": "VintagePitch",
        "category": "pitch",
        # Pitch=+12, Fine=0, Delay=20, Feedback=25, Mix=100%
        "params": [12, 0, 20, 25, 0, 0, 0, 0, 0, 0, 0, 100],
        "description": "Vintage granular pitch shifter with feedback",
        "hold_s": 1.0,
        "tail_s": 0.5
    },
    {
        "id": 30,
        "name": "MidasEQ",
        "category": "eq",
        # LowGain=25(0dB), LowFreq=50, Mid1Gain=25(0dB), Mid1Freq=50, Mid1Q=30, Mid2Gain=25(0dB), HiGain=25(0dB), Mix=100%
        "params": [25, 50, 25, 50, 30, 25, 50, 30, 25, 80, 0, 100],
        "description": "4-Band Parametric Midas Console Equalizer",
        "hold_s": 0.8,
        "tail_s": 0.4
    }
]


def ensure_clone_scratch_dir():
    os.makedirs(CLONE_SCRATCH_DIR, exist_ok=True)


def build_impulse_patch(base_patch: bytearray, fx_id: int, fx_params: List[int]) -> bytearray:
    """Construye un parche de impulso: nota sostenida de 60ms con VCA completo y corte de release."""
    p = create_stripped_patch(base_patch, cutoff=245)
    # VCA claro y audible: ataque instantáneo, sostenido durante la nota, caída rápida para aislar ecos
    p[53] = 0    # Attack = 0
    p[54] = 0    # Decay = 0
    p[55] = 255  # Sustain = 100%
    p[56] = 5    # Release muy rápido (~25ms) tras Note-Off

    p[165] = 0        # Routing = 0 (Series)
    p[166] = fx_id    # FX1 type (13, 14, 15, 21, 34)

    for i in range(12):
        val = fx_params[i] if i < len(fx_params) else 0
        p[167 + i] = val

    # Slots 2, 3 y 4 en Bypass
    p[179] = 0
    p[192] = 0
    p[205] = 0

    # Ganancias en 0 dB unity (100 en escala 0..150 de DeepMind)
    p[218] = 100
    p[219] = 100
    p[220] = 100
    p[221] = 100
    p[222] = 0        # fx_mode = 0 (Insert)
    return p


def detect_echo_peaks(sig: np.ndarray, sr: int, min_distance_ms: float = 25.0, prominence_ratio: float = 0.08) -> List[Dict]:
    """Detecta los tiempos y amplitudes de los ecos sucesivos en la señal de audio."""
    env = np.abs(sig)
    # Suavizado ligero para no picar ruido de alta frecuencia
    win_len = max(3, int(0.002 * sr))
    kernel = np.ones(win_len) / win_len
    smoothed = np.convolve(env, kernel, mode="same")

    max_val = np.max(smoothed) if len(smoothed) > 0 else 0.0
    if max_val < 1e-4:
        return []

    threshold = max_val * prominence_ratio
    min_dist_samples = int(min_distance_ms * sr / 1000.0)

    peaks: List[Dict] = []
    last_idx = -min_dist_samples

    for i in range(1, len(smoothed) - 1):
        if smoothed[i] > threshold and smoothed[i] >= smoothed[i - 1] and smoothed[i] >= smoothed[i + 1]:
            if i - last_idx >= min_dist_samples:
                time_ms = round(float(i * 1000.0 / sr), 2)
                amp = round(float(smoothed[i]), 5)
                peaks.append({"sample": i, "time_ms": time_ms, "amplitude": amp})
                last_idx = i

    return peaks


def analyze_delay_response(audio_stereo: np.ndarray, sr: int) -> Dict:
    """Extrae las métricas analíticas de respuesta al impulso de un delay."""
    if audio_stereo.ndim == 2 and audio_stereo.shape[1] >= 2:
        left = audio_stereo[:, 0]
        right = audio_stereo[:, 1]
    else:
        left = audio_stereo.flatten()
        right = left

    peaks_l = detect_echo_peaks(left, sr)
    peaks_r = detect_echo_peaks(right, sr)

    # Identificar el primer tap significativo (excluyendo el impulso directo inicial si existiera)
    first_tap_l = peaks_l[1]["time_ms"] if len(peaks_l) > 1 else (peaks_l[0]["time_ms"] if peaks_l else 0.0)
    first_tap_r = peaks_r[1]["time_ms"] if len(peaks_r) > 1 else (peaks_r[0]["time_ms"] if peaks_r else 0.0)

    # Energía RMS global y ancho estéreo
    rms_l = float(np.sqrt(np.mean(left ** 2))) if len(left) > 0 else 0.0
    rms_r = float(np.sqrt(np.mean(right ** 2))) if len(right) > 0 else 0.0
    total_rms = float(np.sqrt(0.5 * (rms_l ** 2 + rms_r ** 2)))

    mid_e = float(np.mean((0.5 * (left + right)) ** 2))
    side_e = float(np.mean((0.5 * (left - right)) ** 2))
    stereo_width = float(side_e / max(mid_e + side_e, 1e-12))

    return {
        "total_rms": round(total_rms, 5),
        "rms_l": round(rms_l, 5),
        "rms_r": round(rms_r, 5),
        "stereo_width": round(stereo_width, 4),
        "peak_count_l": len(peaks_l),
        "peak_count_r": len(peaks_r),
        "first_tap_ms_l": first_tap_l,
        "first_tap_ms_r": first_tap_r,
        "peaks_l": peaks_l[:8],  # Primeros 8 picos
        "peaks_r": peaks_r[:8],
    }


def analyze_modulation_response(audio_stereo: np.ndarray, sr: int) -> Dict:
    """Analiza modulación estéreo (LFO, ancho espacial, correlación y frecuencia de barrido)."""
    if audio_stereo.ndim == 1:
        audio_stereo = np.column_stack([audio_stereo, audio_stereo])

    left = audio_stereo[:, 0].astype(np.float64)
    right = audio_stereo[:, 1].astype(np.float64)

    rms_l = float(np.sqrt(np.mean(left**2)))
    rms_r = float(np.sqrt(np.mean(right**2)))
    peak_l = float(np.max(np.abs(left)))
    peak_r = float(np.max(np.abs(right)))

    # Correlación estéreo e índice de descorrelación (Stereo Width)
    dot = np.sum(left * right)
    denom = np.sqrt(np.sum(left**2) * np.sum(right**2)) + 1e-12
    corr = float(dot / denom)
    stereo_width = float(np.clip(1.0 - corr, 0.0, 2.0))

    # Estimación de tasa de modulación (LFO rate) mediante envolvente y FFT
    diff = left - right
    env_mod = np.abs(diff)
    env_mod -= np.mean(env_mod)
    fft_mod = np.abs(np.fft.rfft(env_mod))
    freqs = np.fft.rfftfreq(len(env_mod), d=1.0 / sr)
    # Buscar pico entre 0.2 Hz y 15.0 Hz (rango típico de modulación)
    mask = (freqs >= 0.2) & (freqs <= 15.0)
    if np.any(mask):
        peak_idx = np.argmax(fft_mod[mask])
        lfo_rate_hz = float(freqs[mask][peak_idx])
    else:
        lfo_rate_hz = 0.0

    return {
        "rms_l": round(rms_l, 4),
        "rms_r": round(rms_r, 4),
        "peak_l": round(peak_l, 4),
        "peak_r": round(peak_r, 4),
        "correlation": round(corr, 3),
        "stereo_width": round(stereo_width, 3),
        "lfo_rate_hz": round(lfo_rate_hz, 2),
    }


def main():
    parser = argparse.ArgumentParser(description="Laboratorio Metrológico de Clonación de Efectos DeepMind 12")
    parser.add_argument("--batch", type=int, default=1, choices=[1, 2, 3, 4],
                        help="Lote de efectos a probar: 1=Delays, 2=Híbridos/Reverbs, 3=Modulaciones/Filtros, 4=Dinámica/Pitch/Distorsión")
    parser.add_argument("--fx", type=str, default="all",
                        help="ID de efecto específico (ej: 10, 11, 7, 31) o 'all'")
    parser.add_argument("--sr", type=int, default=44100)
    args = parser.parse_args()

    ensure_clone_scratch_dir()
    dev = DeepMindDevice()
    dev._find_audio_device(dev.audio_device_match)

    if not dev.is_connected() or dev.audio_device_index is None:
        print("[ERROR] DeepMind 12 o AudioBox USB no conectados.")
        return 1

    base_patch = dev.fetch_edit_buffer()
    if base_patch is None:
        print("[ERROR] No se pudo leer el Edit Buffer vía SysEx.")
        return 1

    if args.batch == 1:
        catalog = BATCH_1_FX
        batch_name = "LOTE 1: DELAYS Y MULTI-TAP"
    elif args.batch == 2:
        catalog = BATCH_2_FX
        batch_name = "LOTE 2: HÍBRIDOS Y REVERBS CLAVE"
    elif args.batch == 3:
        catalog = BATCH_3_FX
        batch_name = "LOTE 3: MODULACIONES Y FILTROS RESONANTES"
    else:
        catalog = BATCH_4_FX
        batch_name = "LOTE 4: DINÁMICA, PITCH Y DISTORSIÓN NO LINEAL"

    if args.fx.strip().lower() == "all":
        target_list = catalog
    else:
        target_ids = [int(x.strip()) for x in args.fx.split(",") if x.strip()]
        target_list = [fx for fx in catalog if fx["id"] in target_ids]

    print("\n" + "=" * 80)
    print(f" {batch_name} (ESTRATEGIAS A/B/C)")
    print(f" Efectos seleccionados: {[fx['name'] for fx in target_list]}")
    print("=" * 80)

    rows: List[Dict] = []
    try:
        dev.reset_controllers()
        time.sleep(0.10)

        for fx_info in target_list:
            fx_id = fx_info["id"]
            fx_name = fx_info["name"]
            fx_params = fx_info["params"]
            hold_s = fx_info.get("hold_s", 0.08)
            tail_s = fx_info.get("tail_s", 1.92)

            print(f"\n>>> Excitando FX {fx_id} ({fx_name}) [Hold={hold_s:.2f}s, Tail={tail_s:.2f}s]...")
            p = build_impulse_patch(base_patch, fx_id, fx_params)
            dev.send_edit_buffer(p)
            time.sleep(0.25)

            # Grabación Hardware
            hw_audio = dev.play_and_record(note=60, velocity=115, hold_sec=hold_s, tail_sec=tail_s, sample_rate=args.sr)

            # Guardar WAV hardware
            hw_wav_path = os.path.join(CLONE_SCRATCH_DIR, f"hw_batch{args.batch}_fx_{fx_id:02d}_{fx_name}.wav")
            sf.write(hw_wav_path, hw_audio, args.sr)

            # Render Software C++
            bin_path = os.path.join(CLONE_SCRATCH_DIR, f"patch_batch{args.batch}_fx_{fx_id:02d}_{fx_name}.bin")
            with open(bin_path, "wb") as f:
                f.write(p)
            sw_base = os.path.join(CLONE_SCRATCH_DIR, f"sw_batch{args.batch}_fx_{fx_id:02d}_{fx_name}")
            render_software(bin_path, note=60, vel=100, hold=hold_s, tail=tail_s, sr=args.sr, out_base=sw_base)
            sw_audio, _ = sf.read(sw_base + ".wav")

            # Alinear pre-roll (50ms en hardware)
            pre_samples = int(0.05 * args.sr)
            pre_zeros = np.zeros((pre_samples, sw_audio.shape[1]), dtype=np.float32) if sw_audio.ndim == 2 else np.zeros(pre_samples, dtype=np.float32)
            sw_padded = np.concatenate([pre_zeros, sw_audio], axis=0)

            if args.batch in (1, 2):
                hw_metrics = analyze_delay_response(hw_audio, args.sr)
                sw_metrics = analyze_delay_response(sw_padded, args.sr)

                delta_first_tap_l = round(hw_metrics["first_tap_ms_l"] - sw_metrics["first_tap_ms_l"], 2)
                delta_first_tap_r = round(hw_metrics["first_tap_ms_r"] - sw_metrics["first_tap_r"], 2) if "first_tap_r" in sw_metrics else round(hw_metrics["first_tap_ms_r"] - sw_metrics["first_tap_ms_r"], 2)

                print(f"    HW: 1er Tap L={hw_metrics['first_tap_ms_l']:6.1f}ms, R={hw_metrics['first_tap_ms_r']:6.1f}ms | Anchura={hw_metrics['stereo_width']:.3f} | Picos L/R={hw_metrics['peak_count_l']}/{hw_metrics['peak_count_r']}")
                print(f"    SW: 1er Tap L={sw_metrics['first_tap_ms_l']:6.1f}ms, R={sw_metrics['first_tap_ms_r']:6.1f}ms | Anchura={sw_metrics['stereo_width']:.3f} | Picos L/R={sw_metrics['peak_count_l']}/{sw_metrics['peak_count_r']}")
                print(f"    --> Delta Tiempo 1er Tap (HW - SW): L={delta_first_tap_l:+6.1f}ms, R={delta_first_tap_r:+6.1f}ms")
            else:
                # Métricas de modulación / dinámica (Lotes 3 y 4)
                hw_metrics = analyze_modulation_response(hw_audio, args.sr)
                sw_metrics = analyze_modulation_response(sw_padded, args.sr)

                delta_width = round(hw_metrics["stereo_width"] - sw_metrics["stereo_width"], 3)
                delta_lfo = round(hw_metrics["lfo_rate_hz"] - sw_metrics["lfo_rate_hz"], 2)

                print(f"    HW: RMS L/R={hw_metrics['rms_l']:.3f}/{hw_metrics['rms_r']:.3f} | Anchura={hw_metrics['stereo_width']:.3f} | LFO={hw_metrics['lfo_rate_hz']:.2f}Hz")
                print(f"    SW: RMS L/R={sw_metrics['rms_l']:.3f}/{sw_metrics['rms_r']:.3f} | Anchura={sw_metrics['stereo_width']:.3f} | LFO={sw_metrics['lfo_rate_hz']:.2f}Hz")
                print(f"    --> Delta Anchura Estéreo: {delta_width:+.3f} | Delta LFO Rate: {delta_lfo:+.2f}Hz")

            rows.append({
                "fx_id": fx_id,
                "fx_name": fx_name,
                "batch": args.batch,
                "timestamp_utc": datetime.now(timezone.utc).isoformat(),
                "hw_metrics": hw_metrics,
                "sw_metrics": sw_metrics,
            })

        out_json = os.path.join(CLONE_SCRATCH_DIR, f"batch{args.batch}_report.json")
        with open(out_json, "w", encoding="utf-8") as f:
            json.dump({"batch": args.batch, "batch_name": batch_name, "results": rows}, f, indent=2)

        print("\n" + "=" * 80)
        print(f"[OK] {batch_name} completado con éxito.")
        print(f"     Reporte JSON: {out_json}")
        print(f"     Audios WAV:   {CLONE_SCRATCH_DIR}")
        print("=" * 80)

    finally:
        dev.send_edit_buffer(base_patch)
        time.sleep(0.1)
        dev.close()

    return 0


if __name__ == "__main__":
    sys.exit(main() or 0)
