"""Command-line entry point for the standalone chord timeline module."""
from __future__ import annotations

import argparse
import json
import sys

import numpy as np

from .analyzer import analyze_chord_timeline


def main() -> None:
    parser = argparse.ArgumentParser(description="Analyze raw mono float32 PCM into a chord time table")
    parser.add_argument("--sample-rate", type=int, required=True)
    parser.add_argument("--beat-times", required=True, help="JSON array of seconds")
    parser.add_argument("--fallback-beat-duration", type=float, default=0.5)
    args = parser.parse_args()
    audio = np.frombuffer(sys.stdin.buffer.read(), dtype="<f4").astype(np.float32, copy=False)
    result = analyze_chord_timeline(audio, args.sample_rate,
                                    [float(time) for time in json.loads(args.beat_times)],
                                    args.fallback_beat_duration)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
