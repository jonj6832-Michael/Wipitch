# 參考音軌和弦時間表模組

此模組只負責和弦分析，不會自行抓拍。呼叫端提供任意遞增的時間點，模組會分析
每個時間點至下一個時間點的音級與和弦。它可搭配拍點模組，也可使用其他程式產生的時間表。

## Python API

```python
import soundfile as sf
from modules.reference_chord_timeline import analyze_chord_timeline

audio, sample_rate = sf.read("reference.wav", dtype="float32")
result = analyze_chord_timeline(
    audio,
    sample_rate,
    beat_times_sec=[0.5, 1.0, 1.5, 2.0],
    fallback_beat_duration=0.5,
)
for row in result["rows"]:
    print(row["startSec"], row["endSec"], row["chord"], row["confidence"])
```

## 命令列

CLI 從標準輸入讀取 little-endian float32 單聲道 PCM：

```sh
python3 -m modules.reference_chord_timeline.cli \
  --sample-rate 16000 --beat-times '[0.5,1.0,1.5,2.0]' \
  --fallback-beat-duration 0.5 \
  < reference-f32le.pcm > chords.json
```

## 時間表格式

```json
{
  "schemaVersion": 1,
  "kind": "chordTimeline",
  "timeUnit": "seconds",
  "rows": [
    {
      "startSec": 0.5,
      "endSec": 1.0,
      "pitchClasses": [0, 4, 7],
      "pitchNames": ["C", "E", "G"],
      "chord": "C",
      "confidence": "high"
    }
  ],
  "summary": { "rowCount": 1 }
}
```

`pitchClasses` 使用 0=C 至 11=B。`confidence` 為 `high`、`low` 或 `null`；
`low` 表示可辨識主音與大／小三和弦，但完整和弦分類信心不足。`chord=null` 表示
該時間區間沒有足夠證據。最後一列使用 `fallback_beat_duration` 決定結束時間。
完整機器可讀定義見 [`schema.json`](./schema.json)。
