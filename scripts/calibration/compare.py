#!/usr/bin/env python3
"""Acoustical Audio A/B Parity & Comparison Engine.

Compares audio captured from the physical Behringer DeepMind 12 against
audio rendered by the ABDEep SynthEngine.
Calculates time-domain alignment, gain/RMS metrics, spectral centroid,
Welch power spectral density, and spectral cosine similarity.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Optional, Tuple, Dict, Any

import numpy as np
import soundfile as sf


@dataclass
class AlignmentMetrics:
    sample_offset: int
    time_offset_ms: float
    correlation_peak: float


@dataclass
class TimeMetrics:
    ref_peak_db: float
    cap_peak_db: float
    peak_delta_db: float
    ref_rms_db: float
    cap_rms_db: float
    rms_delta_db: float
    rmse: float
    residual_rms_db: float


@dataclass
class SpectralMetrics:
    ref_centroid_hz: float
    cap_centroid_hz: float
    centroid_oct_err: float
    spectral_cosine_sim: float
    low_band_delta_db: float
    mid_band_delta_db: float
    high_band_delta_db: float


@dataclass
class ParityReport:
    status: str            # "pass", "warn", "fail", "error"
    reason_code: str       # "WITHIN_TOLERANCE", "GAIN_MISMATCH", "SPECTRAL_DIVERGENCE", etc.
    composite_score: float # 0.0 to 100.0%
    alignment: AlignmentMetrics
    time: TimeMetrics
    spectral: SpectralMetrics
    notes: list[str]

    def to_dict(self) -> Dict[str, Any]:
        return {
            "status": self.status,
            "reason_code": self.reason_code,
            "composite_score": round(self.composite_score, 2),
            "alignment": {
                "sample_offset": self.alignment.sample_offset,
                "time_offset_ms": round(self.alignment.time_offset_ms, 2),
                "correlation_peak": round(self.alignment.correlation_peak, 4),
            },
            "time": {
                "ref_peak_db": round(self.time.ref_peak_db, 2),
                "cap_peak_db": round(self.time.cap_peak_db, 2),
                "peak_delta_db": round(self.time.peak_delta_db, 2),
                "ref_rms_db": round(self.time.ref_rms_db, 2),
                "cap_rms_db": round(self.time.cap_rms_db, 2),
                "rms_delta_db": round(self.time.rms_delta_db, 2),
                "rmse": round(self.time.rmse, 5),
                "residual_rms_db": round(self.time.residual_rms_db, 2),
            },
            "spectral": {
                "ref_centroid_hz": round(self.spectral.ref_centroid_hz, 1),
                "cap_centroid_hz": round(self.spectral.cap_centroid_hz, 1),
                "centroid_oct_err": round(self.spectral.centroid_oct_err, 3),
                "spectral_cosine_sim": round(self.spectral.spectral_cosine_sim, 2),
                "low_band_delta_db": round(self.spectral.low_band_delta_db, 2),
                "mid_band_delta_db": round(self.spectral.mid_band_delta_db, 2),
                "high_band_delta_db": round(self.spectral.high_band_delta_db, 2),
            },
            "notes": self.notes,
        }


def to_db(x: float, min_db: float = -120.0) -> float:
    return 20.0 * math.log10(max(x, 1e-6)) if x > 0 else min_db


def to_mono(audio: np.ndarray, channel: Optional[int] = None) -> np.ndarray:
    if audio.ndim == 1:
        mono = audio.copy()
    elif channel is not None and 0 <= channel < audio.shape[1]:
        mono = audio[:, channel].copy()
    else:
        mono = np.mean(audio, axis=1)
    # Remove DC bias from analog capture
    if len(mono) > 0:
        mono = mono - np.mean(mono)
    return mono


def detect_onset(mono: np.ndarray, threshold: float = 1e-3) -> int:
    idx = np.flatnonzero(np.abs(mono) > threshold)
    return int(idx[0]) if idx.size > 0 else -1


def align_signals(
    ref_mono: np.ndarray,
    cap_mono: np.ndarray,
    sr: int,
    max_lag_ms: float = 200.0,
) -> Tuple[int, float]:
    """Finds sample offset of cap relative to ref via cross-correlation."""
    max_lag = int(sr * (max_lag_ms / 1000.0))
    onset_ref = detect_onset(ref_mono)
    onset_cap = detect_onset(cap_mono)

    if onset_ref < 0 or onset_cap < 0:
        return 0, 0.0

    # Align coarsely to onsets
    rough_offset = onset_cap - onset_ref

    # Window 0.5s around onset for precise cross-correlation
    win_len = int(sr * 0.5)
    r_start = onset_ref
    r_end = min(len(ref_mono), r_start + win_len)
    ref_seg = ref_mono[r_start:r_end]

    c_start = max(0, onset_cap - int(sr * 0.05))
    c_end = min(len(cap_mono), c_start + win_len + int(sr * 0.1))
    cap_seg = cap_mono[c_start:c_end]

    if len(ref_seg) < 256 or len(cap_seg) < 256:
        return rough_offset, 0.0

    corr = np.correlate(cap_seg, ref_seg, mode="full")
    lag_idx = int(np.argmax(corr))
    peak_val = corr[lag_idx]
    norm = np.sqrt(np.sum(ref_seg ** 2) * np.sum(cap_seg ** 2)) + 1e-12
    norm_peak = float(peak_val / norm)

    refined_offset = (c_start + lag_idx - (len(ref_seg) - 1)) - r_start
    return refined_offset, norm_peak


def spectral_welch(mono: np.ndarray, sr: int, nfft: int = 4096, hop: int = 2048) -> Tuple[np.ndarray, np.ndarray]:
    """Computes Welch power spectral density over sustained segment."""
    onset = detect_onset(mono)
    if onset < 0 or len(mono) - onset < nfft:
        return np.array([]), np.array([])

    # Extract 1.0 second sustain segment starting 100ms after onset
    start = onset + int(sr * 0.1)
    end = min(len(mono), start + int(sr * 1.0))
    seg = mono[start:end]
    if len(seg) < nfft:
        return np.array([]), np.array([])

    w = np.hanning(nfft)
    acc = np.zeros(nfft // 2 + 1)
    count = 0
    for i in range(0, len(seg) - nfft + 1, hop):
        acc += np.abs(np.fft.rfft(seg[i : i + nfft] * w)) ** 2
        count += 1

    psd = acc / max(count, 1)
    freqs = np.fft.rfftfreq(nfft, 1.0 / sr)
    return freqs, psd


def compute_spectral_centroid(freqs: np.ndarray, psd: np.ndarray) -> float:
    if len(freqs) == 0 or np.sum(psd) < 1e-12:
        return 0.0
    return float(np.sum(freqs * psd) / (np.sum(psd) + 1e-12))


def compare_audio(
    ref_audio: np.ndarray, # Software ABDEep (Reference)
    cap_audio: np.ndarray, # Hardware DeepMind 12 (Capture)
    sr: int = 44100,
    normalize_for_diff: bool = True,
    channel: Optional[int] = 0, # Default to Channel L (Index 0) to avoid interface noise on Ch R
) -> ParityReport:
    """Performs full acoustical comparison and generates parity report."""
    notes = []

    ref_mono = to_mono(ref_audio, channel=channel)
    cap_mono = to_mono(cap_audio, channel=channel)

    # Basic level check
    ref_peak = float(np.max(np.abs(ref_mono))) if len(ref_mono) else 0.0
    cap_peak = float(np.max(np.abs(cap_mono))) if len(cap_mono) else 0.0
    ref_rms = float(np.sqrt(np.mean(ref_mono ** 2))) if len(ref_mono) else 0.0
    cap_rms = float(np.sqrt(np.mean(cap_mono ** 2))) if len(cap_mono) else 0.0

    ref_peak_db = to_db(ref_peak)
    cap_peak_db = to_db(cap_peak)
    ref_rms_db = to_db(ref_rms)
    cap_rms_db = to_db(cap_rms)

    peak_delta = cap_peak_db - ref_peak_db
    rms_delta = cap_rms_db - ref_rms_db

    if cap_peak < 1e-4:
        return ParityReport(
            status="error",
            reason_code="SILENT_CAPTURE",
            composite_score=0.0,
            alignment=AlignmentMetrics(0, 0.0, 0.0),
            time=TimeMetrics(ref_peak_db, cap_peak_db, peak_delta, ref_rms_db, cap_rms_db, rms_delta, 1.0, 0.0),
            spectral=SpectralMetrics(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0),
            notes=["Hardware capture signal is silent or below threshold (-80 dBFS)."],
        )

    # 1. Alignment
    offset, corr_peak = align_signals(ref_mono, cap_mono, sr)
    time_offset_ms = (offset / sr) * 1000.0
    alignment = AlignmentMetrics(offset, time_offset_ms, corr_peak)

    # 2. Time-domain shifted comparison
    if offset >= 0:
        c_aligned = cap_mono[offset:]
        r_aligned = ref_mono[: len(c_aligned)]
        c_aligned = c_aligned[: len(r_aligned)]
    else:
        r_aligned = ref_mono[-offset:]
        c_aligned = cap_mono[: len(r_aligned)]
        r_aligned = r_aligned[: len(c_aligned)]

    min_len = min(len(r_aligned), len(c_aligned))
    r_aligned = r_aligned[:min_len]
    c_aligned = c_aligned[:min_len]

    # Gain matching for residual RMSE
    gain_scale = (ref_rms / (cap_rms + 1e-9)) if normalize_for_diff else 1.0
    diff = r_aligned - (c_aligned * gain_scale)
    rmse = float(np.sqrt(np.mean(diff ** 2)))
    residual_rms_db = to_db(rmse)

    time_metrics = TimeMetrics(
        ref_peak_db,
        cap_peak_db,
        peak_delta,
        ref_rms_db,
        cap_rms_db,
        rms_delta,
        rmse,
        residual_rms_db,
    )

    # 3. Spectral analysis
    f_ref, psd_ref = spectral_welch(ref_mono, sr)
    f_cap, psd_cap = spectral_welch(cap_mono, sr)

    ref_cent = compute_spectral_centroid(f_ref, psd_ref)
    cap_cent = compute_spectral_centroid(f_cap, psd_cap)

    if ref_cent > 0 and cap_cent > 0:
        cent_oct_err = math.log2(cap_cent / ref_cent)
    else:
        cent_oct_err = 0.0

    # Spectral cosine similarity
    if len(psd_ref) > 0 and len(psd_cap) > 0:
        norm_r = np.linalg.norm(psd_ref) + 1e-12
        norm_c = np.linalg.norm(psd_cap) + 1e-12
        cos_sim = float(np.dot(psd_ref, psd_cap) / (norm_r * norm_c)) * 100.0
    else:
        cos_sim = 0.0

    # Tri-band energy comparison
    def band_energy(f, p, low, high):
        mask = (f >= low) & (f < high)
        return float(np.sum(p[mask])) if np.any(mask) else 1e-12

    low_r = band_energy(f_ref, psd_ref, 20, 250)
    low_c = band_energy(f_cap, psd_cap, 20, 250)
    mid_r = band_energy(f_ref, psd_ref, 250, 4000)
    mid_c = band_energy(f_cap, psd_cap, 250, 4000)
    high_r = band_energy(f_ref, psd_ref, 4000, 20000)
    high_c = band_energy(f_cap, psd_cap, 4000, 20000)

    low_delta = to_db(low_c) - to_db(low_r)
    mid_delta = to_db(mid_c) - to_db(mid_r)
    high_delta = to_db(high_c) - to_db(high_r)

    spectral_metrics = SpectralMetrics(
        ref_centroid_hz=ref_cent,
        cap_centroid_hz=cap_cent,
        centroid_oct_err=cent_oct_err,
        spectral_cosine_sim=cos_sim,
        low_band_delta_db=low_delta,
        mid_band_delta_db=mid_delta,
        high_band_delta_db=high_delta,
    )

    # 4. Composite Score & Verdict
    # Weightings:
    #   Spectral Cosine: 40%
    #   Centroid closeness (within 0.5 oct): 25%
    #   RMS closeness (within 3 dB): 20%
    #   Cross-correlation peak: 15%
    cent_score = max(0.0, 1.0 - (abs(cent_oct_err) / 0.5)) * 100.0
    rms_score = max(0.0, 1.0 - (abs(rms_delta) / 6.0)) * 100.0
    corr_score = max(0.0, corr_peak) * 100.0

    composite = (0.40 * cos_sim) + (0.25 * cent_score) + (0.20 * rms_score) + (0.15 * corr_score)
    composite = min(100.0, max(0.0, composite))

    status = "pass"
    reason = "WITHIN_TOLERANCE"

    if cos_sim < 75.0 or abs(cent_oct_err) > 0.6:
        status = "fail"
        reason = "SPECTRAL_DIVERGENCE"
        notes.append(f"Spectral cosine similarity {cos_sim:.1f}% or centroid divergence ({cent_oct_err:+.2f} oct) failed.")
    elif abs(rms_delta) > 8.0:
        status = "fail"
        reason = "GAIN_DIVERGENCE"
        notes.append(f"RMS delta ({rms_delta:+.1f} dB) exceeds tolerance threshold.")
    elif cos_sim < 88.0 or abs(cent_oct_err) > 0.35 or abs(rms_delta) > 4.5:
        status = "warn"
        reason = "MARGINAL_PARITY"
        notes.append("Parity within acceptable margins but exhibits slight acoustic divergence.")

    return ParityReport(
        status=status,
        reason_code=reason,
        composite_score=composite,
        alignment=alignment,
        time=time_metrics,
        spectral=spectral_metrics,
        notes=notes,
    )


def compare_files(ref_wav: str, cap_wav: str) -> ParityReport:
    """Reads two WAV files and runs comparison."""
    r_audio, r_sr = sf.read(ref_wav)
    c_audio, c_sr = sf.read(cap_wav)

    if r_sr != c_sr:
        return ParityReport(
            status="error",
            reason_code="SR_MISMATCH",
            composite_score=0.0,
            alignment=AlignmentMetrics(0, 0.0, 0.0),
            time=TimeMetrics(0, 0, 0, 0, 0, 0, 1.0, 0),
            spectral=SpectralMetrics(0, 0, 0, 0, 0, 0, 0),
            notes=[f"Sample rate mismatch: Reference={r_sr} Hz vs Capture={c_sr} Hz."],
        )

    return compare_audio(r_audio, c_audio, sr=r_sr)
