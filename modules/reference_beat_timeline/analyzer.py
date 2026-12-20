"""Independent Librosa beat analyzer returning a versioned time table."""
from __future__ import annotations

from dataclasses import dataclass
import os
import tempfile

os.environ.setdefault("NUMBA_DISABLE_CACHING", "1")
os.environ.setdefault("NUMBA_CACHE_DIR", os.path.join(tempfile.gettempdir(), "wipitch-numba-cache"))
os.makedirs(os.environ["NUMBA_CACHE_DIR"], exist_ok=True)

import librosa
import numpy as np


@dataclass(frozen=True)
class BeatAnalysisConfig:
    anchor_sec: float
    bpm: float
    meter: str = "4/4"
    bpm_tolerance: float = 0.05
    onset_prominence: float = 0.65
    confirmation_threshold: float = 0.58
    instrument_profile: str = "melody"
    rise_time_ms: float | None = None


def normalized_feature(values: np.ndarray) -> np.ndarray:
    if values.size == 0:
        return values.astype(float, copy=True)
    ceiling = float(np.percentile(values, 95))
    if not np.isfinite(ceiling) or ceiling <= 1e-9:
        return np.zeros_like(values, dtype=float)
    return np.clip(values / ceiling, 0.0, 1.5)


def onset_envelope(audio: np.ndarray, sample_rate: int, hop_length: int,
                   profile: str, rise_time_ms: float | None = None) -> tuple[np.ndarray, float, float]:
    if profile not in ("rhythm", "melody"):
        raise ValueError("instrument profile must be rhythm or melody")
    rise_time_ms = (32.0 if profile == "rhythm" else 130.0) if rise_time_ms is None else rise_time_ms
    if not np.isfinite(rise_time_ms) or not 32 <= rise_time_ms <= 500:
        raise ValueError("rise time must be between 32 and 500 ms")
    rise_frames = max(1, round(rise_time_ms * sample_rate / (1000 * hop_length)))
    spectral = librosa.onset.onset_strength(
        y=audio, sr=sample_rate, hop_length=hop_length,
        lag=rise_frames if profile == "rhythm" else 2,
        max_size=1 if profile == "rhythm" else 3,
        aggregate=np.median,
    )
    if profile == "rhythm":
        return spectral, 1.0, 0.0
    rms = librosa.feature.rms(y=audio, frame_length=2048, hop_length=hop_length, center=True)[0]
    frame_count = min(spectral.size, rms.size)
    spectral, rms = spectral[:frame_count], rms[:frame_count]
    lookback = max(1, min(frame_count, rise_frames))
    previous = np.r_[np.repeat(rms[0] if rms.size else 0.0, lookback), rms[:-lookback]]
    slow_rise = np.maximum(0.0, rms - previous)
    combined = 0.55 * normalized_feature(spectral) + 0.45 * normalized_feature(slow_rise)
    if combined.size >= 3:
        combined = np.convolve(combined, np.array([0.2, 0.6, 0.2]), mode="same")
    return combined, 0.72, -0.06


def track_downbeats(onset: np.ndarray, sample_rate: int, hop_length: int, anchor: float,
                    initial_bpm: float, beats_per_bar: int, duration: float,
                    bpm_tolerance: float, prominence: float,
                    confirmation: float) -> tuple[list[float], list[float]]:
    """Compatibility helper retained for existing callers and tests."""
    if not (0 <= anchor < duration):
        return [], []
    tolerance = max(0.01, min(0.10, bpm_tolerance))
    interval = beats_per_bar * 60.0 / initial_bpm
    frame_times = librosa.frames_to_time(np.arange(onset.size), sr=sample_rate, hop_length=hop_length)
    peaks = np.flatnonzero((onset >= np.r_[onset[0], onset[:-1]]) &
                           (onset >= np.r_[onset[1:], onset[-1]])) if onset.size else np.array([], dtype=int)
    bars = [round(anchor, 6)]
    virtual: list[float] = []
    current = anchor
    while True:
        expected = current + interval
        earliest = current + interval / (1.0 + tolerance)
        latest = current + interval / (1.0 - tolerance)
        if earliest >= duration:
            break
        indices = peaks[(frame_times[peaks] >= earliest) & (frame_times[peaks] <= min(latest, duration))]
        ranked: list[tuple[float, float]] = []
        for index in indices:
            time_sec = float(frame_times[index])
            radius = max(1, round(sample_rate / hop_length * 0.5))
            local = onset[max(0, index - radius):min(onset.size, index + radius + 1)]
            mean, std = float(np.mean(local)), float(np.std(local))
            z = (float(onset[index]) - mean) / max(1e-7, std)
            if z < prominence:
                continue
            strength = min(1.0, z / max(1.5, prominence * 1.8))
            proximity = max(0.0, 1.0 - abs(time_sec - expected) / max(0.01, latest - earliest))
            ranked.append((0.72 * strength + 0.28 * proximity, time_sec))
        ranked.sort(reverse=True)
        best = ranked[0] if ranked else None
        ambiguous = best is not None and len(ranked) > 1 and best[0] - ranked[1][0] < 0.08
        if best is not None and best[0] >= confirmation and not ambiguous and best[1] > current + 0.05:
            interval, current = best[1] - current, best[1]
            bars.append(round(current, 6))
        else:
            current = expected
            bars.append(round(current, 6))
            virtual.append(round(current, 6))
        if current >= duration:
            bars.pop()
            if virtual and virtual[-1] >= duration:
                virtual.pop()
            break
    return bars, virtual


