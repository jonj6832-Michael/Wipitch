import { createHash } from 'node:crypto';

/** 同一首歌的不同 WiPitch 匯出檔使用相同分組，避免跨入訓練與評測兩側。 */
export function defaultSongGroup(record) {
 const name = String(record?.asset?.name || record?.asset?.id || 'unknown-song');
 return name
  .replace(/\.(wav|wave|mp3|m4a|aac|flac|aif|aiff|ogg|opus)$/i, '')
  .replace(/\.wipitch-original$/i, '')
  .replace(/_wipitch(?:\s*\(\d+\))?$/i, '')
  .replace(/\s*\(\d+\)$/i, '')
  .trim() || String(record?.asset?.id || 'unknown-song');
}

export function songGroupFor(record, review) {
 return typeof review?.songGroup === 'string' && review.songGroup.trim()
  ? review.songGroup.trim() : defaultSongGroup(record);
}

/** 固定約 25% 歌曲群組為評測集；相同 songGroup 永遠得到相同結果。 */
export function splitForSongGroup(songGroup) {
 return createHash('sha256').update(songGroup).digest()[0] % 4 === 0 ? 'evaluation' : 'training';
}

export function datasetAssignment(record, review) {
 const songGroup = songGroupFor(record, review);
 return { songGroup, split: splitForSongGroup(songGroup) };
}
