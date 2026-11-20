#!/usr/bin/env python3
"""LFO rate & waveform metrics for the A/B calibration suites.

The pitch/filter suites only compare level and spectral balance over the whole
take, which cannot tell 5 Hz from 12 Hz nor a triangle from a square. This
module extracts the *modulation series* of a take and measures:

1. Rate      - dominant frequency of the modulation series (FFT peak with
               parabolic interpolation) plus a confidence ratio, so an
               unreliable estimate is reported instead of guessed.
2. Depth     - peak-to-peak excursion of the series in octaves.
3. Shape     - one averaged modulation cycle, classified against the ideal
               sine / triangle / square / ramp templates and scored by its
               correlation with them.
4. Stability - correlation of each individual cycle against the averaged
               template (cycle-to-cycle repeatability).

The carrier used for the series is the frame-wise spectral centroid: it tracks
both pitch vibrato (harmonics shift with f0) and filter modulation (cutoff
moves the spectral balance), so one estimator serves every LFO test case.

Can be used standalone against an existing session directory::

    python scripts/calibration/lfo_metrics.py --session scratch/live/step4_...
"""

from __future__ import annotations

import argparse
import csv
import glob
import json
import os
import sys
from dataclasses import dataclass, asdict
from typing import Dict, List, Optional, Tuple

import numpy as np
import soundfile as sf

# ---------------------------------------------------------------------------
# Analysis constants
# ---------------------------------------------------------------------------

FRAME_WIN = 1024          # ~23 ms @ 44.1 kHz: enough resolution for 15 Hz LFOs
FRAME_HOP = 128           # ~2.9 ms: 5x oversampled against the fastest LFO
# Above ~20 Hz the 23 ms frame averages over a whole cycle and the modulation
# cancels itself out, so the fast rates are read from a second, short series.
# The window is carrier-specific: the filter tilt only needs the band energy, so
# 5.8 ms is enough and follows a cycle up to ~100 Hz, while the f0 tracker needs
# three cycles of the fundamental (11.6 ms at 261 Hz) or the tracked pitch jumps
# between frames and the series reads a spurious 90 Hz.
FAST_WINDOWS = {"vcf": (256, 64), "pitch": (512, 64)}   # (frame, hop)
TILT_BAND = (700.0, 5000.0)   # upper band whose energy tracks the filter modulation
PITCH_BAND = (70.0, 1200.0)   # fundamental search range for the pitch carrier
RATE_BAND = (0.25, 20.0)  # plausible LFO rates; keeps out drift and audio
# A short window cannot follow a rate it barely holds, so each carrier gets the
# band its own window supports rather than one shared fiction.
# The top of the fader travel is 65.4 Hz (lfo1_rate domain in the SSOT), so the
# band has to reach past it or the last bytes read a secondary peak instead.
FAST_RATE_BAND = {"vcf": (12.0, 120.0), "pitch": (12.0, 72.0)}
# Both windows are always measured and the one that actually sees the
# modulation wins, judged by the depth of its series. At 42 Hz the 23 ms frame
# averages the cycle out and reads 0.10 oct while the short one reads 0.16 oct;
# a 5 Hz square is the other way round, because its 3rd harmonic is the only
# thing inside the short band. A margin keeps a tie on the long, better window.
FAST_DEPTH_GAIN = 1.05
# A slow-window answer this close to the top of its band might be the residual
# of a much faster LFO; it is reported only if the short window agrees.
AMBIGUOUS_FROM_BAND = 0.75
# The short window can lock a period onto a noisy series (a filtered note whose
# level swings, a tracked f0 that jumps) and call it an LFO. Real takes repeat
# their cycle: the ones measured so far sit at 0.78-1.00, the artefacts at 0.27
# or below, so a fast reading also has to repeat itself.
FAST_MIN_STABILITY = 0.5
# Below this many samples per cycle the 48-point cycle template is mostly
# interpolation and cannot judge coherence either way.
MIN_SAMPLES_PER_CYCLE = 10.0
# Below this the take carries no usable modulation. A filter sweep is expected
# to move several octaves of tilt; a vibrato that does not exceed 2 % of an
# octave is inaudible and cannot be told apart from a static take.
MIN_MOD_DEPTH_OCT = {"vcf": 0.5, "pitch": 0.02}
ACF_MIN_PEAK = 0.3        # autocorrelation height needed to trust a period

CYCLE_POINTS = 48         # samples per normalised modulation cycle
ONSET_SKIP_SEC = 0.15     # attack transient is not part of the LFO cycle

# Hold used when a suite records an LFO: four cycles of the slowest point the
# audit exercises (rate byte 80, 0.45 Hz measured on the hardware) need ~9 s.
# At 1.2 s the same take holds half a cycle, the rate cannot be resolved and the
# old RMS check called it a pass anyway.
LFO_AUDIT_HOLD_SEC = 9.0