def track_beats(onset: np.ndarray, sample_rate: int, hop_length: int, anchor: float,
                initial_bpm: float, beats_per_bar: int, duration: float,
                bpm_tolerance: float, prominence: float,
                confirmation: float) -> tuple[list[float], list[float], list[float], list[float]]:
    if not (0 <= anchor < duration):
        return [], [], [], []
    tolerance = max(0.01, min(0.10, bpm_tolerance))
    period = 60.0 / initial_bpm
    _, frames = librosa.beat.beat_track(
        onset_envelope=onset, sr=sample_rate, hop_length=hop_length,
        bpm=initial_bpm, trim=False, sparse=True,
    )
    detected = librosa.frames_to_time(np.asarray(frames, dtype=int), sr=sample_rate, hop_length=hop_length)
    beats = [round(anchor, 6)]
    virtual: list[float] = []
    current = anchor
    frame_slack = hop_length / sample_rate
    while True:
        expected = current + period
        if expected >= duration:
            break
        earliest = current + period / (1.0 + tolerance) - frame_slack
        latest = current + period / (1.0 - tolerance) + frame_slack
        indices = np.flatnonzero((detected >= earliest) &
                                 (detected <= min(duration, latest)) &
                                 (detected > current + period * 0.35))
        ranked: list[tuple[float, float]] = []
        for candidate_index in indices:
            frame = int(frames[candidate_index])
            local_radius = max(1, round(sample_rate / hop_length * 0.5))
            local = onset[max(0, frame - local_radius):min(onset.size, frame + local_radius + 1)]
            mean, std = float(np.mean(local)), float(np.std(local))
            z = (float(onset[frame]) - mean) / max(1e-7, std)
            if z < prominence:
                continue
            strength = min(1.0, z / max(1.5, prominence * 1.8))
            scale = max(frame_slack, expected - earliest, latest - expected)
            proximity = max(0.0, 1.0 - abs(float(detected[candidate_index]) - expected) / scale)
            ranked.append((0.72 * strength + 0.28 * proximity, float(detected[candidate_index])))
        ranked.sort(reverse=True)
        best = ranked[0] if ranked else None
        ambiguous = best is not None and len(ranked) > 1 and best[0] - ranked[1][0] < 0.08
        if best is not None and best[0] >= confirmation and not ambiguous:
            period, current = best[1] - current, best[1]
            beats.append(round(current, 6))
        else:
            current = expected
            beats.append(round(current, 6))
            virtual.append(round(current, 6))
    bars = beats[::beats_per_bar]
    virtual_set = set(virtual)
    return beats, virtual, bars, [time for time in bars if time in virtual_set]


def analyze_beat_timeline(audio: np.ndarray, sample_rate: int,
                          config: BeatAnalysisConfig) -> dict:
    """Analyze mono float audio and return a portable beat time table."""
    audio = np.asarray(audio, dtype=np.float32).reshape(-1)
    duration = audio.size / sample_rate
    try:
        beats_per_bar = int(config.meter.split("/")[0])
    except (ValueError, IndexError):
        raise ValueError("meter must look like 4/4") from None
    if (audio.size == 0 or sample_rate <= 0 or not (30 <= config.bpm <= 300)
            or beats_per_bar not in (2, 3, 4)):
        raise ValueError("invalid beat analysis parameters")
    onset, prominence_scale, confirmation_offset = onset_envelope(
        audio, sample_rate, 512, config.instrument_profile, config.rise_time_ms,
    )
    beats, virtual_beats, bars, virtual_bars = track_beats(
        onset, sample_rate, 512, config.anchor_sec, config.bpm, beats_per_bar,
        duration, config.bpm_tolerance, config.onset_prominence * prominence_scale,
        max(0.30, config.confirmation_threshold + confirmation_offset),
    )
    virtual_set = set(virtual_beats)
    rows = [{
        "timeSec": time,
        "barIndex": index // beats_per_bar,
        "beatInBar": index % beats_per_bar + 1,
        "downbeat": index % beats_per_bar == 0,
        "confirmed": time not in virtual_set,
        "source": "librosa" if time not in virtual_set else "predicted",
    } for index, time in enumerate(beats)]
    measured = np.diff(np.asarray(beats, dtype=float))
    confirmed_intervals = [value for index, value in enumerate(measured)
                           if index + 1 < len(beats) and beats[index + 1] not in virtual_set]
    bpm_value = 60.0 / float(np.median(confirmed_intervals)) if confirmed_intervals else config.bpm
    return {
        "schemaVersion": 1,
        "kind": "beatTimeline",
        "timeUnit": "seconds",
        "rows": rows,
        "summary": {
            "bpm": bpm_value,
            "meter": config.meter,
            "anchorSec": config.anchor_sec,
            "barStartsSec": bars,
            "virtualBarStartsSec": virtual_bars,
            "beatTimesSec": beats,
            "virtualBeatTimesSec": virtual_beats,
        },
    }


def legacy_payload(timeline: dict) -> dict:
    """Translate the public time table to WiPitch's established HTTP payload."""
    summary = timeline["summary"]
    return {key: summary[key] for key in (
        "bpm", "anchorSec", "barStartsSec", "virtualBarStartsSec",
        "beatTimesSec", "virtualBeatTimesSec",
    )}
