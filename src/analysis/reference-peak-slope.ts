export interface ReferencePeakPoint {
	timeSec: number;
	amplitude: number;
	db: number;
}

export interface ReferencePeakSlope {
	start: ReferencePeakPoint;
	end: ReferencePeakPoint;
	durationSec: number;
	riseDb: number;
	dbPerSec: number;
}

const amplitudeDb = (amplitude: number) => Math.max(-80, 20 * Math.log10(Math.max(1e-4, amplitude)));

function strongestPeak(audio: Float32Array, sampleRate: number, fromSec: number, toSec: number): ReferencePeakPoint | null {
	const from = Math.max(0, Math.floor(fromSec * sampleRate));
	const to = Math.min(audio.length, Math.ceil(toSec * sampleRate));
	if (to <= from) return null;
	let index = from, amplitude = 0;
	for (let i = from; i < to; i++) {
		const value = Math.abs(audio[i]);
		if (value > amplitude) { amplitude = value; index = i; }
	}
	return { timeSec: index / sampleRate, amplitude, db: amplitudeDb(amplitude) };
}

/** 以 center 為界找出毫秒窗前、後半部的實際最高峰，量測峰到峰的 dB 斜率。 */
export function measureReferencePeakSlope(audio: Float32Array, sampleRate: number, centerSec: number,
	transitionSec: number): ReferencePeakSlope | null {
	if (!audio.length || !(sampleRate > 0) || !(transitionSec > 0) || !Number.isFinite(centerSec)) return null;
	const half = transitionSec / 2;
	const start = strongestPeak(audio, sampleRate, centerSec - half, centerSec);
	const end = strongestPeak(audio, sampleRate, centerSec, centerSec + half);
	if (!start || !end) return null;
	const durationSec = Math.max(1 / sampleRate, end.timeSec - start.timeSec);
	const riseDb = end.db - start.db;
	return { start, end, durationSec, riseDb, dbPerSec: riseDb / durationSec };
}

/** 將最低峰值差依目前邊界過渡時間換算成該位置必須達到的最低 dB/s。 */
export function minimumGrabSlopeDbPerSec(minimumRiseDb: number, transitionSec: number): number {
	const rise = Math.max(0, Number.isFinite(minimumRiseDb) ? minimumRiseDb : 0);
	return transitionSec > 0 ? rise / transitionSec : Infinity;
}

/** 將低於抓拍最低要求的拍點列出，供時間表保留為虛擬拍點。 */
export function beatsBelowPeakSlope(audio: Float32Array, sampleRate: number, beatTimes: readonly number[],
	transitionSec: number, minimumRiseDb: number): number[] {
	const threshold = minimumGrabSlopeDbPerSec(minimumRiseDb, transitionSec);
	return beatTimes.filter(time => (measureReferencePeakSlope(audio, sampleRate, time, transitionSec)?.dbPerSec ?? -Infinity) < threshold);
}