# Verdict thresholds on the HW/SW rate ratio.
RATE_PASS_OCT = 0.05      # ~3.5 %
RATE_WARN_OCT = 0.15      # ~11 %
# Depth is a far coarser quantity than rate: half an octave is already a
# different sound, but it is inside the spread of the analog hardware unit.
DEPTH_PASS_OCT = 0.50
DEPTH_FAIL_OCT = 1.50

SHAPE_TEMPLATES = ("sine", "triangle", "square", "saw_up", "saw_down")


# ---------------------------------------------------------------------------
# Data model
# ---------------------------------------------------------------------------

@dataclass
class LfoMetrics:
    """Measurements for one take (hardware or software)."""

    kind: str                     # "pitch" | "vcf"
    valid: bool                   # False when the series carries no clear LFO
    rate_hz: float
    rate_conf: float              # FFT peak / median of the in-band spectrum
    depth_oct: float              # log2 excursion of the modulation series
    shape: str                    # best matching ideal template
    shape_corr: float             # correlation with that template (0..1)
    shape_margin: float           # lead over the runner-up template
    stability: float              # mean cycle-to-template correlation (0..1)
    cycles_used: int
    template: List[float]         # normalised average cycle, CYCLE_POINTS long
    note: str = ""
    series_used: str = "long"     # which window measured the rate: long | fast

    def to_row(self) -> Dict[str, object]:
        row = asdict(self)
        row.pop("template")
        return {k: (round(v, 4) if isinstance(v, float) else v) for k, v in row.items()}


# ---------------------------------------------------------------------------
# Series extraction
# ---------------------------------------------------------------------------

def _mono(audio: np.ndarray) -> np.ndarray:
    x = np.asarray(audio, dtype=np.float64)
    if x.ndim > 1:
        x = x.mean(axis=1)
    return x


def _tilt_step(frame: np.ndarray, win: np.ndarray, band: np.ndarray) -> float:
    """Energy of the upper band in dB: the filter modulation carrier."""
    power = (np.abs(np.fft.rfft(frame * win)) ** 2)[band].sum()
    return 10.0 * np.log10(max(power, 1e-20))


def _pitch_step(frame: np.ndarray, win: np.ndarray, freqs: np.ndarray) -> float:
    """Fundamental in semitones: the pitch modulation carrier.

    The strongest spectral peak below PITCH_MAX_HZ is tracked with parabolic
    interpolation. Tracking the peak instead of the band energy matters: with the
    cutoff fully open, a 50-cent vibrato barely moves the 700-5000 Hz energy, and
    the 2026-11-10 takes read 0.02 oct of vibrato that was there all along.
    """
    spec = np.abs(np.fft.rfft(frame * win))
    band = (freqs >= PITCH_BAND[0]) & (freqs <= PITCH_BAND[1])
    if not band.any() or spec[band].max() <= 0.0:
        return 0.0
    idx = np.flatnonzero(band)
    peak = int(idx[np.argmax(spec[band])])
    hz = float(freqs[peak])
    if 0 < peak < len(spec) - 1:
        a, b, c = np.log(spec[peak - 1] + 1e-30), np.log(spec[peak] + 1e-30), np.log(spec[peak + 1] + 1e-30)
        denom = a - 2 * b + c
        if abs(denom) > 1e-12:
            hz += 0.5 * (a - c) / denom * (freqs[1] - freqs[0])
    return float(12.0 * np.log2(max(hz, 1e-9) / 261.6256))


def modulation_series(
    audio: np.ndarray,
    sr: int,
    kind: str = "vcf",
    pre_roll_sec: float = 0.0,
    hold_sec: Optional[float] = None,
    window: str = "long",
) -> Tuple[np.ndarray, float]:
    """Frame-wise modulation series, normalised to octaves.

    `kind` picks the carrier:

    * "vcf": energy of the 700-5000 Hz band in dB (3.01 dB = one octave), i.e.
      how open the filter is. A raw spectral centroid was measured against the
      2026-11-10 takes and read 0.01 oct on takes whose tilt swung 8 dB, because
      the stationary analog hiss anchors it. Subtracting the per-bin median
      instead recovers the depth but turns a sine into a square.
    * "pitch": tracked fundamental in semitones (12 per octave).

    `window` selects the analysis frame: "long" (1024/128) resolves the slow
    half of the range and "fast" (256/64) keeps a cycle from averaging out above
    ~20 Hz. The fast series is noisier, so it is only used when the slow one
    saturates.

    Returns (series_oct, frame_rate_hz). The onset transient and the release tail
    are excluded: neither belongs to the LFO cycle and both add a step that
    would dominate the rate FFT.
    """
    frame_win, frame_hop = (
        FAST_WINDOWS.get(kind, FAST_WINDOWS["vcf"])
        if window == "fast"
        else (FRAME_WIN, FRAME_HOP)
    )
    x = _mono(audio)
    win = np.hanning(frame_win)
    freqs = np.fft.rfftfreq(frame_win, 1.0 / sr)
    band = (freqs >= TILT_BAND[0]) & (freqs <= TILT_BAND[1])

    starts = range(0, max(len(x) - frame_win, 1), frame_hop)
    series = np.empty(len(starts), dtype=np.float64)
    energy = np.empty(len(starts), dtype=np.float64)
    for i, s in enumerate(starts):
        frame = x[s : s + frame_win]
        if len(frame) < frame_win:
            frame = np.pad(frame, (0, frame_win - len(frame)))
        energy[i] = 10.0 * np.log10(max(float(np.mean(frame ** 2)), 1e-20))
        if kind == "pitch":
            series[i] = _pitch_step(frame, win, freqs) / 12.0
        else:
            series[i] = _tilt_step(frame, win, band) / 3.0103

    fps = sr / frame_hop

    # Frames without signal carry no measurement: interpolate across them. The
    # gate is on the frame energy because the series itself is in octaves, where
    # a dB threshold would be meaningless.
    quiet = energy < float(energy.max()) - 60.0
    if quiet.all():
        return np.zeros(16), fps
    if quiet.any():
        idx = np.arange(len(series))
        series[quiet] = np.interp(idx[quiet], idx[~quiet], series[~quiet])

    start = int(max(pre_roll_sec, 0.0) * fps)
    end = len(series) if hold_sec is None else min(len(series), int((pre_roll_sec + hold_sec) * fps))
    start += int(ONSET_SKIP_SEC * fps)
    end = max(end, start + 8)
    return _trim_edges(series[start:end], energy[start:end]), fps


