import type { PitchTrack } from '../analysis/swiftf0';

export const STANDARD_A4_HZ = 440;

export interface ReferenceTuningEstimate {
	cents: number;
	a4Hz: number;
	frames: number;
	spreadCents: number;
}

export function a4HzFromCents(cents: number): number {
	return STANDARD_A4_HZ * Math.pow(2, cents / 1200);
}

function wrappedCents(hz: number): number {
	const midi = 69 + 12 * Math.log2(hz / STANDARD_A4_HZ);
	return ((midi - Math.round(midi) + 0.5) % 1 + 1) % 1 * 100 - 50;
}

function wrappedDistance(a: number, b: number): number {
	const distance = Math.abs(a - b);
	return Math.min(distance, 100 - distance);
}

function unwrapNear(value: number, center: number): number {
	let result = value;
	while (result - center > 50) result -= 100;
	while (result - center < -50) result += 100;
	return result;
}

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * 從一段已偵測的參考音高估算整體調音偏移。每個音符先折回相鄰半音的
 * ±50 cents，再以圓形距離找出主要群集，避免換音、八度誤判或少數離群幀拉歪結果。
 */
export function estimateReferenceTuning(track: PitchTrack): ReferenceTuningEstimate {
	const residuals: number[] = [];
	for (let i = 0; i < track.length; i++) {
		if (!track.voiced[i] || track.confidence[i] < 0.75 || !Number.isFinite(track.f0[i]) || track.f0[i] <= 0) continue;
		residuals.push(wrappedCents(track.f0[i]));
	}
	if (residuals.length < 8) throw new Error('選取範圍內可辨識的穩定音高不足，請框選較長且音高清楚的片段');

	let center = residuals[0];
	let bestScore = Infinity;
	for (const candidate of residuals) {
		const distances = residuals.map(value => wrappedDistance(value, candidate));
		const score = median(distances);
		if (score < bestScore) { bestScore = score; center = candidate; }
	}
	const clustered = residuals.filter(value => wrappedDistance(value, center) <= 25).map(value => unwrapNear(value, center));
	if (clustered.length < Math.max(8, Math.ceil(residuals.length * 0.25))) {
		throw new Error('選取範圍的音高分布太分散，無法可靠估算基準音高');
	}
	const cents = median(clustered);
	const spreadCents = median(clustered.map(value => Math.abs(value - cents)));
	if (spreadCents > 15) throw new Error('選取範圍的音高不夠穩定，請改選延音較清楚的片段');
	return { cents, a4Hz: a4HzFromCents(cents), frames: clustered.length, spreadCents };
}
