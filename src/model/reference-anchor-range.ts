export type AnchorRange = { start: number; end: number };

export interface ResolvedAnchorRange {
	range: AnchorRange;
	source: 'detection' | 'selection' | 'viewport' | 'overlap';
}

/**
 * 錨定不強制使用者先操作檢測列。既有檢測範圍優先，其次是波形選區、目前畫面，
 * 最後才使用主時間軸與參考音軌的完整重疊範圍。
 */
export function resolveReferenceAnchorRange(detection: AnchorRange | null, selection: AnchorRange | null,
	viewport: AnchorRange | null, referenceOffsetSec: number, referenceDuration: number,
	timelineDuration: number): ResolvedAnchorRange | null {
	const overlap = {
		start: Math.max(0, referenceOffsetSec),
		end: Math.min(timelineDuration, referenceOffsetSec + referenceDuration),
	};
	if (!(overlap.end > overlap.start)) return null;
	const intersect = (range: AnchorRange | null): AnchorRange | null => {
		if (!range) return null;
		const result = { start: Math.max(overlap.start, range.start), end: Math.min(overlap.end, range.end) };
		return result.end - result.start >= 0.01 ? result : null;
	};
	for (const [source, candidate] of [
		['detection', detection], ['selection', selection], ['viewport', viewport], ['overlap', overlap],
	] as const) {
		const range = intersect(candidate);
		if (range) return { range, source };
	}
	return null;
}
