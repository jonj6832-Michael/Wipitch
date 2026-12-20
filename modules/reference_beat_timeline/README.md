# 參考音軌拍點時間表模組

此模組只負責拍點分析，不需要和弦模組。輸入為單聲道浮點音訊與第一拍錨點，
輸出為逐拍時間表。所有時間欄位單位都是秒。

## Python API

```python
import soundfile as sf
from modules.reference_beat_timeline import BeatAnalysisConfig, analyze_beat_timeline

audio, sample_rate = sf.read("reference.wav", dtype="float32")
result = analyze_beat_timeline(audio, sample_rate, BeatAnalysisConfig(
    anchor_sec=0.5,
    bpm=120,
    meter="4/4",
    bpm_tolerance=0.05,
    instrument_profile="melody",
    rise_time_ms=130,
))
for row in result["rows"]:
    print(row["timeSec"], row["beatInBar"], row["confirmed"])
```

若來源為立體聲，呼叫端應先轉為單聲道。`audio` 接受一維 NumPy 陣列。

## 命令列

CLI 從標準輸入讀取 little-endian float32 單聲道 PCM，並將 JSON 寫到標準輸出：

```sh
python3 -m modules.reference_beat_timeline.cli \
  --sample-rate 16000 --anchor-sec 0.5 --bpm 120 --meter 4/4 \
  --bpm-tolerance 0.05 --instrument-profile melody --rise-time-ms 130 \
  < reference-f32le.pcm > beats.json
```

## 時間表格式

```json
{
  "schemaVersion": 1,
  "kind": "beatTimeline",
  "timeUnit": "seconds",
  "rows": [
    {
      "timeSec": 0.5,
      "barIndex": 0,
      "beatInBar": 1,
      "downbeat": true,
      "confirmed": true,
      "source": "librosa"
    }
  ],
  "summary": {
    "bpm": 120.0,
    "meter": "4/4",
    "anchorSec": 0.5,
    "barStartsSec": [0.5],
    "virtualBarStartsSec": [],
    "beatTimesSec": [0.5],
    "virtualBeatTimesSec": []
  }
}
```

`confirmed=false` 與 `source=predicted` 表示搜尋窗內沒有可信 Librosa 拍點，該列使用
前一個可信 BPM 推算。`barIndex` 從 0 開始，`beatInBar` 從 1 開始。
完整機器可讀定義見 [`schema.json`](./schema.json)。

## 主要設定

- `anchor_sec`：使用者確認的第一拍，不會被分析器移動。
- `bpm_tolerance`：下一拍依前一拍 BPM 搜尋的比例，例如 `0.05` 是 ±5%。
- `instrument_profile`：`melody` 或 `rhythm`。
- `rise_time_ms`：觸發時間，允許 32～500 ms；未指定時旋律為 130 ms、打擊為 32 ms。
- `onset_prominence`、`confirmation_threshold`：起音突出與可信門檻。
