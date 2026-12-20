#!/usr/bin/env python3
"""WiPitch compatibility wrapper for the standalone chord timeline module."""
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

from modules.reference_chord_timeline.analyzer import (  # noqa: E402,F401
    PITCH_NAMES,
    TEMPLATES,
    analyze_chord_timeline,
    classify,
    legacy_payload,
)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--sample-rate", type=int, required=True)
    parser.add_argument("--beat-times", required=True)
    parser.add_argument("--fallback-beat-duration", type=float, default=0.5)
    args = parser.parse_args()
    audio = np.frombuffer(sys.stdin.buffer.read(), dtype="<f4").astype(np.float32, copy=False)
    timeline = analyze_chord_timeline(
        audio, args.sample_rate, [float(time) for time in json.loads(args.beat_times)],
        args.fallback_beat_duration,
    )
    print(json.dumps(legacy_payload(timeline), ensure_ascii=False))


if __name__ == "__main__":
    main()