def _trim_edges(series: np.ndarray, energy: np.ndarray) -> np.ndarray:
    """Drop silent frames at the ends, never in the middle.

    A modulation that closes the filter leaves periodic dips that reach the
    noise floor: gating those by loudness would cut the take into slivers and
    hide the very thing being measured. Only a leading or trailing silence (the
    note has not started, or has already stopped) is trimmed.
    """
    if len(series) < 16:
        return series
    loud = np.flatnonzero(energy >= float(energy.max()) - 60.0)
    if len(loud) < 16:
        return series
    return series[int(loud[0]) : int(loud[-1]) + 1]


def _autocorr_rate(
    series: np.ndarray, fps: float, min_rate: float, max_rate: float
) -> Tuple[float, float]:
    """Period of the strongest autocorrelation peak inside the LFO band.

    The FFT struggles when a take holds only two LFO cycles: the window leakage
    lands in the lowest bins. Autocorrelation works from the period itself, so
    it recovers the rate of slow, plateau-shaped modulation such as a square.
    """
    n = len(series)
    if n < 16:
        return 0.0, 0.0
    centred = series - series.mean()
    size = 1 << int(np.ceil(np.log2(2 * n)))
    spec = np.fft.rfft(centred, size)
    acf = np.fft.irfft(spec * np.conj(spec), size)[:n]
    if acf[0] <= 0.0:
        return 0.0, 0.0
    acf = acf / acf[0]
    # The first peak after the correlation goes negative is the period: the
    # short-lag lobe before it belongs to the waveform, not to its repetition.
    neg = np.flatnonzero(acf < 0.0)
    lo = max(int(np.floor(fps / max_rate)), int(neg[0]) if len(neg) else 1)
    hi = int(np.ceil(fps / max(min_rate, 1e-6)))
    hi = min(hi, n - 2)
    if hi <= lo + 1:
        return 0.0, 0.0
    lag = lo + int(np.argmax(acf[lo:hi]))
    if acf[lag] < ACF_MIN_PEAK:
        return 0.0, 0.0
    # Parabolic refinement around the discrete peak.
    a, b, c = acf[lag - 1], acf[lag], acf[lag + 1]
    denom = a - 2 * b + c
    delta = 0.5 * (a - c) / denom if abs(denom) > 1e-12 else 0.0
    return float(fps / (lag + max(min(delta, 1.0), -1.0))), float(acf[lag])


def _narrowband_amp(series: np.ndarray, fps: float, rate_hz: float) -> float:
    """Peak-to-peak swing of the component at `rate_hz`, in octaves.

    A least-squares fit against one sinusoid plus a line ignores broadband
    noise, so it answers "is there really a modulation at this rate?" where the
    5..95 spread of the whole series only says how noisy the window is. A 5.8 ms
    frame brings about 2 oct of level noise with it; a fitted sinusoid brings
    none of that.
    """
    if rate_hz <= 0.0 or len(series) < 16:
        return 0.0
    n = len(series)
    t = np.arange(n, dtype=np.float64) / fps
    w = 2.0 * np.pi * rate_hz * t
    design = np.column_stack([np.sin(w), np.cos(w), np.ones(n), t - t.mean()])
    coef, *_ = np.linalg.lstsq(design, series, rcond=None)
    return float(2.0 * float(np.hypot(coef[0], coef[1])))


