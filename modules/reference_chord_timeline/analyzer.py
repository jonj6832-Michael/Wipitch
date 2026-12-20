"""Independent Librosa chord analyzer returning a versioned time table."""
from __future__ import annotations

import os
import tempfile

os.environ.setdefault("NUMBA_DISABLE_CACHING", "1")
os.environ.setdefault("NUMBA_CACHE_DIR", os.path.join(tempfile.gettempdir(), "wipitch-numba-cache"))
os.makedirs(os.environ["NUMBA_CACHE_DIR"], exist_ok=True)

import librosa
import numpy as np

PITCH_NAMES = ("C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B")
TEMPLATES = {
    "": (0, 4, 7), "m": (0, 3, 7), "dim": (0, 3, 6), "aug": (0, 4, 8),
    "sus2": (0, 2, 7), "sus4": (0, 5, 7), "7": (0, 4, 7, 10),
    "maj7": (0, 4, 7, 11), "m7": (0, 3, 7, 10),
}


def classify(chroma: np.ndarray) -> tuple[list[int], list[str], str | None, str | None]:
    chroma = np.maximum(chroma, 0.0)
    peak, total = float(chroma.max(initial=0.0)), float(chroma.sum())
    if peak <= 1e-8 or total <= 1e-8:
        return [], [], None, None
    active = np.flatnonzero((chroma >= peak * 0.34) & (chroma >= total * 0.065))
    active = sorted(active.tolist(), key=lambda index: float(chroma[index]), reverse=True)[:5]
    active.sort()
    names = [PITCH_NAMES[index] for index in active]
    if len(active) == 1:
        return active, names, PITCH_NAMES[active[0]], "high"

    best: tuple[float, int, str] | None = None
    triads: list[tuple[float, int, str]] = []
    normalized = chroma / peak
    for root in range(12):
        for suffix, intervals in TEMPLATES.items():
            members = {(root + interval) % 12 for interval in intervals}
            values = np.array([normalized[index] for index in members])
            matches = sum(index in members for index in active)
            missing, extra = len(members) - matches, len(active) - matches
            outside = sum(float(normalized[index]) for index in range(12) if index not in members)
            score = (float(values.mean()) * 0.56 + float(values.min()) * 0.18
                     + float(normalized[root]) * 0.14 - outside * 0.018
                     - missing * 0.10 - extra * 0.07 - max(0, len(members) - 3) * 0.025)
            candidate = (score, root, suffix)
            if best is None or candidate[0] > best[0]:
                best = candidate
            if suffix in ("", "m"):
                triads.append(candidate)
    if best is not None and best[0] >= 0.34:
        return active, names, f"{PITCH_NAMES[best[1]]}{best[2]}", "high"

    triads.sort(reverse=True)
    if triads:
        score, root, suffix = triads[0]
        third = (root + (3 if suffix == "m" else 4)) % 12
        fifth = (root + 7) % 12
        root_strength, third_strength, fifth_strength = normalized[root], normalized[third], normalized[fifth]
        runner_score = triads[1][0] if len(triads) > 1 else -1.0
        if (score >= 0.22 and root_strength >= 0.45 and third_strength >= 0.25
                and fifth_strength >= 0.20 and sum(index in {root, third, fifth} for index in active) >= 2
                and score - runner_score >= 0.025):
            return active, names, f"{PITCH_NAMES[root]}{suffix}", "low"
    return active, names, None, None


def analyze_chord_timeline(audio: np.ndarray, sample_rate: int,
                           beat_times_sec: list[float],
                           fallback_beat_duration: float = 0.5) -> dict:
    """Analyze each supplied time interval and return a portable chord table."""
    audio = np.asarray(audio, dtype=np.float32).reshape(-1)
    beat_times = [float(time) for time in beat_times_sec]
    if sample_rate <= 0 or fallback_beat_duration <= 0:
        raise ValueError("invalid chord analysis parameters")
    if any(not np.isfinite(time) or time < 0 for time in beat_times):
        raise ValueError("beat times must be finite non-negative seconds")
    if any(current <= previous for previous, current in zip(beat_times, beat_times[1:])):
        raise ValueError("beat times must be strictly increasing")
    if audio.size == 0 or not beat_times:
        return {"schemaVersion": 1, "kind": "chordTimeline", "timeUnit": "seconds", "rows": [],
                "summary": {"rowCount": 0}}

    chroma = librosa.feature.chroma_cqt(
        y=audio, sr=sample_rate, hop_length=512, n_chroma=12, tuning=None, norm=2.0,
    )
    duration = audio.size / sample_rate
    rows = []
    for index, start in enumerate(beat_times):
        end = beat_times[index + 1] if index + 1 < len(beat_times) else min(
            duration, start + fallback_beat_duration,
        )
        frame_start = max(0, int(np.floor(start * sample_rate / 512)))
        frame_end = min(chroma.shape[1], max(frame_start + 1, int(np.ceil(end * sample_rate / 512))))
        vector = chroma[:, frame_start:frame_end].mean(axis=1) if frame_start < chroma.shape[1] else np.zeros(12)
        classes, names, chord, confidence = classify(vector)
        row = {
            "startSec": start,
            "endSec": end,
            "pitchClasses": classes,
            "pitchNames": names,
            "chord": chord,
            "confidence": confidence,
        }
        rows.append(row)
    return {
        "schemaVersion": 1,
        "kind": "chordTimeline",
        "timeUnit": "seconds",
        "rows": rows,
        "summary": {"rowCount": len(rows)},
    }


def legacy_payload(timeline: dict) -> list[dict]:
    """Translate the public time table to WiPitch's established HTTP payload."""
    result = []
    for row in timeline["rows"]:
        legacy = {"timeSec": row["startSec"], "pitchClasses": row["pitchClasses"],
                  "pitchNames": row["pitchNames"]}
        if row["chord"] is not None:
            legacy["chord"] = row["chord"]
            legacy["chordConfidence"] = row["confidence"]
        result.append(legacy)
    return result
