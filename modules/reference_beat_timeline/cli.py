"""Command-line entry point for the standalone beat timeline module."""
from __future__ import annotations

import argparse
import json
import sys

import numpy as np

from .analyzer import BeatAnalysisConfig, analyze_beat_timeline


def main() -> None:
    parser = argparse.ArgumentParser(description="Analyze raw mono float32 PCM into a beat time table")
    parser.add_argument("--sample-rate", type=int, required=True)
    parser.add_argument("--anchor-sec", type=float, required=True)
    parser.add_argument("--bpm", type=float, required=True)
    parser.add_argument("--meter", default="4/4")
    parser.add_argument("--bpm-tolerance", type=float, default=0.05)
    parser.add_argument("--onset-prominence", type=float, default=0.65)
    parser.add_argument("--confirmation-threshold", type=float, default=0.58)
    parser.add_argument("--instrument-profile", choices=("rhythm", "melody"), default="melody")
    parser.add_argument("--rise-time-ms", type=float, default=None)
    args = parser.parse_args()
    audio = np.frombuffer(sys.stdin.buffer.read(), dtype="<f4").astype(np.float32, copy=False)
    result = analyze_beat_timeline(audio, args.sample_rate, BeatAnalysisConfig(
        anchor_sec=args.anchor_sec, bpm=args.bpm, meter=args.meter,
        bpm_tolerance=args.bpm_tolerance, onset_prominence=args.onset_prominence,
        confirmation_threshold=args.confirmation_threshold,
        instrument_profile=args.instrument_profile, rise_time_ms=args.rise_time_ms,
    ))
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
