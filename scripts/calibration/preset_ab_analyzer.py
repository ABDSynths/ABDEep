#!/usr/bin/env python3
"""Forensic Point-to-Point Preset A/B Analyzer (Hardware DeepMind 12 vs ABDEep).

Performs phase-invariant, time-frequency point-to-point acoustical comparison
between physical hardware captures and offline C++ software renders:
  1. Anchor-calibrated gain & transient peak accuracy (removes audio interface offset).
  2. Noise-floor-aware dynamic clamping & spectral noise subtraction.
  3. Sub-frame envelope trajectory alignment & point-to-point ADSR envelope curve diff (10 ms grid).
  4. Point-to-point filter/brightness trajectory C(t) in octaves (25 ms STFT grid).
  5. 1/3-octave ISO 25-band & 6-macro-band normalized spectral color comparison.
  6. Fundamental pitch (f0) tracking accuracy in cents & stereo Mid/Side width comparison.
  7. Automated statistical correlation of acoustic errors against 242-byte SysEx parameters.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, asdict
from typing import Dict, List, Optional, Tuple, Any

import numpy as np


ISO_THIRD_OCTAVE_CENTERS_HZ = [
    50.0, 63.0, 80.0, 100.0, 125.0, 160.0, 200.0, 250.0, 315.0,
    400.0, 500.0, 630.0, 800.0, 1000.0, 1250.0, 1600.0, 2000.0,
    2500.0, 3150.0, 4000.0, 5000.0, 6300.0, 8000.0, 10000.0, 12500.0,
]

VOICE_MODE_NAMES = {
    0: "Poly",
    1: "Unison2",
    2: "Unison3",
    3: "Unison4",
    4: "Unison6",
    5: "Unison12",
    6: "Mono",
    7: "Mono2",
    8: "Mono3",
    9: "Mono4",
    10: "Mono6",
    11: "Poly6",
    12: "Poly8",
}


def db_from_amp(x: float, floor_db: float = -120.0) -> float:
    if x <= 0.0 or not math.isfinite(x):
        return floor_db
    return max(floor_db, 20.0 * math.log10(x))


def db_from_power(p: float, floor_db: float = -120.0) -> float:
    if p <= 0.0 or not math.isfinite(p):
        return floor_db
    return max(floor_db, 10.0 * math.log10(p))


def ensure_stereo(audio: np.ndarray) -> np.ndarray:
    arr = np.asarray(audio, dtype=np.float64)
    if arr.ndim == 1:
        arr = np.column_stack([arr, arr])
    elif arr.shape[1] == 1:
        arr = np.column_stack([arr[:, 0], arr[:, 0]])
    else:
        arr = arr[:, :2].copy()
    # Remove DC per channel
    if len(arr) > 0:
        arr[:, 0] -= np.mean(arr[:, 0])
        arr[:, 1] -= np.mean(arr[:, 1])
    return arr


@dataclass
class AnchorCalibration:
    """Hardware-to-Software analog interface calibration measured on INIT SAW TEST."""
    gain_offset_L_db: float       # hw_rms_L_db - sw_rms_L_db
    gain_offset_R_db: float       # hw_rms_R_db - sw_rms_R_db
    gain_offset_energy_db: float  # overall energy offset (hw - sw)
    noise_floor_L_db: float       # raw ADC noise floor on L
    noise_floor_R_db: float       # raw ADC noise floor on R
    calibrated_floor_db: float    # effective noise floor in software-referenced dBFS
    stereo_active: bool           # True if both L and R inputs carry hardware audio
    active_single_channel: int    # 0 or 1 when stereo_active is False, else -1
    sw_anchor_rms_db: float
    hw_anchor_rms_db: float

    def to_dict(self) -> Dict[str, Any]:
        return {k: (round(v, 3) if isinstance(v, float) else v) for k, v in asdict(self).items()}


@dataclass
class PointToPointResult:
    preset_id: str
    preset_name: str
    note: int
    velocity: int
    hold_sec: float
    tail_sec: float
    status: str                  # "pass", "warn", "fail", "silent"
    parity_score: float          # 0..100 composite perceptual parity

    # Calibrated gain (HW calibrated minus SW: >0 means HW louder, <0 means SW louder)
    rel_rms_err_db: float
    rel_peak_err_db: float
    sw_rms_db: float
    hw_cal_rms_db: float

    # Alignment
    hw_onset_ms: float
    sw_onset_ms: float
    lag_ms: float

    # Point-to-point Amplitude Envelope E(t) (10 ms frames)
    env_shape_corr: float        # -100..+100 % (Pearson correlation * 100)
    env_shape_mae_db: float      # mean absolute shape diff in dB
    attack_err_db: float         # early transient diff (HW_cal - SW, mean-centered)
    sustain_drop_hw_db: float    # peak-to-end-of-hold drop in HW
    sustain_drop_sw_db: float    # peak-to-end-of-hold drop in SW
    sustain_drop_err_db: float   # HW drop - SW drop
    release_err_db: float        # post-note-off tail level diff (HW - SW relative to release start)

    # Point-to-point Filter / Brightness Trajectory C(t) (25 ms frames)
    hw_cent_attack_hz: float
    sw_cent_attack_hz: float
    cent_attack_oct_err: float   # log2(HW / SW) in attack
    hw_cent_sustain_hz: float
    sw_cent_sustain_hz: float
    cent_sustain_oct_err: float  # log2(HW / SW) in sustain
    cent_sweep_hw_oct: float     # log2(attack / sustain) in HW
    cent_sweep_sw_oct: float     # log2(attack / sustain) in SW
    cent_sweep_err_oct: float    # HW sweep - SW sweep
    cent_traj_corr: float        # -1..+1 trajectory correlation

    # Point-to-point Spectral Profile (25 ISO 1/3-octave bands + 6 macro bands, gain-normalized)
    spec_third_oct_mae_db: float
    spec_profile_corr: float     # 0..100 %
    sub_err_db: float            # 20..80 Hz
    bass_err_db: float           # 80..250 Hz
    lowmid_err_db: float         # 250..800 Hz
    mid_err_db: float            # 800..2500 Hz
    himid_err_db: float          # 2500..6000 Hz
    high_err_db: float           # 6000..14000 Hz

    # Fundamental Pitch & Stereo
    hw_f0_hz: float
    sw_f0_hz: float
    pitch_err_cents: float       # error final (plegado solo si el plegado se validó)
    pitch_raw_err_cents: float   # error crudo del tracker, sin plegar
    pitch_octave_shift: int      # octavas descontadas por un plegado validado
    pitch_octave_validated: bool # el plegado tiene respaldo espectral y de rango
    pitch_confident: bool
    width_err_db: float          # Side/Mid ratio diff (HW - SW)
    pan_err: float               # L/R balance diff (-1..+1)

    tags: List[str]

    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        for k, v in d.items():
            if isinstance(v, float):
                d[k] = round(v, 3)
        return d


def calibrate_anchor_from_pair(
    sw_audio: np.ndarray,
    hw_audio: np.ndarray,
    sr: int = 44100,
    pre_roll_sec: float = 0.22,
    hold_sec: float = 1.0,
) -> AnchorCalibration:
    """Computes analog interface L/R gain offsets and noise floor from INIT SAW TEST."""
    sw = ensure_stereo(sw_audio)
    hw = ensure_stereo(hw_audio)

    # Skip first 80ms of Windows MME/DirectSound stream-open transient when measuring noise floor
    skip_n = min(len(hw) // 4, int(sr * 0.08))
    pre_n = max(skip_n + 256, int(sr * (pre_roll_sec - 0.02)))
    pre_n = min(len(hw), pre_n)
    noise_L = float(np.sqrt(np.mean(hw[skip_n:pre_n, 0] ** 2) + 1e-18))
    noise_R = float(np.sqrt(np.mean(hw[skip_n:pre_n, 1] ** 2) + 1e-18))
    noise_L_db = db_from_amp(noise_L)
    noise_R_db = db_from_amp(noise_R)

    # Measure steady-state sustain window (skip first 150ms after pre_roll, take 600ms)
    hw_s0 = int((pre_roll_sec + 0.15) * sr)
    hw_s1 = min(len(hw), int((pre_roll_sec + min(hold_sec - 0.05, 0.85)) * sr))
    sw_s0 = int(0.15 * sr)
    sw_s1 = min(len(sw), int(min(hold_sec - 0.05, 0.85) * sr))

    hw_rms_L = float(np.sqrt(np.mean(hw[hw_s0:hw_s1, 0] ** 2) + 1e-18))
    hw_rms_R = float(np.sqrt(np.mean(hw[hw_s0:hw_s1, 1] ** 2) + 1e-18))
    sw_rms_L = float(np.sqrt(np.mean(sw[sw_s0:sw_s1, 0] ** 2) + 1e-18))
    sw_rms_R = float(np.sqrt(np.mean(sw[sw_s0:sw_s1, 1] ** 2) + 1e-18))

    hw_L_db = db_from_amp(hw_rms_L)
    hw_R_db = db_from_amp(hw_rms_R)
    sw_L_db = db_from_amp(sw_rms_L)
    sw_R_db = db_from_amp(sw_rms_R)

    snr_L = hw_L_db - noise_L_db
    snr_R = hw_R_db - noise_R_db

    has_L = snr_L > 18.0 and hw_L_db > -65.0
    has_R = snr_R > 18.0 and hw_R_db > -65.0

    if has_L and has_R:
        stereo_active = True
        single_ch = -1
        off_L = hw_L_db - sw_L_db
        off_R = hw_R_db - sw_R_db
        hw_e_db = db_from_power(0.5 * (hw_rms_L ** 2 + hw_rms_R ** 2))
        sw_e_db = db_from_power(0.5 * (sw_rms_L ** 2 + sw_rms_R ** 2))
        off_e = hw_e_db - sw_e_db
        cal_floor = max(noise_L_db - off_L, noise_R_db - off_R)
    elif has_L:
        stereo_active = False
        single_ch = 0
        off_L = hw_L_db - sw_L_db
        off_R = off_L
        off_e = off_L
        hw_e_db = hw_L_db
        sw_e_db = sw_L_db
        cal_floor = noise_L_db - off_L
    elif has_R:
        stereo_active = False
        single_ch = 1
        off_R = hw_R_db - sw_R_db
        off_L = off_R
        off_e = off_R
        hw_e_db = hw_R_db
        sw_e_db = sw_R_db
        cal_floor = noise_R_db - off_R
    else:
        # Fallback if hardware volume is turned down
        stereo_active = True
        single_ch = -1
        off_L = 0.0
        off_R = 0.0
        off_e = 0.0
        hw_e_db = max(hw_L_db, hw_R_db)
        sw_e_db = max(sw_L_db, sw_R_db)
        cal_floor = -65.0

    return AnchorCalibration(
        gain_offset_L_db=off_L,
        gain_offset_R_db=off_R,
        gain_offset_energy_db=off_e,
        noise_floor_L_db=noise_L_db,
        noise_floor_R_db=noise_R_db,
        calibrated_floor_db=cal_floor,
        stereo_active=stereo_active,
        active_single_channel=single_ch,
        sw_anchor_rms_db=sw_e_db,
        hw_anchor_rms_db=hw_e_db,
    )


def _frame_rms_db(power_sig: np.ndarray, sr: int, hop_sec: float = 0.010, win_sec: float = 0.020) -> np.ndarray:
    """Computes smooth RMS power envelope in dB on a regular time grid."""
    hop = max(1, int(round(sr * hop_sec)))
    win = max(hop, int(round(sr * win_sec)))
    n = len(power_sig)
    if n < win:
        return np.array([db_from_power(float(np.mean(power_sig))) if n > 0 else -120.0])
    # Cumulative sum for O(N) exact window averages
    csum = np.concatenate([[0.0], np.cumsum(power_sig)])
    starts = np.arange(0, n - win + 1, hop)
    means = (csum[starts + win] - csum[starts]) / float(win)
    return 10.0 * np.log10(np.maximum(means, 1e-12))


def _detect_onset_sample(power_sig: np.ndarray, sr: int, noise_power: float) -> int:
    """Detects physical onset using adaptive threshold above noise floor + peak fraction."""
    win = max(32, int(sr * 0.004))  # 4 ms smoothing
    if len(power_sig) < win:
        return 0
    csum = np.concatenate([[0.0], np.cumsum(power_sig)])
    smooth_p = (csum[win:] - csum[:-win]) / float(win)
    max_p = float(np.max(smooth_p)) if len(smooth_p) else 0.0
    if max_p <= noise_power * 4.0 or max_p < 1e-10:
        return -1
    # Threshold: max of (noise_floor + 12 dB) and (peak - 32 dB)
    thresh = max(noise_power * 16.0, max_p * 0.00063)
    idx = np.flatnonzero(smooth_p >= thresh)
    return int(idx[0]) if idx.size > 0 else -1


def _refine_envelope_lag_frames(
    sw_env_db: np.ndarray,
    hw_env_db: np.ndarray,
    coarse_lag_frames: int,
    max_refine_frames: int = 12,
    floor_db: float = -55.0,
) -> int:
    """Refines alignment lag on 10ms envelope curves (accurate even for slow pad attacks)."""
    sw_c = np.maximum(sw_env_db, floor_db) - floor_db
    hw_c = np.maximum(hw_env_db, floor_db) - floor_db
    best_lag = coarse_lag_frames
    best_score = -1e9

    for delta in range(-max_refine_frames, max_refine_frames + 1):
        lag = coarse_lag_frames + delta
        if lag >= 0:
            if lag >= len(hw_c):
                continue
            h_seg = hw_c[lag:]
            s_seg = sw_c[: len(h_seg)]
            h_seg = h_seg[: len(s_seg)]
        else:
            if -lag >= len(sw_c):
                continue
            s_seg = sw_c[-lag:]
            h_seg = hw_c[: len(s_seg)]
            s_seg = s_seg[: len(h_seg)]
        if len(s_seg) < 10:
            continue
        ns = np.linalg.norm(s_seg)
        nh = np.linalg.norm(h_seg)
        if ns < 1e-6 or nh < 1e-6:
            continue
        score = float(np.dot(s_seg, h_seg) / (ns * nh))
        if score > best_score:
            best_score = score
            best_lag = lag

    return best_lag


def _stft_centroid_trajectory(
    stereo: np.ndarray,
    power_sig: np.ndarray,
    sr: int,
    noise_power: float,
    hop_sec: float = 0.025,
    nfft: int = 2048,
) -> Tuple[np.ndarray, np.ndarray]:
    """Computes frame-by-frame stereo-power spectral centroid (Hz) and validity mask."""
    hop = max(1, int(round(sr * hop_sec)))
    if len(stereo) < nfft:
        return np.array([]), np.array([], dtype=bool)

    win = np.hanning(nfft)
    freqs = np.fft.rfftfreq(nfft, 1.0 / sr)
    band_mask = (freqs >= 35.0) & (freqs <= 15500.0)
    f_band = freqs[band_mask]

    starts = np.arange(0, len(stereo) - nfft + 1, hop)
    cents = np.zeros(len(starts), dtype=np.float64)
    valid = np.zeros(len(starts), dtype=bool)

    for idx, st in enumerate(starts):
        frame_p = float(np.mean(power_sig[st : st + nfft]))
        if frame_p < max(noise_power * 10.0, 1e-9):
            continue
        spec_L = np.abs(np.fft.rfft(stereo[st : st + nfft, 0] * win)) ** 2
        spec_R = np.abs(np.fft.rfft(stereo[st : st + nfft, 1] * win)) ** 2
        spec = 0.5 * (spec_L + spec_R)
        p_band = spec[band_mask]
        tot = float(np.sum(p_band))
        if tot > 1e-12:
            cents[idx] = float(np.sum(f_band * p_band) / tot)
            valid[idx] = True

    return cents, valid


def _welch_psd_subtracted(
    stereo: np.ndarray,
    noise_seg_st: Optional[np.ndarray],
    sr: int,
    nfft: int = 4096,
) -> Tuple[np.ndarray, np.ndarray]:
    """Computes stereo-power Welch PSD (0.5*(|L|^2 + |R|^2)) with spectral noise subtraction."""
    freqs = np.fft.rfftfreq(nfft, 1.0 / sr)
    if len(stereo) < nfft:
        if len(stereo) == 0:
            return freqs, np.zeros_like(freqs)
        w_short = np.hanning(len(stereo))
        pad_L = np.zeros(nfft, dtype=np.float64)
        pad_R = np.zeros(nfft, dtype=np.float64)
        pad_L[: len(stereo)] = stereo[:, 0] * w_short
        pad_R[: len(stereo)] = stereo[:, 1] * w_short
        psd = 0.5 * (np.abs(np.fft.rfft(pad_L)) ** 2 + np.abs(np.fft.rfft(pad_R)) ** 2)
        return freqs, psd

    hop = nfft // 2
    win = np.hanning(nfft)
    acc = np.zeros(len(freqs), dtype=np.float64)
    cnt = 0
    for st in range(0, len(stereo) - nfft + 1, hop):
        sL = np.abs(np.fft.rfft(stereo[st : st + nfft, 0] * win)) ** 2
        sR = np.abs(np.fft.rfft(stereo[st : st + nfft, 1] * win)) ** 2
        acc += 0.5 * (sL + sR)
        cnt += 1
    psd = acc / max(1, cnt)

    if noise_seg_st is not None and len(noise_seg_st) >= 512:
        n_len = min(len(noise_seg_st), nfft)
        wn = np.hanning(n_len)
        nL = np.zeros(nfft, dtype=np.float64)
        nR = np.zeros(nfft, dtype=np.float64)
        nL[:n_len] = noise_seg_st[:n_len, 0] * wn
        nR[:n_len] = noise_seg_st[:n_len, 1] * wn
        scale = float(np.sum(win ** 2)) / max(1e-9, float(np.sum(wn ** 2)))
        noise_psd = 0.5 * (np.abs(np.fft.rfft(nL)) ** 2 + np.abs(np.fft.rfft(nR)) ** 2) * scale
        psd = np.maximum(psd - 1.15 * noise_psd, psd * 0.02)

    return freqs, psd


def _third_octave_profile_db(freqs: np.ndarray, psd: np.ndarray) -> np.ndarray:
    """Computes normalized 25-band 1/3-octave energy profile in dB (0 dB = total broadband energy)."""
    mask_all = (freqs >= 35.0) & (freqs <= 15000.0)
    tot_energy = float(np.sum(psd[mask_all])) + 1e-18
    factor = 2.0 ** (1.0 / 6.0)
    out = np.zeros(len(ISO_THIRD_OCTAVE_CENTERS_HZ), dtype=np.float64)
    for i, fc in enumerate(ISO_THIRD_OCTAVE_CENTERS_HZ):
        f_lo = fc / factor
        f_hi = fc * factor
        m = (freqs >= f_lo) & (freqs < f_hi)
        if np.any(m):
            e_rel = float(np.sum(psd[m])) / tot_energy
            out[i] = max(-55.0, 10.0 * math.log10(max(e_rel, 1e-9)))
        else:
            out[i] = -55.0
    return out


def _f0_from_segment(seg: np.ndarray, sr: int, min_lag: int, max_lag: int) -> Tuple[float, float]:
    """f0 (Hz) y confianza [0..1] de UN segmento, por autocorrelacion normalizada."""
    seg = seg - float(np.mean(seg))
    if float(np.sum(seg ** 2)) < 1e-10:
        return 0.0, 0.0
    win_n = len(seg)
    fft_len = 1 << (2 * win_n - 1).bit_length()
    spec = np.fft.rfft(seg, n=fft_len)
    acf = np.fft.irfft(spec * np.conj(spec), n=fft_len)[:win_n]
    acf /= (acf[0] + 1e-18)

    search = acf[min_lag : max_lag + 1]
    peak_val = float(np.max(search))
    if peak_val < 0.45:
        return 0.0, max(0.0, peak_val)

    # Primer pico que supere 0.88 del maximo (evita engancharse al subarmonico f0/2).
    thresh = 0.88 * peak_val
    chosen_rel = int(np.argmax(search))
    for i in range(1, len(search) - 1):
        if search[i] >= thresh and search[i] >= search[i - 1] and search[i] >= search[i + 1]:
            chosen_rel = i
            break

    lag = min_lag + chosen_rel
    # Validacion de octava intra-segmento: solo se baja al lag mitad si ese lag es
    # tambien un pico local (no basta con que la ACF siga alta cerca del lóbulo cero).
    for _ in range(2):
        half = lag // 2
        if (half >= min_lag
                and acf[half] >= 0.90 * acf[lag]
                and acf[half] >= acf[half - 1]
                and acf[half] >= acf[half + 1]):
            lag = half
        else:
            break

    # Interpolacion parabolica del pico de periodo.
    if 1 <= lag < win_n - 1:
        y0, y1, y2 = acf[lag - 1], acf[lag], acf[lag + 1]
        denom = (y0 - 2.0 * y1 + y2)
        if abs(denom) > 1e-12:
            shift = 0.5 * (y0 - y2) / denom
            shift = max(-0.5, min(0.5, shift))
            lag_f = lag + shift
        else:
            lag_f = float(lag)
    else:
        lag_f = float(lag)

    # Nunca reportar fuera del rango de busqueda (el shift parabolico puede salirse).
    lag_f = float(np.clip(lag_f, float(min_lag), float(max_lag)))
    # Estimación pegada al techo del buscador (lag mínimo): es lo típico de un
    # ataque o de ruido de banda ancha, no de un tono. Se descarta en vez de
    # reportar un f0 falso que luego habría que "plegar".
    if lag_f <= float(min_lag) + 1.0:
        return 0.0, 0.0
    return float(sr / lag_f), float(acf[lag])


def _estimate_f0_autocorr(mono: np.ndarray, sr: int, min_hz: float = 28.0, max_hz: float = 2200.0) -> Tuple[float, float]:
    """f0 y confianza de la toma: varias ventanas, gana la mas periodica.

    En notas cortas la ventana centrada sobre el inicio cae en el ataque, un
    transitorio de banda ancha que hunde la autocorrelacion en el primer lag y
    produce un f0 falso pegado al techo del buscador (~2.2 kHz). Se muestrean
    ataque, cuerpo y cola del sostenido y se conserva la estimacion con mayor
    periodicidad, que es la que corresponde al tono.
    """
    n = len(mono)
    win_n = min(n, int(sr * 0.35))
    if win_n < int(sr / min_hz) * 2:
        return 0.0, 0.0
    min_lag = max(2, int(sr / max_hz))
    max_lag = min(win_n - 2, int(sr / min_hz))
    if max_lag <= min_lag + 2:
        return 0.0, 0.0

    span = max(0, n - win_n)
    starts = sorted({int(round(f * span)) for f in (0.05, 0.25, 0.45, 0.65, 0.85, 1.0)})
    best_f0, best_conf = 0.0, 0.0
    for st in starts:
        f0, conf = _f0_from_segment(mono[st : st + win_n], sr, min_lag, max_lag)
        if conf > best_conf + 1e-9:
            best_f0, best_conf = f0, conf
    return best_f0, best_conf


def _band_energy_share(freqs: np.ndarray, psd: np.ndarray, hz: float, half_frac: float = 0.05) -> float:
    """Fracción de energía en ±half_frac alrededor de hz, relativa a la banda audible (35..15k)."""
    if hz <= 0.0:
        return 0.0
    lo, hi = hz * (1.0 - half_frac), hz * (1.0 + half_frac)
    band = (freqs >= lo) & (freqs <= hi)
    total = float(np.sum(psd[(freqs >= 35.0) & (freqs <= 15000.0)])) + 1e-18
    return float(np.sum(psd[band])) / total


def sanitize_preset_name(name) -> str:
    """Recorta el nombre en el primer byte nulo y elimina caracteres de control.

    El nombre de un patch DeepMind 12 se guarda en 16 bytes rellenados con NUL.
    Si esos NUL llegan a un CSV o a un Markdown, el fichero deja de ser texto
    valido (grep lo trata como binario y los parsers lo corrompen).
    """
    if name is None:
        return ""
    if isinstance(name, (bytes, bytearray)):
        text = bytes(name).split(b"\x00", 1)[0].decode("ascii", errors="replace")
    else:
        text = str(name).split("\x00", 1)[0]
    return "".join(ch for ch in text if ch >= " " and ch != "\x7f").strip()


def analyze_preset_pair(
    preset_id: str,
    preset_name: str,
    sw_audio: np.ndarray,
    hw_audio: np.ndarray,
    sr: int,
    note: int,
    velocity: int,
    hold_sec: float,
    tail_sec: float,
    pre_roll_sec: float,
    anchor: AnchorCalibration,
) -> PointToPointResult:
    """Runs full point-to-point time-frequency comparison on a single stimulus pair."""
    preset_name = sanitize_preset_name(preset_name)
    sw_st = ensure_stereo(sw_audio)
    hw_st_raw = ensure_stereo(hw_audio)

    # Apply anchor calibration gain to hardware so HW is in exact software-referenced dBFS!
    gain_L = 10.0 ** (-anchor.gain_offset_L_db / 20.0)
    gain_R = 10.0 ** (-anchor.gain_offset_R_db / 20.0)

    hw_st = np.zeros_like(hw_st_raw)
    if anchor.stereo_active:
        hw_st[:, 0] = hw_st_raw[:, 0] * gain_L
        hw_st[:, 1] = hw_st_raw[:, 1] * gain_R
        sw_power = 0.5 * (sw_st[:, 0] ** 2 + sw_st[:, 1] ** 2)
        hw_power = 0.5 * (hw_st[:, 0] ** 2 + hw_st[:, 1] ** 2)
        sw_mono = 0.5 * (sw_st[:, 0] + sw_st[:, 1])
        hw_mono = 0.5 * (hw_st[:, 0] + hw_st[:, 1])
    else:
        ch = max(0, anchor.active_single_channel)
        g = gain_L if ch == 0 else gain_R
        hw_ch = hw_st_raw[:, ch] * g
        hw_st[:, 0] = hw_ch
        hw_st[:, 1] = hw_ch
        # On DeepMind 12, plugging a single cable into L/Mono sums L+R analogically
        sw_mono = 0.5 * (sw_st[:, 0] + sw_st[:, 1])
        hw_mono = hw_ch
        sw_power = sw_mono ** 2
        hw_power = hw_mono ** 2

    # Measure local calibrated noise floor from hardware pre-roll (skip first 70ms stream-open click)
    skip_n = min(len(hw_power) // 4, int(sr * 0.07))
    pre_n = max(skip_n + 128, int(sr * (pre_roll_sec - 0.02)))
    pre_n = min(len(hw_power), pre_n)
    noise_seg_st = hw_st[skip_n:pre_n] if pre_n > skip_n + 64 else None
    if pre_n > skip_n + 64:
        # Use minimum of local pre-roll and anchor floor + 6dB in case previous note release tail bled slightly
        raw_local_p = float(np.mean(hw_power[skip_n:pre_n]))
        anchor_floor_p = 10.0 ** (anchor.calibrated_floor_db / 10.0)
        local_noise_power = min(raw_local_p, anchor_floor_p * 4.0)
    else:
        local_noise_power = 10.0 ** (anchor.calibrated_floor_db / 10.0)
    local_noise_db = db_from_power(local_noise_power)
    eff_floor_db = max(local_noise_db + 4.5, anchor.calibrated_floor_db + 4.0, -58.0)

    # Zero out initial driver-open click (<60ms) before onset detection so clicks never false-trigger onset
    click_guard_n = min(len(hw_power) // 4, int(sr * 0.06))
    hw_power_clean = hw_power.copy()
    if click_guard_n > 0:
        hw_power_clean[:click_guard_n] = local_noise_power

    # Detect onsets
    sw_onset = _detect_onset_sample(sw_power, sr, 1e-10)
    hw_onset = _detect_onset_sample(hw_power_clean, sr, local_noise_power)

    sw_total_rms_db = db_from_power(float(np.mean(sw_power)) if len(sw_power) else 0.0)
    hw_max_p = float(np.max(hw_power)) if len(hw_power) else 0.0

    if hw_onset < 0 or db_from_power(hw_max_p) < local_noise_db + 9.0:
        both_silent = (sw_onset < 0 or sw_total_rms_db < -60.0)
        return PointToPointResult(
            preset_id=preset_id, preset_name=preset_name,
            note=note, velocity=velocity, hold_sec=hold_sec, tail_sec=tail_sec,
            status="pass" if both_silent else "silent",
            parity_score=95.0 if both_silent else 0.0,
            rel_rms_err_db=0.0, rel_peak_err_db=0.0,
            sw_rms_db=sw_total_rms_db, hw_cal_rms_db=db_from_power(hw_max_p),
            hw_onset_ms=-1.0, sw_onset_ms=(sw_onset * 1000.0 / sr) if sw_onset >= 0 else -1.0, lag_ms=0.0,
            env_shape_corr=0.0, env_shape_mae_db=0.0, attack_err_db=0.0,
            sustain_drop_hw_db=0.0, sustain_drop_sw_db=0.0, sustain_drop_err_db=0.0, release_err_db=0.0,
            hw_cent_attack_hz=0.0, sw_cent_attack_hz=0.0, cent_attack_oct_err=0.0,
            hw_cent_sustain_hz=0.0, sw_cent_sustain_hz=0.0, cent_sustain_oct_err=0.0,
            cent_sweep_hw_oct=0.0, cent_sweep_sw_oct=0.0, cent_sweep_err_oct=0.0, cent_traj_corr=0.0,
            spec_third_oct_mae_db=0.0, spec_profile_corr=0.0,
            sub_err_db=0.0, bass_err_db=0.0, lowmid_err_db=0.0, mid_err_db=0.0, himid_err_db=0.0, high_err_db=0.0,
            hw_f0_hz=0.0, sw_f0_hz=0.0, pitch_err_cents=0.0,
            pitch_raw_err_cents=0.0, pitch_octave_shift=0, pitch_octave_validated=False,
            pitch_confident=False,
            width_err_db=0.0, pan_err=0.0,
            tags=["BOTH_SILENT"] if both_silent else ["SILENT_IN_HW"],
        )

    if sw_onset < 0:
        sw_onset = 0

    # 1. Envelope 10ms curves & precise lag alignment
    hop_env_s = 0.010
    sw_env_raw = _frame_rms_db(sw_power, sr, hop_sec=hop_env_s, win_sec=0.020)
    hw_env_raw = _frame_rms_db(hw_power, sr, hop_sec=hop_env_s, win_sec=0.020)

    coarse_lag_samples = hw_onset - sw_onset
    coarse_lag_frames = int(round(coarse_lag_samples / (sr * hop_env_s)))
    refined_lag_frames = _refine_envelope_lag_frames(sw_env_raw, hw_env_raw, coarse_lag_frames, max_refine_frames=10, floor_db=eff_floor_db)
    aligned_lag_samples = int(round(refined_lag_frames * sr * hop_env_s))
    # Prefer direct onset difference when onset is sharp, else refined envelope lag
    if abs(aligned_lag_samples - coarse_lag_samples) > int(0.08 * sr):
        aligned_lag_samples = coarse_lag_samples

    # Slice aligned stereo/mono/power streams starting at Note-On equivalent (t=0 of SW)
    if aligned_lag_samples >= 0:
        hw_al_st = hw_st[aligned_lag_samples:]
        hw_al_mono = hw_mono[aligned_lag_samples:]
        hw_al_p = hw_power[aligned_lag_samples:]
        sw_al_st = sw_st
        sw_al_mono = sw_mono
        sw_al_p = sw_power
    else:
        shift = -aligned_lag_samples
        sw_al_st = sw_st[shift:]
        sw_al_mono = sw_mono[shift:]
        sw_al_p = sw_power[shift:]
        hw_al_st = hw_st
        hw_al_mono = hw_mono
        hw_al_p = hw_power

    common_n = min(len(sw_al_p), len(hw_al_p))
    sw_al_st, hw_al_st = sw_al_st[:common_n], hw_al_st[:common_n]
    sw_al_mono, hw_al_mono = sw_al_mono[:common_n], hw_al_mono[:common_n]
    sw_al_p, hw_al_p = sw_al_p[:common_n], hw_al_p[:common_n]

    hold_n = min(common_n, int(round(hold_sec * sr)))

    # 2. Overall calibrated level metrics (evaluated over active hold + early release)
    eval_n = min(common_n, int(round((hold_sec + min(tail_sec, 0.25)) * sr)))
    # Subtract noise power from HW mean power
    hw_mean_p = max(1e-12, float(np.mean(hw_al_p[:eval_n])) - local_noise_power)
    sw_mean_p = max(1e-12, float(np.mean(sw_al_p[:eval_n])))
    hw_cal_rms_db = db_from_power(hw_mean_p)
    sw_rms_db = db_from_power(sw_mean_p)
    rel_rms_err_db = hw_cal_rms_db - sw_rms_db

    hw_peak_db = db_from_power(float(np.max(hw_al_p[:eval_n])) if eval_n > 0 else 0.0)
    sw_peak_db = db_from_power(float(np.max(sw_al_p[:eval_n])) if eval_n > 0 else 0.0)
    rel_peak_err_db = hw_peak_db - sw_peak_db

    # 3. Point-to-point Amplitude Envelope E(t)
    sw_env = _frame_rms_db(sw_al_p, sr, hop_sec=hop_env_s, win_sec=0.020)
    hw_env = _frame_rms_db(np.maximum(hw_al_p - local_noise_power, 1e-12), sr, hop_sec=hop_env_s, win_sec=0.020)
    n_env = min(len(sw_env), len(hw_env))
    sw_env_c = np.maximum(sw_env[:n_env], eff_floor_db)
    hw_env_c = np.maximum(hw_env[:n_env], eff_floor_db)

    active_env_mask = (sw_env_c > eff_floor_db + 1.5) | (hw_env_c > eff_floor_db + 1.5)
    if np.sum(active_env_mask) >= 4:
        s_act = sw_env_c[active_env_mask]
        h_act = hw_env_c[active_env_mask]
        s_zero = s_act - np.mean(s_act)
        h_zero = h_act - np.mean(h_act)
        denom = float(np.linalg.norm(s_zero) * np.linalg.norm(h_zero))
        if denom > 1e-6:
            env_corr = float(np.clip(np.dot(s_zero, h_zero) / denom, -1.0, 1.0)) * 100.0
        else:
            # Both flat organ-like envelopes -> high correlation!
            env_corr = 98.0
        env_shape_mae_db = float(np.mean(np.abs(h_zero - s_zero)))
    else:
        env_corr = 50.0
        env_shape_mae_db = 0.0

    hold_frames = min(n_env, max(2, int(round(hold_sec / hop_env_s))))
    atk_frames = min(hold_frames, max(1, int(round(0.080 / hop_env_s))))

    # Mean-centered attack error
    mean_lvl_diff = float(np.mean(hw_env_c[:hold_frames] - sw_env_c[:hold_frames]))
    attack_err_db = float(np.mean((hw_env_c[:atk_frames] - sw_env_c[:atk_frames]) - mean_lvl_diff))

    # Sustain drop from peak during hold
    hw_hold_peak = float(np.max(hw_env_c[:hold_frames]))
    sw_hold_peak = float(np.max(sw_env_c[:hold_frames]))
    sus_tail_start = max(0, hold_frames - max(2, int(round(0.120 / hop_env_s))))
    hw_end_hold = float(np.mean(hw_env_c[sus_tail_start:hold_frames]))
    sw_end_hold = float(np.mean(sw_env_c[sus_tail_start:hold_frames]))

    sustain_drop_hw_db = hw_hold_peak - hw_end_hold
    sustain_drop_sw_db = sw_hold_peak - sw_end_hold
    sustain_drop_err_db = sustain_drop_hw_db - sustain_drop_sw_db

    # Release tail comparison (50 ms to 350 ms after Note Off, relative to level right before Note Off)
    rel_f0 = min(n_env, hold_frames + int(round(0.040 / hop_env_s)))
    rel_f1 = min(n_env, hold_frames + int(round(0.350 / hop_env_s)))
    if rel_f1 > rel_f0 + 1 and (hw_end_hold > eff_floor_db + 4.0 or sw_end_hold > eff_floor_db + 4.0):
        hw_rel_drop = float(np.mean(hw_env_c[rel_f0:rel_f1])) - hw_end_hold
        sw_rel_drop = float(np.mean(sw_env_c[rel_f0:rel_f1])) - sw_end_hold
        release_err_db = hw_rel_drop - sw_rel_drop  # >0 means HW releases slower (louder tail) than SW
    else:
        release_err_db = 0.0

    # 4. Point-to-point Filter / Spectral Centroid Trajectory C(t) (25ms step)
    hop_cent_s = 0.025
    sw_cents, sw_c_val = _stft_centroid_trajectory(sw_al_st, sw_al_p, sr, 1e-10, hop_sec=hop_cent_s)
    hw_cents, hw_c_val = _stft_centroid_trajectory(hw_al_st, hw_al_p, sr, local_noise_power, hop_sec=hop_cent_s)

    n_c = min(len(sw_cents), len(hw_cents))
    both_c = sw_c_val[:n_c] & hw_c_val[:n_c]
    hold_c_frames = min(n_c, max(1, int(round(hold_sec / hop_cent_s))))
    atk_c_frames = min(hold_c_frames, max(1, int(round(0.125 / hop_cent_s))))
    sus_c_start = min(hold_c_frames - 1, max(0, int(round(0.200 / hop_cent_s))))

    def safe_oct_diff(h_hz: float, s_hz: float) -> float:
        if h_hz > 20.0 and s_hz > 20.0:
            return math.log2(h_hz / s_hz)
        return 0.0

    atk_mask = both_c[:atk_c_frames]
    if np.any(atk_mask):
        hw_cent_atk = float(np.mean(hw_cents[:atk_c_frames][atk_mask]))
        sw_cent_atk = float(np.mean(sw_cents[:atk_c_frames][atk_mask]))
    elif np.any(both_c[:hold_c_frames]):
        first_idx = int(np.flatnonzero(both_c[:hold_c_frames])[0])
        hw_cent_atk = float(hw_cents[first_idx])
        sw_cent_atk = float(sw_cents[first_idx])
    else:
        hw_cent_atk, sw_cent_atk = 0.0, 0.0

    sus_mask = both_c[sus_c_start:hold_c_frames]
    if np.any(sus_mask):
        hw_cent_sus = float(np.mean(hw_cents[sus_c_start:hold_c_frames][sus_mask]))
        sw_cent_sus = float(np.mean(sw_cents[sus_c_start:hold_c_frames][sus_mask]))
    else:
        hw_cent_sus, sw_cent_sus = hw_cent_atk, sw_cent_atk

    cent_atk_oct_err = safe_oct_diff(hw_cent_atk, sw_cent_atk)
    cent_sus_oct_err = safe_oct_diff(hw_cent_sus, sw_cent_sus)
    cent_sweep_hw = safe_oct_diff(hw_cent_atk, hw_cent_sus)
    cent_sweep_sw = safe_oct_diff(sw_cent_atk, sw_cent_sus)
    cent_sweep_err = cent_sweep_hw - cent_sweep_sw

    if np.sum(both_c[:hold_c_frames]) >= 4:
        hc_log = np.log2(np.maximum(hw_cents[:hold_c_frames][both_c[:hold_c_frames]], 20.0))
        sc_log = np.log2(np.maximum(sw_cents[:hold_c_frames][both_c[:hold_c_frames]], 20.0))
        hc_std = float(np.std(hc_log))
        sc_std = float(np.std(sc_log))
        if hc_std > 0.08 and sc_std > 0.08:
            cent_traj_corr = float(np.corrcoef(hc_log, sc_log)[0, 1])
        elif hc_std <= 0.08 and sc_std <= 0.08:
            cent_traj_corr = 1.0  # Both steady timbre
        else:
            cent_traj_corr = 0.0  # One sweeps, the other stays static!
    else:
        cent_traj_corr = 1.0

    # 5. Spectral 1/3-Octave & 6-Band Normalized Color Comparison
    psd_seg_n = max(min(hold_n, common_n), min(common_n, 4096))
    f_sw, psd_sw = _welch_psd_subtracted(sw_al_st[:psd_seg_n], None, sr)
    f_hw, psd_hw = _welch_psd_subtracted(hw_al_st[:psd_seg_n], noise_seg_st, sr)

    prof_sw_db = _third_octave_profile_db(f_sw, psd_sw)
    prof_hw_db = _third_octave_profile_db(f_hw, psd_hw)

    # Compare bands that carry meaningful energy (> -38 dB relative to broadband total in at least one signal)
    sig_bands = (prof_sw_db > -38.0) | (prof_hw_db > -38.0)
    if np.any(sig_bands):
        spec_third_mae = float(np.mean(np.abs(prof_hw_db[sig_bands] - prof_sw_db[sig_bands])))
    else:
        spec_third_mae = 0.0

    # Shifted positive dB vectors for profile similarity
    p_sw_pos = np.maximum(prof_sw_db + 50.0, 0.0)
    p_hw_pos = np.maximum(prof_hw_db + 50.0, 0.0)
    denom_sp = float(np.linalg.norm(p_sw_pos) * np.linalg.norm(p_hw_pos))
    spec_profile_corr = float(np.dot(p_sw_pos, p_hw_pos) / denom_sp) * 100.0 if denom_sp > 1e-9 else 0.0

    def norm_band_diff_db(lo_hz: float, hi_hz: float) -> float:
        m_tot = (f_sw >= 35.0) & (f_sw <= 15000.0)
        tot_s = float(np.sum(psd_sw[m_tot])) + 1e-18
        tot_h = float(np.sum(psd_hw[m_tot])) + 1e-18
        mb = (f_sw >= lo_hz) & (f_sw < hi_hz)
        es = max(-48.0, 10.0 * math.log10(max(float(np.sum(psd_sw[mb])) / tot_s, 1e-9)))
        eh = max(-48.0, 10.0 * math.log10(max(float(np.sum(psd_hw[mb])) / tot_h, 1e-9)))
        return eh - es

    sub_err = norm_band_diff_db(20.0, 80.0)
    bass_err = norm_band_diff_db(80.0, 250.0)
    lowmid_err = norm_band_diff_db(250.0, 800.0)
    mid_err = norm_band_diff_db(800.0, 2500.0)
    himid_err = norm_band_diff_db(2500.0, 6000.0)
    high_err = norm_band_diff_db(6000.0, 14000.0)

    # 6. Fundamental Pitch Tracking (f0 in cents, choose stronger channel to avoid stereo phase cancellation)
    pitch_seg_n = hold_n if hold_n >= int(0.18 * sr) else common_n
    sw_dom_ch = 0 if np.sum(sw_al_st[:pitch_seg_n, 0] ** 2) >= np.sum(sw_al_st[:pitch_seg_n, 1] ** 2) else 1
    hw_dom_ch = 0 if np.sum(hw_al_st[:pitch_seg_n, 0] ** 2) >= np.sum(hw_al_st[:pitch_seg_n, 1] ** 2) else 1
    sw_f0, sw_conf = _estimate_f0_autocorr(sw_al_st[:pitch_seg_n, sw_dom_ch], sr)
    hw_f0, hw_conf = _estimate_f0_autocorr(hw_al_st[:pitch_seg_n, hw_dom_ch], sr)
    pitch_confident = (sw_conf >= 0.68 and hw_conf >= 0.68 and sw_f0 > 25.0 and hw_f0 > 25.0)
    pitch_raw_err_cents = 0.0
    pitch_octave_shift = 0
    pitch_octave_candidate = 0
    pitch_octave_validated = False
    if pitch_confident:
        ratio = hw_f0 / sw_f0
        pitch_raw_err_cents = 1200.0 * math.log2(ratio)
        oct_diff = int(round(math.log2(ratio)))
        pitch_octave_candidate = oct_diff
        ratio_folded = ratio / (2.0 ** oct_diff)
        cents_folded = 1200.0 * math.log2(ratio_folded)
        common_hz = sw_f0 * (2.0 ** oct_diff)

        # Validación de octava. Un plegado solo se acepta si:
        #   (a) la distancia es una confusión de octava plausible dentro del rango
        #       útil del tracker (28..2200 Hz) y no una fantasía de armónicos lejanos;
        #   (b) tras descontarla el tono queda afinado dentro de 50 cents: un residuo
        #       mayor no es una octava mal contada, es otra nota;
        #   (c) la fundamental común tiene energía espectral real en AMBAS capturas.
        # Si algo falla NO se maquilla el error: se reporta el crudo y se marca.
        in_range = bool(abs(oct_diff) <= 3 and 25.0 <= common_hz <= 2200.0)
        residual_ok = bool(abs(cents_folded) <= 50.0)
        spectral_ok = bool(_band_energy_share(f_hw, psd_hw, common_hz) >= 1e-4
                           and _band_energy_share(f_sw, psd_sw, common_hz) >= 1e-4)
        pitch_octave_validated = bool(in_range and residual_ok and spectral_ok)
        if pitch_octave_validated:
            pitch_err_cents = cents_folded
            pitch_octave_shift = oct_diff
        else:
            pitch_err_cents = pitch_raw_err_cents
    else:
        pitch_err_cents = 0.0

    # 7. Stereo Pan & Width (Mid/Side)
    if anchor.stereo_active and hold_n > 256:
        hw_L_e = max(1e-12, float(np.mean(hw_al_st[:hold_n, 0] ** 2)))
        hw_R_e = max(1e-12, float(np.mean(hw_al_st[:hold_n, 1] ** 2)))
        sw_L_e = max(1e-12, float(np.mean(sw_al_st[:hold_n, 0] ** 2)))
        sw_R_e = max(1e-12, float(np.mean(sw_al_st[:hold_n, 1] ** 2)))

        hw_pan = (hw_R_e - hw_L_e) / (hw_R_e + hw_L_e)
        sw_pan = (sw_R_e - sw_L_e) / (sw_R_e + sw_L_e)
        pan_err = hw_pan - sw_pan

        hw_mid_e = float(np.mean((0.5 * (hw_al_st[:hold_n, 0] + hw_al_st[:hold_n, 1])) ** 2)) + 1e-15
        hw_side_e = max(0.0, float(np.mean((0.5 * (hw_al_st[:hold_n, 0] - hw_al_st[:hold_n, 1])) ** 2)) - 0.5 * local_noise_power)
        sw_mid_e = float(np.mean((0.5 * (sw_al_st[:hold_n, 0] + sw_al_st[:hold_n, 1])) ** 2)) + 1e-15
        sw_side_e = float(np.mean((0.5 * (sw_al_st[:hold_n, 0] - sw_al_st[:hold_n, 1])) ** 2))

        hw_sm_db = max(-30.0, 10.0 * math.log10(max(hw_side_e / hw_mid_e, 1e-6)))
        sw_sm_db = max(-30.0, 10.0 * math.log10(max(sw_side_e / sw_mid_e, 1e-6)))
        width_err_db = hw_sm_db - sw_sm_db
    else:
        pan_err = 0.0
        width_err_db = 0.0

    # 8. Composite Perceptual Parity Score & Diagnostic Tags
    #   - Spectral 1/3-octave color closeness (35%): 0 dB MAE -> 100, 12 dB MAE -> 0
    #   - Filter Brightness / Centroid closeness (25%): weighted attack + sustain oct err
    #   - Amplitude Envelope shape closeness (20%): MAE & correlation
    #   - Calibrated Level closeness (15%): 0 dB -> 100, 12 dB -> 0
    #   - Pitch closeness (5%): 0 cents -> 100, >100 cents -> 0 (if pitched)
    spec_score = max(0.0, 1.0 - (spec_third_mae / 12.0)) * 100.0
    mean_cent_oct = 0.4 * abs(cent_atk_oct_err) + 0.6 * abs(cent_sus_oct_err)
    cent_score = max(0.0, 1.0 - (mean_cent_oct / 1.0)) * 100.0
    env_mae_score = max(0.0, 1.0 - (env_shape_mae_db / 10.0)) * 100.0
    env_score = 0.65 * env_mae_score + 0.35 * max(0.0, env_corr)
    lvl_score = max(0.0, 1.0 - (abs(rel_rms_err_db) / 12.0)) * 100.0
    # La validación de octava decide si el error de pitch es puntuable cuando una
    # octava estaba en juego. Si el tracker sospechó una relación de octava
    # (pitch_octave_candidate != 0) y no pudo respaldarla con evidencia espectral,
    # el error crudo describe una limitación del análisis, no una desafinación del
    # motor: se reporta y se etiqueta, pero su 5% de peso se reparte entre el resto
    # en vez de descontar paridad. Sin ambigüedad de octava (candidate == 0) el
    # error es una medida directa y sí puntúa, se haya validado o no el plegado.
    if pitch_confident and (pitch_octave_validated or pitch_octave_candidate == 0):
        pitch_score = max(0.0, 1.0 - (abs(pitch_err_cents) / 100.0)) * 100.0
        parity_score = (
            0.35 * spec_score
            + 0.25 * cent_score
            + 0.20 * env_score
            + 0.15 * lvl_score
            + 0.05 * pitch_score
        )
    else:
        # Sin evidencia de tono no se regala ni se castiga el 5% de pitch: su peso
        # se reparte entre el resto en vez de acreditar 100 puntos sin datos.
        pitch_score = 0.0
        parity_score = (
            0.35 * spec_score
            + 0.25 * cent_score
            + 0.20 * env_score
            + 0.15 * lvl_score
        ) / 0.95
    parity_score = float(np.clip(parity_score, 0.0, 100.0))

    tags: List[str] = []
    if rel_rms_err_db < -3.5:
        tags.append(f"SW_LOUDER({-rel_rms_err_db:.1f}dB)")
    elif rel_rms_err_db > 3.5:
        tags.append(f"HW_LOUDER(+{rel_rms_err_db:.1f}dB)")

    if cent_sus_oct_err < -0.35:
        tags.append(f"SW_BRIGHTER_SUS({-cent_sus_oct_err:.2f}oct)")
    elif cent_sus_oct_err > 0.35:
        tags.append(f"HW_BRIGHTER_SUS(+{cent_sus_oct_err:.2f}oct)")

    if cent_atk_oct_err < -0.45:
        tags.append(f"SW_BRIGHTER_ATK({-cent_atk_oct_err:.2f}oct)")
    elif cent_atk_oct_err > 0.45:
        tags.append(f"HW_BRIGHTER_ATK(+{cent_atk_oct_err:.2f}oct)")

    if abs(cent_sweep_err) > 0.45:
        tags.append(f"VCF_SWEEP_DIFF({cent_sweep_err:+.2f}oct)")

    if sustain_drop_err_db > 4.0:
        tags.append(f"HW_DECAYS_MORE(+{sustain_drop_err_db:.1f}dB)")
    elif sustain_drop_err_db < -4.0:
        tags.append(f"SW_DECAYS_MORE({-sustain_drop_err_db:.1f}dB)")

    if release_err_db > 4.5:
        tags.append(f"HW_LONGER_REL(+{release_err_db:.1f}dB)")
    elif release_err_db < -4.5:
        tags.append(f"SW_LONGER_REL({-release_err_db:.1f}dB)")

    if pitch_confident:
        if not pitch_octave_validated and pitch_octave_candidate != 0:
            # Había una relación de octava pero la evidencia no la respalda: se
            # reporta el error crudo en vez de un residuo plegado sin fundamento.
            tags.append(f"PITCH_OCTAVE_UNVALIDATED({pitch_raw_err_cents:+.0f}c)")
        elif pitch_octave_validated and pitch_octave_shift != 0:
            tags.append(f"PITCH_OCTAVE_FOLDED({pitch_octave_shift:+d}oct)")
        if pitch_octave_validated and abs(pitch_err_cents) > 35.0:
            tags.append(f"PITCH_DIFF({pitch_err_cents:+.0f}c)")

    if anchor.stereo_active and abs(width_err_db) > 6.0:
        tags.append(f"STEREO_WIDTH_DIFF({width_err_db:+.1f}dB)")

    # El aviso de octava no validada es informativo: describe una limitación del
    # tracker, no un defecto del preset, así que no cuenta para el estado.
    defect_tags = [t for t in tags if not t.startswith("PITCH_OCTAVE_UNVALIDATED")]
    if parity_score >= 78.0 and len(defect_tags) <= 1:
        status = "pass"
    elif parity_score >= 60.0:
        status = "warn"
    else:
        status = "fail"

    return PointToPointResult(
        preset_id=preset_id,
        preset_name=preset_name,
        note=note,
        velocity=velocity,
        hold_sec=hold_sec,
        tail_sec=tail_sec,
        status=status,
        parity_score=parity_score,
        rel_rms_err_db=rel_rms_err_db,
        rel_peak_err_db=rel_peak_err_db,
        sw_rms_db=sw_rms_db,
        hw_cal_rms_db=hw_cal_rms_db,
        hw_onset_ms=hw_onset * 1000.0 / sr,
        sw_onset_ms=sw_onset * 1000.0 / sr,
        lag_ms=aligned_lag_samples * 1000.0 / sr,
        env_shape_corr=env_corr,
        env_shape_mae_db=env_shape_mae_db,
        attack_err_db=attack_err_db,
        sustain_drop_hw_db=sustain_drop_hw_db,
        sustain_drop_sw_db=sustain_drop_sw_db,
        sustain_drop_err_db=sustain_drop_err_db,
        release_err_db=release_err_db,
        hw_cent_attack_hz=hw_cent_atk,
        sw_cent_attack_hz=sw_cent_atk,
        cent_attack_oct_err=cent_atk_oct_err,
        hw_cent_sustain_hz=hw_cent_sus,
        sw_cent_sustain_hz=sw_cent_sus,
        cent_sustain_oct_err=cent_sus_oct_err,
        cent_sweep_hw_oct=cent_sweep_hw,
        cent_sweep_sw_oct=cent_sweep_sw,
        cent_sweep_err_oct=cent_sweep_err,
        cent_traj_corr=cent_traj_corr,
        spec_third_oct_mae_db=spec_third_mae,
        spec_profile_corr=spec_profile_corr,
        sub_err_db=sub_err,
        bass_err_db=bass_err,
        lowmid_err_db=lowmid_err,
        mid_err_db=mid_err,
        himid_err_db=himid_err,
        high_err_db=high_err,
        hw_f0_hz=hw_f0,
        sw_f0_hz=sw_f0,
        pitch_err_cents=pitch_err_cents,
        pitch_raw_err_cents=pitch_raw_err_cents,
        pitch_octave_shift=pitch_octave_shift,
        pitch_octave_validated=pitch_octave_validated,
        pitch_confident=pitch_confident,
        width_err_db=width_err_db,
        pan_err=pan_err,
        tags=tags,
    )


OSC_RANGE_NAMES = {0: "16'", 1: "8'", 2: "4'"}
OSC_PM_SRC_NAMES = {
    0: "LFO1",
    1: "LFO2",
    2: "Env1",
    3: "Env2",
    4: "Env3",
    5: "LFO1(Uni)",
    6: "LFO2(Uni)",
}
OSC_PWM_SRC_NAMES = {
    0: "Manual",
    1: "LFO1",
    2: "LFO2",
    3: "Env1",
    4: "Env2",
    5: "Env3",
}
PORTA_MODE_NAMES = {
    0: "Normal",
    1: "Fingered",
    2: "Fix-Rate",
    3: "Fix-Fing",
    4: "Exp",
    5: "Exp-Fing",
    6: "Fixed+2",
    7: "Fixed-2",
    8: "Fixed+5",
    9: "Fixed-5",
    10: "Fixed+12",
    11: "Fixed-12",
    12: "Fixed+24",
    13: "Fixed-24",
}
ENV_TRIG_NAMES = {
    0: "Key",
    1: "LFO1",
    2: "LFO2",
    3: "Loop",
    4: "CtrlSeq",
}


def extract_patch_features(patch_242: bytes | bytearray) -> Dict[str, Any]:
    """Extracts human-readable synthesis architecture features from 242-byte SysEx patch."""
    b = patch_242
    mod_slots = []
    for s in range(8):
        base = 93 + s * 3
        src, dst, dpt = int(b[base]), int(b[base + 1]), int(b[base + 2]) - 128
        if src != 0 and dst != 0 and dpt != 0:
            mod_slots.append((src, dst, dpt))

    vmode = int(b[85])
    pmode = int(b[91])
    return {
        "voice_mode": vmode,
        "voice_mode_name": VOICE_MODE_NAMES.get(vmode, f"VM{vmode}"),
        "is_unison": vmode in (1, 2, 3, 4, 5),
        "is_mono": vmode in (6, 7, 8, 9, 10),
        "unison_detune": b[87],
        "pan_spread": round((int(b[83]) - 128) / 127.0, 2),
        "pan_spread_raw": int(b[83]) - 128,
        "porta_time": int(b[84]),
        "porta_mode": pmode,
        "porta_mode_name": PORTA_MODE_NAMES.get(pmode, f"PM{pmode}"),
        "porta_bal": int(b[92]) - 128,
        "osc1_pulse": bool(b[18]),
        "osc1_saw": bool(b[19]),
        "osc_sync": bool(b[20]),
        "osc1_pwm": b[25],
        "osc1_pwm_src": OSC_PWM_SRC_NAMES.get(int(b[16]), f"S{b[16]}"),
        "osc1_pm_src": OSC_PM_SRC_NAMES.get(int(b[31]), f"S{b[31]}"),
        "osc2_level": b[26],
        "osc1_range": int(b[14]),
        "osc2_range": int(b[15]),
        # OSC2 Pitch: byte 27 = 0..255 con centro 128, rango +-1 octava (+-12 st)
        # segun el manual del DM12 (parametro 27); no es un desplazamiento +-127.
        "osc2_pitch": round((b[27] / 255.0) * 24.0 - 12.0, 2),
        "osc2_tone_mod": b[28],
        "osc2_tpm_src": OSC_PWM_SRC_NAMES.get(int(b[17]), f"S{b[17]}"),
        "osc2_pm_src": OSC_PM_SRC_NAMES.get(int(b[32]), f"S{b[32]}"),
        "noise_level": b[33],
        "vcf_cutoff": b[39],
        "hpf_cutoff": b[40],
        "vcf_reso": b[41],
        "vcf_env_depth": b[42],
        "vcf_env_vel": b[43],
        "vcf_lfo_depth": b[45],
        "vcf_key_track": b[49],
        "vcf_env_inv": (b[50] == 0),
        "vcf_2pole": (b[51] == 1),
        "hpf_boost": bool(b[52]),
        "env1_atk": b[53],
        "env1_dec": b[54],
        "env1_sus": b[55],
        "env1_rel": b[56],
        "env1_trig": ENV_TRIG_NAMES.get(int(b[57]), f"T{b[57]}"),
        "env1_sus_crv": int(b[60]) - 128,
        "env2_atk": b[62],
        "env2_dec": b[63],
        "env2_sus": b[64],
        "env2_rel": b[65],
        "env2_trig": ENV_TRIG_NAMES.get(int(b[66]), f"T{b[66]}"),
        "env2_sus_crv": int(b[69]) - 128,
        "vca_level": b[80],
        "vca_env_depth": b[81],
        "vca_vel_sens": b[82],
        "seq_enable": bool(b[117]),
        "arp_enable": bool(b[155]),
        "mod_slot_count": len(mod_slots),
        "mod_slots": mod_slots,
    }


def generate_markdown_report(
    anchor: AnchorCalibration,
    results: List[PointToPointResult],
    patch_features_by_id: Dict[str, Dict[str, Any]],
    title: str = "ABDEep vs Hardware DeepMind 12 — Factory Presets Point-to-Point Report",
) -> str:
    """Generates a comprehensive forensic Markdown report with root-cause DSP correlations."""
    lines: List[str] = []
    lines.append(f"# {title}\n")

    # 1. Anchor Summary
    lines.append("## 1. Calibración de Cadena Analógica (Ancla `INIT SAW TEST`)")
    lines.append(f"- **Modo de captura detectado:** `{'Estéreo (L + R)' if anchor.stereo_active else f'Canal único (Ch {anchor.active_single_channel})'}`")
    lines.append(f"- **Offset ganancia analógica L / R:** `{anchor.gain_offset_L_db:+.2f} dB` / `{anchor.gain_offset_R_db:+.2f} dB` (Global: `{anchor.gain_offset_energy_db:+.2f} dB`)")
    lines.append(f"- **Piso de ruido ADC (L / R):** `{anchor.noise_floor_L_db:.1f} dBFS` / `{anchor.noise_floor_R_db:.1f} dBFS` (Equivalente calibrado: `{anchor.calibrated_floor_db:.1f} dBFS`)\n")

    if not results:
        lines.append("_No hay resultados registrados._")
        return "\n".join(lines)

    valid_res = [r for r in results if r.status != "silent"]
    mean_score = float(np.mean([r.parity_score for r in valid_res])) if valid_res else 0.0
    n_pass = sum(1 for r in results if r.status == "pass")
    n_warn = sum(1 for r in results if r.status == "warn")
    n_fail = sum(1 for r in results if r.status == "fail")
    n_sil = sum(1 for r in results if r.status == "silent")

    lines.append("## 2. Resumen Ejecutivo Global")
    lines.append(f"- **Total comparaciones punto a punto:** `{len(results)}` (`{n_pass}` PASS, `{n_warn}` WARN, `{n_fail}` FAIL, `{n_sil}` SILENT)")
    lines.append(f"- **Paridad Perceptual Media:** **`{mean_score:.1f}%`**")

    if valid_res:
        mean_lvl = float(np.mean([r.rel_rms_err_db for r in valid_res]))
        mean_cent_sus = float(np.mean([r.cent_sustain_oct_err for r in valid_res]))
        mean_cent_atk = float(np.mean([r.cent_attack_oct_err for r in valid_res]))
        mean_spec_mae = float(np.mean([r.spec_third_oct_mae_db for r in valid_res]))
        mean_env_mae = float(np.mean([r.env_shape_mae_db for r in valid_res]))
        lines.append(f"- **Sesgo global de volumen (`HW_cal - SW`):** `{mean_lvl:+.2f} dB` (negativo = SW suena más fuerte de media)")
        lines.append(f"- **Sesgo global de brillo en Sustain (`log2(HW/SW)`):** `{mean_cent_sus:+.2f} oct` (negativo = SW más brillante)")
        lines.append(f"- **Sesgo global de brillo en Ataque (`log2(HW/SW)`):** `{mean_cent_atk:+.2f} oct`")
        lines.append(f"- **Error espectral medio (25 bandas 1/3 octava):** `{mean_spec_mae:.2f} dB`")
        lines.append(f"- **Error medio de forma de envolvente `E(t)`:** `{mean_env_mae:.2f} dB`\n")

        # Note-dependent trend (Key tracking / frequency scaling check!)
        notes_tested = sorted({r.note for r in valid_res})
        if len(notes_tested) > 1:
            lines.append("### Tendencia por Registro de Teclado (Notas Graves vs Medias vs Agudas)")
            lines.append("| MIDI Note | Tomas | Score Medio | Nivel `HW-SW` (dB) | Brillo Sustain `HW-SW` (oct) | Error 1/3-Oct (dB) | Error Env `E(t)` (dB) |")
            lines.append("|---:|---:|---:|---:|---:|---:|---:|")
            for nt in notes_tested:
                sub_r = [r for r in valid_res if r.note == nt]
                lines.append(
                    f"| **{nt}** | {len(sub_r)} | {np.mean([x.parity_score for x in sub_r]):.1f}% "
                    f"| {np.mean([x.rel_rms_err_db for x in sub_r]):+.2f} dB "
                    f"| {np.mean([x.cent_sustain_oct_err for x in sub_r]):+.2f} oct "
                    f"| {np.mean([x.spec_third_oct_mae_db for x in sub_r]):.2f} dB "
                    f"| {np.mean([x.env_shape_mae_db for x in sub_r]):.2f} dB |"
                )
            lines.append("")

    # 3. Ranking by Preset (aggregated across notes)
    by_preset: Dict[str, List[PointToPointResult]] = {}
    for r in results:
        by_preset.setdefault(r.preset_id, []).append(r)

    preset_summaries = []
    for pid, rlist in by_preset.items():
        pname = rlist[0].preset_name
        sc = float(np.mean([x.parity_score for x in rlist]))
        lvl = float(np.mean([x.rel_rms_err_db for x in rlist]))
        csus = float(np.mean([x.cent_sustain_oct_err for x in rlist]))
        catk = float(np.mean([x.cent_attack_oct_err for x in rlist]))
        smae = float(np.mean([x.spec_third_oct_mae_db for x in rlist]))
        emae = float(np.mean([x.env_shape_mae_db for x in rlist]))
        all_tags = []
        for x in rlist:
            for t in x.tags:
                prefix = t.split("(")[0]
                if prefix not in all_tags:
                    all_tags.append(prefix)
        preset_summaries.append((sc, pid, pname, lvl, catk, csus, smae, emae, all_tags))

    preset_summaries.sort(key=lambda x: x[0])  # Worst first for immediate debugging!

    lines.append("## 3. Ranking de Presets (Ordenados de Mayor Divergencia a Mejor Paridad)")
    lines.append("| Preset ID | Nombre | Paridad | Nivel `HW-SW` | Brillo Atk | Brillo Sus | Err 1/3-Oct | Err Env | Diagnóstico Principal |")
    lines.append("|:---|:---|---:|---:|---:|---:|---:|---:|:---|")
    for sc, pid, pname, lvl, catk, csus, smae, emae, tgs in preset_summaries:
        tag_str = ", ".join(tgs[:4]) if tgs else "OK"
        lines.append(
            f"| `{pid}` | **{pname}** | **{sc:.1f}%** | {lvl:+.1f} dB | {catk:+.2f} oct "
            f"| {csus:+.2f} oct | {smae:.1f} dB | {emae:.1f} dB | `{tag_str}` |"
        )
    lines.append("")

    # 4. Automated Subsystem Cohort Analysis (Root Cause Finder)
    lines.append("## 4. Diagnóstico Automático por Subsistema DSP (Correlación con Parámetros)")
    lines.append("| Subsistema / Condición en el Patch | Presets | Score Medio | Nivel `HW-SW` | Brillo Sus `HW-SW` | Err 1/3-Oct | Err Env `E(t)` |")
    lines.append("|:---|---:|---:|---:|---:|---:|---:|")

    cohorts = [
        ("VCF 4-Pole (24 dB/oct)", lambda f: not f["vcf_2pole"]),
        ("VCF 2-Pole (12 dB/oct)", lambda f: f["vcf_2pole"]),
        ("VCF Alta Resonancia (>100)", lambda f: f["vcf_reso"] > 100),
        ("VCF Env Invertida (Pol=0)", lambda f: f["vcf_env_inv"] and f["vcf_env_depth"] > 20),
        ("VCF Env Normal (Pol=1)", lambda f: (not f["vcf_env_inv"]) and f["vcf_env_depth"] > 20),
        ("OSC Hard Sync ON", lambda f: f["osc_sync"]),
        ("OSC2 Activo (Level > 64)", lambda f: f["osc2_level"] > 64),
        ("Modo Poly (VM 0/11/12)", lambda f: not f["is_unison"] and not f["is_mono"]),
        ("Modo Unison (VM 1..5)", lambda f: f["is_unison"]),
        ("Modo Mono (VM 6..10)", lambda f: f["is_mono"]),
        ("HPF Activo (>20) o Boost ON", lambda f: f["hpf_cutoff"] > 20 or f["hpf_boost"]),
        ("Control Sequencer ON", lambda f: f["seq_enable"]),
        ("Mod Matrix Intensa (>=5 slots)", lambda f: f["mod_slot_count"] >= 5),
    ]

    for label, pred in cohorts:
        matching_pids = [pid for pid, feat in patch_features_by_id.items() if pred(feat)]
        sub_r = [r for r in valid_res if r.preset_id in matching_pids]
        if not sub_r:
            continue
        lines.append(
            f"| {label} | {len(set(r.preset_id for r in sub_r))} | **{np.mean([x.parity_score for x in sub_r]):.1f}%** "
            f"| {np.mean([x.rel_rms_err_db for x in sub_r]):+.2f} dB "
            f"| {np.mean([x.cent_sustain_oct_err for x in sub_r]):+.2f} oct "
            f"| {np.mean([x.spec_third_oct_mae_db for x in sub_r]):.2f} dB "
            f"| {np.mean([x.env_shape_mae_db for x in sub_r]):.2f} dB |"
        )
    lines.append("")

    # 5. Macro-band EQ bias summary
    if valid_res:
        lines.append("## 5. Balance Espectral Medio por Bandas (`HW - SW`, normalizado a 0 dB global)")
        lines.append("| Sub (20-80Hz) | Bass (80-250Hz) | LowMid (250-800Hz) | Mid (800-2.5kHz) | HiMid (2.5-6kHz) | High (6-14kHz) |")
        lines.append("|---:|---:|---:|---:|---:|---:|")
        lines.append(
            f"| {np.mean([r.sub_err_db for r in valid_res]):+.2f} dB "
            f"| {np.mean([r.bass_err_db for r in valid_res]):+.2f} dB "
            f"| {np.mean([r.lowmid_err_db for r in valid_res]):+.2f} dB "
            f"| {np.mean([r.mid_err_db for r in valid_res]):+.2f} dB "
            f"| {np.mean([r.himid_err_db for r in valid_res]):+.2f} dB "
            f"| {np.mean([r.high_err_db for r in valid_res]):+.2f} dB |\n"
        )

    # 6. Detailed Top 10 Worst Presets Breakdown
    lines.append("## 6. Ficha Forense Detallada de los 10 Presets con Mayor Divergencia")
    for sc, pid, pname, lvl, catk, csus, smae, emae, tgs in preset_summaries[:10]:
        feat = patch_features_by_id.get(pid, {})
        lines.append(f"### `{pid}` — {pname} (Paridad Media: `{sc:.1f}%`)")
        if feat:
            lines.append(
                f"- **Arquitectura Patch:** `{feat.get('voice_mode_name')}` (UniDet={feat.get('unison_detune')}) | "
                f"OSC1(Pulse={int(feat.get('osc1_pulse', False))}, Saw={int(feat.get('osc1_saw', False))}, Sync={int(feat.get('osc_sync', False))}, PWM={feat.get('osc1_pwm')}, Rng={OSC_RANGE_NAMES.get(feat.get('osc1_range'), '?')}) | "
                f"OSC2(Lvl={feat.get('osc2_level')}, Pitch={feat.get('osc2_pitch'):+.2f}st, ToneMod={feat.get('osc2_tone_mod')}, Rng={OSC_RANGE_NAMES.get(feat.get('osc2_range'), '?')}) | "
                f"VCF({'2-Pole' if feat.get('vcf_2pole') else '4-Pole'}, Cut={feat.get('vcf_cutoff')}, Res={feat.get('vcf_reso')}, "
                f"EnvD={feat.get('vcf_env_depth')}, Inv={int(feat.get('vcf_env_inv', False))}, KeyTrk={feat.get('vcf_key_track')}) | "
                f"HPF={feat.get('hpf_cutoff')} (Boost={int(feat.get('hpf_boost', False))}) | "
                f"ModSlots={feat.get('mod_slot_count')} | Seq={int(feat.get('seq_enable', False))}"
            )
        for r in by_preset[pid]:
            t_str = ", ".join(r.tags) if r.tags else "OK"
            lines.append(
                f"  - **Nota {r.note} (hold={r.hold_sec}s):** Score `{r.parity_score:.1f}%` | "
                f"Lvl `{r.rel_rms_err_db:+.1f}dB` | CentAtk `{r.cent_attack_oct_err:+.2f}oct` ({r.hw_cent_attack_hz:.0f} vs {r.sw_cent_attack_hz:.0f}Hz) | "
                f"CentSus `{r.cent_sustain_oct_err:+.2f}oct` ({r.hw_cent_sustain_hz:.0f} vs {r.sw_cent_sustain_hz:.0f}Hz) | "
                f"SusDrop(HW={r.sustain_drop_hw_db:.1f}dB, SW={r.sustain_drop_sw_db:.1f}dB) | "
                f"1/3OctMAE `{r.spec_third_oct_mae_db:.1f}dB` | Pitch `{r.pitch_err_cents:+.0f}c` | `{t_str}`"
            )
        lines.append("")

    return "\n".join(lines)
