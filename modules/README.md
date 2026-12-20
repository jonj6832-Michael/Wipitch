# 參考音軌分析模組

此目錄包含兩個彼此獨立的 Python 模組：

- `reference_beat_timeline`：從單聲道音訊產生逐拍時間表。
- `reference_chord_timeline`：依外部提供的時間點產生和弦時間表。

兩者都只依賴 NumPy 與 Librosa，不互相匯入。時間一律使用秒，輸出皆包含
`schemaVersion`、`kind`、`timeUnit`、`rows` 與 `summary`。WiPitch 的
`tools/librosa-*.py` 僅負責把新格式轉為舊有 HTTP 回應格式。

安裝共同依賴：

```sh
python3 -m pip install -r requirements-librosa.txt
```

各模組的 Python API、CLI 與欄位定義請見各自目錄的 README。
