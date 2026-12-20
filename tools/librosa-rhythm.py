#!/usr/bin/env python3
"""WiPitch compatibility wrapper for the standalone beat timeline module."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

import numpy as np

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR if (SCRIPT_DIR / "modules").is_dir() else SCRIPT_DIR.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from modules.reference_beat_timeline.analyzer import (  # noqa: E402,F401
    BeatAnalysisConfig,
    analyze_beat_timeline,
    legacy_payload,
    normalized_feature,
    onset_envelope,
    track_beats,
    track_downbeats,
)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sample-rate", type=int, required=True)
    parser.add_argument("--anchor-sec", type=float, required=True)
    parser.add_argument("--bpm", type=float, required=True)
    parser.add_argument("--meter", required=True)
    parser.add_argument("--bpm-tolerance", type=float, default=0.05)
    parser.add_argument("--onset-prominence", type=float, default=0.65)
    parser.add_argument("--confirmation-threshold", type=float, default=0.58)
    parser.add_argument("--instrument-profile", choices=("rhythm", "melody"), default="melody")
    parser.add_argument("--rise-time-ms", type=float, default=None)
    args = parser.parse_args()
    audio = np.frombuffer(sys.stdin.buffer.read(), dtype="<f4").astype(np.float32, copy=False)
    timeline = analyze_beat_timeline(audio, args.sample_rate, BeatAnalysisConfig(
        anchor_sec=args.anchor_sec, bpm=args.bpm, meter=args.meter,
        bpm_tolerance=args.bpm_tolerance, onset_prominence=args.onset_prominence,
        confirmation_threshold=args.confirmation_threshold,
        instrument_profile=args.instrument_profile, rise_time_ms=args.rise_time_ms,
    ))
    print(json.dumps(legacy_payload(timeline), ensure_ascii=False))


if __name__ == "__main__":
    main()
