export interface AudioDetectionSettings {
	minimumNoteMs: number;
	triggerCents: number;
	releaseCents: number;
	maximumSpreadCents: number;
	targetAmbiguityCents: number;
	maximumTargetDistanceCents: number;
	contextMs: number;
	minimumVoicedRatio: number;
	maximumVibratoCrossings: number;
	boundaryPaddingMs: number;
	edgeFadeMs: number;
	residualCents: number;
	builtinConfidencePercent: number;
}

export const DEFAULT_AUDIO_DETECTION_SETTINGS: AudioDetectionSettings = {
	minimumNoteMs: 96,
	triggerCents: 25,
	releaseCents: 12,
	maximumSpreadCents: 90,
	targetAmbiguityCents: 15,
	maximumTargetDistanceCents: 150,
	contextMs: 3000,
	minimumVoicedRatio: 60,
	maximumVibratoCrossings: 2,
	boundaryPaddingMs: 0,
	edgeFadeMs: 30,
	residualCents: 0,
	builtinConfidencePercent: 55,
};

const limits: Record<keyof AudioDetectionSettings, [number, number]> = {
	minimumNoteMs: [24, 500], triggerCents: [5, 100], releaseCents: [2, 80], maximumSpreadCents: [10, 300],
	targetAmbiguityCents: [0, 100], maximumTargetDistanceCents: [50, 300], contextMs: [100, 5000],
	minimumVoicedRatio: [0, 100], maximumVibratoCrossings: [0, 12], boundaryPaddingMs: [-100, 200],
	edgeFadeMs: [0, 200], residualCents: [0, 50], builtinConfidencePercent: [50, 95],
};

export function normalizeAudioDetectionSettings(value: Partial<AudioDetectionSettings> | null | undefined): AudioDetectionSettings {
	const out = { ...DEFAULT_AUDIO_DETECTION_SETTINGS };
	for (const key of Object.keys(out) as (keyof AudioDetectionSettings)[]) {
		const next = Number(value?.[key]);
		if (!Number.isFinite(next)) continue;
		const [minimum, maximum] = limits[key];
		out[key] = Math.max(minimum, Math.min(maximum, next));
	}
	out.maximumVibratoCrossings = Math.round(out.maximumVibratoCrossings);
	return out;
}