def _detrend(series: np.ndarray, fps: float) -> np.ndarray:
    """Remove the DC and the slow drift, keeping the LFO cycle intact.

    A moving average would subtract part of the modulation itself: at 1.5 Hz a
    0.5 s window eats most of the cycle and turns a sine into something closer
    to a ramp. A straight line only removes level drift.
    """
    if len(series) < 4:
        return series - series.mean() if len(series) else series
    idx = np.arange(len(series), dtype=np.float64)
    slope, intercept = np.polyfit(idx, series, 1)
    return series - (slope * idx + intercept)


# ---------------------------------------------------------------------------
# Rate estimation
# ---------------------------------------------------------------------------

def estimate_rate(
    series: np.ndarray,
    fps: float,
    min_rate_hz: Optional[float] = None,
    max_rate_hz: Optional[float] = None,
) -> Tuple[float, float]:
    """Dominant LFO rate in Hz and a confidence ratio for that estimate."""
    rate, conf, _ = _rate_detail(series, fps, min_rate_hz, max_rate_hz)
    return rate, conf


def _rate_detail(
    series: np.ndarray,
    fps: float,
    min_rate_hz: Optional[float] = None,
    max_rate_hz: Optional[float] = None,
) -> Tuple[float, float, bool]:
    """(rate_hz, conf, saturated) for the dominant component in the band.

    `min_rate_hz` raises the lower edge of the search band so that a component
    with fewer than two cycles inside the take (the slow decay of the amplifier
    envelope, for instance) cannot win the peak.

    `saturated` says the answer came from the edge of the band or from the
    autocorrelation fallback, i.e. the real rate may lie outside what this
    series can see. A rate that saturates is not wrong so much as unmeasured.
    """
    if len(series) < 16:
        return 0.0, 0.0, True

    detrended = _detrend(series, fps)
    if np.allclose(detrended, 0.0):
        return 0.0, 0.0, True

    n = len(detrended)
    pad = 1 << int(np.ceil(np.log2(n * 4)))
    spectrum = np.abs(np.fft.rfft(detrended * np.hanning(n), pad)) ** 2
    freqs = np.fft.rfftfreq(pad, 1.0 / fps)
    high = RATE_BAND[1] if max_rate_hz is None else max_rate_hz
    low = RATE_BAND[0] if min_rate_hz is None else max(RATE_BAND[0], min_rate_hz)
    band = (freqs >= low) & (freqs <= high)
    if not band.any():
        return 0.0, 0.0, True

    band_spec = spectrum[band]
    peak = int(np.argmax(band_spec))
    # The lowest band bin collects the residual ramp/drift of the window: a
    # peak sitting there is not an LFO rate. With only two cycles in the take,
    # Hann leakage can put a real LFO there too, so fall back to the period
    # that the autocorrelation sees.
    if peak == 0 or peak >= len(band_spec) - 1:
        acf_rate, acf_height = _autocorr_rate(detrended, fps, low, high)
        # The FFT peak/median ratio has no meaning for the autocorrelation, so
        # report a pass flag on the same magnitude scale instead: 0 when the
        # period did not clear ACF_MIN_PEAK, >100 when it did.
        return acf_rate, acf_height * 100.0, True
    median = float(np.median(band_spec)) or 1e-30
    conf = float(band_spec[peak] / median)

    # Parabolic interpolation over the log-spectrum for sub-bin resolution.
    peak_hz = freqs[band][peak]
    if 0 < peak < len(band_spec) - 1:
        a, b, c = (np.log(band_spec[peak - 1] + 1e-30),
                   np.log(band_spec[peak] + 1e-30),
                   np.log(band_spec[peak + 1] + 1e-30))
        denom = a - 2 * b + c
        if abs(denom) > 1e-12:
            delta = 0.5 * (a - c) / denom
            peak_hz *= 1.0 + delta * (freqs[1] - freqs[0]) / max(peak_hz, 1e-9)
    return float(peak_hz), conf, False


# ---------------------------------------------------------------------------
# Waveform shape
# ---------------------------------------------------------------------------

def _ideal_template(name: str) -> np.ndarray:
    t = np.linspace(0.0, 1.0, CYCLE_POINTS, endpoint=False)
    if name == "sine":
        v = np.sin(2 * np.pi * t)
    elif name == "triangle":
        v = 2.0 * np.abs(2.0 * (t - np.floor(t + 0.5))) - 1.0
        v = -v
    elif name == "square":
        v = np.where(t < 0.5, 1.0, -1.0)
    elif name == "saw_up":
        v = 2.0 * t - 1.0
    else:  # saw_down
        v = 1.0 - 2.0 * t
    v = v - v.mean()
    norm = np.linalg.norm(v)
    return v / norm if norm > 1e-12 else v


def _corr(a: np.ndarray, b: np.ndarray) -> float:
    na, nb = np.linalg.norm(a), np.linalg.norm(b)
    if na < 1e-12 or nb < 1e-12:
        return 0.0
    return float(np.dot(a, b) / (na * nb))


