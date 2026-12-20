"""Integration checks for the two standalone reference-analysis modules."""
from __future__ import annotations

import json
from pathlib import Path
import subprocess
import sys

import numpy as np

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT))

from modules.reference_beat_timeline import BeatAnalysisConfig, analyze_beat_timeline
from modules.reference_chord_timeline import analyze_chord_timeline

sample_rate = 16000
duration = 4.0
time = np.arange(round(sample_rate * duration), dtype=np.float32) / sample_rate

rhythm_audio = np.zeros(time.size, dtype=np.float32)
for beat in np.arange(0.5, duration, 0.5):
    first = round(beat * sample_rate)
    rhythm_audio[first:first + 80] += np.hanning(160)[:80].astype(np.float32)
beat_table = analyze_beat_timeline(rhythm_audio, sample_rate, BeatAnalysisConfig(
    anchor_sec=0.5, bpm=120, meter="4/4", instrument_profile="rhythm", rise_time_ms=32,
))
assert beat_table["kind"] == "beatTimeline" and beat_table["timeUnit"] == "seconds"
assert beat_table["rows"][0]["timeSec"] == 0.5
assert beat_table["rows"][0]["beatInBar"] == 1 and beat_table["rows"][0]["downbeat"]

chord_audio = sum(0.25 * np.sin(2 * np.pi * frequency * time)
                  for frequency in (261.63, 329.63, 392.0)).astype(np.float32)
chord_table = analyze_chord_timeline(chord_audio, sample_rate, [0.0, 1.0, 2.0], 1.0)
assert chord_table["kind"] == "chordTimeline" and chord_table["timeUnit"] == "seconds"
assert chord_table["rows"][0]["startSec"] == 0.0 and chord_table["rows"][0]["endSec"] == 1.0
assert chord_table["rows"][0]["chord"] == "C"

beat_cli = subprocess.run([
    sys.executable, "-m", "modules.reference_beat_timeline.cli",
    "--sample-rate", str(sample_rate), "--anchor-sec", "0.5", "--bpm", "120",
    "--meter", "4/4", "--instrument-profile", "rhythm", "--rise-time-ms", "32",
], cwd=ROOT, input=rhythm_audio.astype("<f4").tobytes(), capture_output=True, check=True)
assert json.loads(beat_cli.stdout)["kind"] == "beatTimeline"

chord_cli = subprocess.run([
    sys.executable, "-m", "modules.reference_chord_timeline.cli",
    "--sample-rate", str(sample_rate), "--beat-times", "[0,1,2]",
    "--fallback-beat-duration", "1",
], cwd=ROOT, input=chord_audio.astype("<f4").tobytes(), capture_output=True, check=True)
assert json.loads(chord_cli.stdout)["rows"][0]["chord"] == "C"

print("PASS: beat and chord modules expose independent APIs, CLIs and versioned time tables")