def _shape_corr(template: np.ndarray, ideal: np.ndarray) -> float:
    """Best correlation over cyclic phase and polarity.

    A measured cycle starts at an arbitrary phase, so an unshifted sine and a
    cosine are the same shape but correlate to zero. Shape comparison must be
    phase-blind (and polarity-blind: an inverted modulation is the same shape).
    """
    best = 0.0
    for shift in range(len(ideal)):
        rotated = np.roll(ideal, shift)
        best = max(best, abs(_corr(template, rotated)))
    return best


def cycle_analysis(
    series: np.ndarray, fps: float, rate_hz: float
) -> Tuple[np.ndarray, str, float, float, float, int]:
    """Average modulation cycle, its shape classification and its stability."""
    empty = np.zeros(CYCLE_POINTS)
    if rate_hz <= 0.0 or len(series) < 8:
        return empty, "none", 0.0, 0.0, 0.0, 0

    period = fps / rate_hz
    # A single cycle is enough to measure the rate, so the period may span the
    # whole take; only the shape needs a second repetition.
    if period < 4 or period > len(series) * 0.98:
        return empty, "none", 0.0, 0.0, 0.0, 0

    detrended = _detrend(series, fps)
    span = detrended.max() - detrended.min()
    if span <= 1e-12:
        return empty, "none", 0.0, 0.0, 0.0, 0
    normalised = detrended / (span / 2.0)

    n_cycles = int(len(normalised) // period)
    if n_cycles < 1:
        return empty, "none", 0.0, 0.0, 0.0, 0

    cycles = []
    for k in range(n_cycles):
        a = int(round(k * period))
        b = int(round((k + 1) * period))
        if b - a < 4:
            continue
        seg = normalised[a:b]
        cycles.append(np.interp(
            np.linspace(0.0, 1.0, CYCLE_POINTS, endpoint=False),
            np.linspace(0.0, 1.0, len(seg), endpoint=False),
            seg,
        ))
    if not cycles:
        return empty, "none", 0.0, 0.0, 0.0, 0

    stack = np.array(cycles)
    template = stack.mean(axis=0)
    template = template - template.mean()
    norm = np.linalg.norm(template)
    if norm < 1e-12:
        return empty, "none", 0.0, 0.0, 0.0, 0
    template = template / norm

    scores = sorted(
        ((_shape_corr(template, _ideal_template(name)), name) for name in SHAPE_TEMPLATES),
        reverse=True,
    )
    shape_corr, shape = scores[0]
    shape_margin = scores[0][0] - scores[1][0]

    # A vibrato whose cycle is symmetric in time is also matched by its own
    # mirror image; keep the label but never let the margin go negative.
    stability = float(np.mean([_corr(c - c.mean(), template) for c in stack]))
    return template, shape, float(shape_corr), float(shape_margin), stability, len(cycles)


# ---------------------------------------------------------------------------
# Per-take and pair analysis
# ---------------------------------------------------------------------------

def analyze_take(
    audio: np.ndarray,
    sr: int,
    kind: str,
    pre_roll_sec: float = 0.0,
    hold_sec: Optional[float] = None,
    fast_window: bool = True,
) -> LfoMetrics:
    series, fps = modulation_series(
        audio, sr, kind=kind, pre_roll_sec=pre_roll_sec, hold_sec=hold_sec
    )
    if len(series) < 16:
        return LfoMetrics(kind, False, 0.0, 0.0, 0.0, "none", 0.0, 0.0, 0.0, 0, [0.0] * CYCLE_POINTS)

    # One and a half cycles inside the take is the minimum for a peak to be an LFO rather
    # than the envelope drift that dominates a long window.
    min_rate = 1.5 * fps / max(len(series), 1)
    rate_hz, conf, saturated = _rate_detail(series, fps, min_rate_hz=min_rate)
    used = "long"
    long_ok = conf >= 4.0 and rate_hz > 0.0 and not saturated
    frate, fconf, fsat, fast_ok = 0.0, 0.0, True, False
    # The series is already in octaves, so the 5..95 spread is the depth.
    p5, p95 = np.percentile(series, [5, 95])
    depth_oct = float(max(p95 - p5, 0.0))

    # The same take read through the short window. Above ~20 Hz this is the only
    # one that sees the cycle at all; below it, it is the one that sees the
    # carrier's harmonics, and its depth gives that away.
    if fast_window:
        fband = FAST_RATE_BAND.get(kind, FAST_RATE_BAND["vcf"])
        fseries, ffps = modulation_series(
            audio, sr, kind=kind, pre_roll_sec=pre_roll_sec, hold_sec=hold_sec,
            window="fast",
        )
        if len(fseries) >= 16:
            fmin = max(fband[0], 1.5 * ffps / len(fseries))
            frate, fconf, fsat = _rate_detail(
                fseries, ffps, min_rate_hz=fmin, max_rate_hz=fband[1]
            )
            fp5, fp95 = np.percentile(fseries, [5, 95])
            fdepth = float(max(fp95 - fp5, 0.0))
            fast_ok = fconf >= 4.0 and frate > 0.0 and not fsat and frate >= fband[0]
            fast_amp = _narrowband_amp(fseries, ffps, frate) if fast_ok else 0.0
            long_amp = _narrowband_amp(series, fps, rate_hz) if long_ok else 0.0
            if fast_ok and (not long_ok or fast_amp > long_amp * FAST_DEPTH_GAIN):
                series, fps = fseries, ffps
                rate_hz, conf, used, depth_oct = frate, fconf, "fast", fdepth

    # Nothing above ~15 Hz is reported without the short window backing it.
    if used == "long" and long_ok and rate_hz >= RATE_BAND[1] * AMBIGUOUS_FROM_BAND:
        confirmed = fast_ok and abs(float(np.log2(frate / rate_hz))) <= 0.2
        if not confirmed:
            conf = 0.0

    template, shape, shape_corr, margin, stability, cycles = cycle_analysis(series, fps, rate_hz)
    # One cycle is enough to measure the rate; two are needed to trust a shape.
    valid = bool(conf >= 4.0 and rate_hz > 0.0 and cycles >= 1)
    if (
        used == "fast"
        and stability < FAST_MIN_STABILITY
        and fps / max(rate_hz, 1e-9) >= MIN_SAMPLES_PER_CYCLE
    ):
        valid = False
    if cycles < 2:
        shape = "none"

    return LfoMetrics(
        kind=kind,
        valid=valid,
        rate_hz=rate_hz,
        rate_conf=conf,
        depth_oct=depth_oct,
        shape=shape if valid else "none",
        shape_corr=shape_corr,
        shape_margin=margin,
        stability=stability,
        cycles_used=cycles,
        template=template.tolist(),
        series_used=used,
    )


def hold_for_rate_bytes(rate_byte: int) -> float:
    """Recording hold that resolves the rate of this LFO byte setting.

    The hardware curve is slow at the bottom (byte 90 -> 0.56 Hz, byte 40 ->
    0.39 Hz measured 2026-11-10) and rises steeply above byte 150, so the floor
    is set by the slow end and the fast end is well over-sampled.
    """
    if rate_byte >= 150:
        return max(LFO_AUDIT_HOLD_SEC / 2.0, 4.0)
    return LFO_AUDIT_HOLD_SEC


def compare_lfo_pair(
    hw_audio: np.ndarray,
    sw_audio: np.ndarray,
    sr: int,
    kind: str,
    pre_roll_sec: float = 0.0,
    hold_sec: Optional[float] = None,
) -> Dict[str, object]:
    """Rate/shape/depth comparison of one hardware/software pair."""
    hw = analyze_take(hw_audio, sr, kind, pre_roll_sec, hold_sec)
    sw = analyze_take(sw_audio, sr, kind, pre_roll_sec, hold_sec)

    pair: Dict[str, object] = {
        "kind": kind,
        "hw": hw,
        "sw": sw,
        "rate_hw_hz": hw.rate_hz,
        "rate_sw_hz": sw.rate_hz,
        "rate_ratio_oct": 0.0,
        "rate_verdict": "n/a",
        "depth_hw_oct": hw.depth_oct,
        "depth_sw_oct": sw.depth_oct,
        "depth_diff_oct": 0.0,
        "shape_hw": hw.shape,
        "shape_sw": sw.shape,
        "shape_match": False,
        "cycle_corr": 0.0,
        "verdict": "n/a",
        "fast_series": hw.series_used == "fast" or sw.series_used == "fast",
        "notes": [],
    }

    # A flat take is a measurement in its own right: say so instead of
    # pretending the noise floor has a rate.
    min_depth = MIN_MOD_DEPTH_OCT.get(kind, 0.5)
    static = [side for side, m in (("HW", hw), ("SW", sw))
              if m.depth_oct < min_depth]
    if static:
        pair["notes"].append(
            "modulacion no detectable en " + "/".join(static)
            + f" (HW {hw.depth_oct:.3f} oct, SW {sw.depth_oct:.3f} oct)"
        )

    if not hw.valid or not sw.valid:
        # A slow LFO inside a short take still yields a usable depth even when
        # neither the FFT nor the autocorrelation can lock the period: report
        # the depth comparison instead of throwing the take away.
        if not static and hw.depth_oct >= min_depth and sw.depth_oct >= min_depth:
            diff = hw.depth_oct - sw.depth_oct
            pair["depth_diff_oct"] = diff
            # Depth alone never earns a PASS: a modulation at half the speed and
            # with the wrong shape has the same depth, and that is precisely the
            # case the RMS check used to wave through. Unresolved rate is a warn
            # (measure again with a faster LFO or a longer hold), not a green.
            if abs(diff) > DEPTH_FAIL_OCT:
                pair["verdict"] = "fail"
            else:
                pair["verdict"] = "warn"
            pair["notes"].append(
                f"tasa no resuelta (ventana corta, conf HW={hw.rate_conf:.1f}, "
                f"SW={sw.rate_conf:.1f}); solo profundidad, repetir con LFO mas rapido "
                f"o hold mas largo"
            )
            return pair
        if not static:
            pair["notes"].append(
                f"serie no fiable (conf HW={hw.rate_conf:.1f}, SW={sw.rate_conf:.1f}, "
                f"ciclos {hw.cycles_used}/{sw.cycles_used})"
            )
        pair["verdict"] = "static" if static else "no_data"
        return pair

    ratio = float(np.log2(max(hw.rate_hz, 1e-9) / max(sw.rate_hz, 1e-9)))
    pair["rate_ratio_oct"] = ratio
    if abs(ratio) <= RATE_PASS_OCT:
        pair["rate_verdict"] = "pass"
    elif abs(ratio) <= RATE_WARN_OCT:
        pair["rate_verdict"] = "warn"
    else:
        pair["rate_verdict"] = "fail"

    pair["depth_diff_oct"] = hw.depth_oct - sw.depth_oct

    hw_t, sw_t = np.array(hw.template), np.array(sw.template)
    cycle_corr = _shape_corr(hw_t - hw_t.mean(), sw_t - sw_t.mean())
    pair["cycle_corr"] = cycle_corr
    shape_known = hw.shape != "none" and sw.shape != "none"
    same_shape = shape_known and hw.shape == sw.shape
    pair["shape_match"] = same_shape

    # The pair verdict requires both the speed and the cycle to agree, but when
    # the take is too short for two cycles the rate still stands on its own.
    if not shape_known:
        pair["notes"].append(
            f"forma no resuelta (ciclos {hw.cycles_used}/{sw.cycles_used} < 2)"
        )
        pair["verdict"] = pair["rate_verdict"]
    elif pair["rate_verdict"] == "pass" and same_shape and cycle_corr >= 0.90:
        pair["verdict"] = "pass"
    elif pair["rate_verdict"] == "fail" or (not same_shape and cycle_corr < 0.80):
        pair["verdict"] = "fail"
    else:
        pair["verdict"] = "warn"

    # Agreeing on speed and shape does not excuse the depth: an engine that
    # tracks the hardware at a fifth of the vibrato depth is a real defect, and
    # the RMS check used to hide it behind an equal level.
    if pair["verdict"] != "fail" and abs(pair["depth_diff_oct"]) > DEPTH_PASS_OCT:
        pair["verdict"] = (
            "fail" if abs(pair["depth_diff_oct"]) > DEPTH_FAIL_OCT else "warn"
        )

    if shape_known and not same_shape:
        pair["notes"].append(f"forma distinta ({hw.shape} vs {sw.shape})")
    if abs(pair["depth_diff_oct"]) > 0.5:
        pair["notes"].append(f"profundidad {pair['depth_diff_oct']:+.2f} oct")
    return pair


def format_pair_line(test_id: str, pair: Dict[str, object]) -> str:
    """One console line per pair, matching the suite's existing style."""
    if pair["verdict"] in ("no_data", "static"):
        tag = "NO DATA" if pair["verdict"] == "no_data" else "STATIC"
        return f"    LFO {test_id:6s} -> [{tag}] {'; '.join(pair['notes'])}"
    rate_txt = (
        f"Rate HW {pair['rate_hw_hz']:5.2f} Hz / SW {pair['rate_sw_hz']:5.2f} Hz "
        f"({pair['rate_ratio_oct']:+5.2f} oct)"
        if pair["rate_hw_hz"] > 0.0 and pair["rate_sw_hz"] > 0.0
        else "Rate no resuelta"
    )
    return (
        f"    LFO {test_id:6s} -> [{str(pair['verdict']).upper():4s}] "
        f"{rate_txt} | "
        f"Depth {pair['depth_hw_oct']:4.2f}/{pair['depth_sw_oct']:4.2f} oct | "
        f"Shape {pair['shape_hw']:8s}/{pair['shape_sw']:8s} corr {pair['cycle_corr']:+.2f}"
        + (" | serie corta" if pair.get("fast_series") else "")
        + (f" | {'; '.join(pair['notes'])}" if pair["notes"] else "")
    )


def lfo_report_lines(rows: List[Tuple[str, str, Dict[str, object]]]) -> List[str]:
    """Markdown section with the rate/waveform table."""
    lines = [
        "",
        "## LFO rate & waveform (modulation series)",
        "",
        "Serie = centroide espectral por trama (23 ms / salto 2.9 ms). Tasa = pico FFT con",
        "interpolación parabólica; `conf` = pico/mediana de la banda (bajo = no fiable).",
        "Forma = plantilla de ciclo medio contra seno/triángulo/cuadrado/rampa; `corr` es la",
        "correlación del ciclo HW contra el ciclo SW.",
        "",
        "| Test | Nombre | Tasa HW | Tasa SW | Ratio | Prof. HW | Prof. SW | Forma HW | Forma SW | Corr ciclo | Veredicto |",
        "|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for test_id, name, pair in rows:
        if pair["verdict"] in ("no_data", "static"):
            tag = "NO DATA" if pair["verdict"] == "no_data" else "STATIC"
            lines.append(
                f"| `{test_id}` | {name} | — | — | — | "
                f"{pair['depth_hw_oct']:.2f} oct | {pair['depth_sw_oct']:.2f} oct | "
                f"— | — | — | {tag}: {'; '.join(pair['notes'])} |"
            )
            continue
        lines.append(
            f"| `{test_id}` | {name} | {pair['rate_hw_hz']:.2f} Hz | {pair['rate_sw_hz']:.2f} Hz | "
            f"{pair['rate_ratio_oct']:+.2f} oct | {pair['depth_hw_oct']:.2f} oct | {pair['depth_sw_oct']:.2f} oct | "
            f"{pair['shape_hw']} | {pair['shape_sw']} | {pair['cycle_corr']:+.2f} | "
            f"**{str(pair['verdict']).upper()}** |"
        )
    lines.append("")
    return lines


def write_lfo_report(path: str, rows: List[Tuple[str, str, Dict[str, object]]]) -> None:
    """Append a rate/waveform table to the suite's markdown report."""
    with open(path, "a", encoding="utf-8") as f:
        f.write("\n".join(lfo_report_lines(rows)) + "\n")


def write_lfo_csv(path: str, rows: List[Tuple[str, str, Dict[str, object]]]) -> None:
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "test_id", "name", "kind", "rate_hw_hz", "rate_sw_hz", "rate_ratio_oct",
            "rate_hw_conf", "rate_sw_conf", "depth_hw_oct", "depth_sw_oct", "depth_diff_oct",
            "shape_hw", "shape_sw", "shape_corr_hw", "shape_corr_sw", "cycle_corr",
            "stability_hw", "stability_sw", "verdict",
        ])
        for test_id, name, pair in rows:
            hw, sw = pair["hw"], pair["sw"]
            writer.writerow([
                test_id, name, pair["kind"],
                f"{pair['rate_hw_hz']:.4f}", f"{pair['rate_sw_hz']:.4f}", f"{pair['rate_ratio_oct']:+.4f}",
                f"{hw.rate_conf:.2f}", f"{sw.rate_conf:.2f}",
                f"{pair['depth_hw_oct']:.4f}", f"{pair['depth_sw_oct']:.4f}", f"{pair['depth_diff_oct']:+.4f}",
                pair["shape_hw"], pair["shape_sw"],
                f"{hw.shape_corr:.3f}", f"{sw.shape_corr:.3f}", f"{pair['cycle_corr']:+.3f}",
                f"{hw.stability:.3f}", f"{sw.stability:.3f}", pair["verdict"],
            ])


# ---------------------------------------------------------------------------
# Standalone analysis of an existing session
# ---------------------------------------------------------------------------

DEFAULT_KINDS = {
    "LFO_01": "pitch", "LFO_02": "pitch", "LFO_03": "pitch",
    "LFO_04": "vcf", "LFO_05": "vcf", "LFO_06": "vcf", "LFO_07": "vcf",
    "LFO_08": "vcf",
}


def analyze_session(session_dir: str, hold_by_id: Optional[Dict[str, float]] = None) -> int:
    """Recompute the LFO metrics of a recorded session (no MIDI, no render)."""
    wav_hw = sorted(glob.glob(os.path.join(session_dir, "wav_hw", "*.wav")))
    if not wav_hw:
        print(f"[ERROR] No hay tomas HW en {session_dir}/wav_hw")
        return 1

    rows = []
    for path in wav_hw:
        test_id = os.path.basename(path).split("_n")[0]
        kind = DEFAULT_KINDS.get(test_id)
        if kind is None:
            continue
        sw_path = glob.glob(os.path.join(session_dir, "wav_sw", f"{os.path.basename(path)}"))
        if not sw_path:
            print(f"[WARN] {test_id}: falta la toma SW")
            continue
        hw_audio, sr = sf.read(path)
        sw_audio, _ = sf.read(sw_path[0])
        hold = (hold_by_id or {}).get(test_id)
        pair = compare_lfo_pair(hw_audio, sw_audio, sr, kind, pre_roll_sec=0.1, hold_sec=hold)
        rows.append((test_id, test_id, pair))
        print(format_pair_line(test_id, pair))

    if not rows:
        print("[ERROR] Ninguna comparación LFO pudo calcularse.")
        return 1

    out_md = os.path.join(session_dir, "LFO_METRICS.md")
    out_csv = os.path.join(session_dir, "lfo_metrics.csv")
    write_lfo_report(out_md, rows)
    write_lfo_csv(out_csv, rows)
    print(f"\n-> {out_md}\n-> {out_csv}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="LFO rate & waveform metrics")
    parser.add_argument("--session", required=True, help="Directorio de sesión con wav_hw/ y wav_sw/")
    parser.add_argument("--holds", default=None,
                        help="JSON opcional {test_id: hold_sec} para recortar la parte sostenida")
    args = parser.parse_args()

    holds = json.load(open(args.holds, encoding="utf-8")) if args.holds else None
    return analyze_session(args.session, holds)


if __name__ == "__main__":
    sys.exit(main())
