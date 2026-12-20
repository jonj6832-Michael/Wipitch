import type { Curves } from '../model/curves';
import type { AIRegion } from '../model/ai-regions';
import type { ReferenceBeatRecord } from '../model/reference-beat-table';
import type { WaveformView, RefWaveformView } from '../view/waveform';
import type { ReferenceSlopeGuide } from '../view/waveform';
import type { PianoRollView } from '../view/pianoroll';
import type { AIRegionOverlay } from './ai-regions';

type TimeRange = { start: number; end: number };

export interface DisplayState {
	loaded: boolean;
	selection: TimeRange | null;
	curves: Curves | null;
	previewCurves: Curves | null;
	renderingRange: TimeRange | null;
	selectedAnchors: ReadonlySet<number>;
	aiRegions: AIRegion[];
	pitchMidi: Float32Array | null;
	beatAnchors: readonly number[];
	barStarts: readonly number[];
	virtualBarStarts: readonly number[];
	bpm: number;
	meter: string;
	analyzedBeats: boolean;
	beatRecords: readonly ReferenceBeatRecord[];
	referenceSlopeGuide: ReferenceSlopeGuide | null;
	locked: boolean;
}

interface DisplayPorts {
	readState(): DisplayState;
	playback: { readonly position: number; readonly loopRegion: TimeRange | null; tick(): void };
	waveform: Pick<WaveformView, 'draw'>;
	referenceWaveform: Pick<RefWaveformView, 'draw'>;
	pianoroll: Pick<PianoRollView, 'draw' | 'rangeOf'>;
	aiOverlay: Pick<AIRegionOverlay, 'draw' | 'clear'>;
	timeToX(time: number): number;
	pitchHeight(): number;
	setPosition(position: number): void;
	followPosition(position: number): void;
	autoScrollDrag(): void;
	syncControls(): void;
	syncNavigation(): void;
}

/** UI 每幀向功能狀態索取資料，再交給各 View；功能模組不反向呼叫繪圖。 */
export class DisplayCoordinator {
	private frameId: number | null = null;
	private running = false;

	constructor(private ports: DisplayPorts) {}

	start(): void {
		if (this.running) return;
		this.running = true;
		this.frame();
	}

	stop(): void {
		this.running = false;
		if (this.frameId !== null) cancelAnimationFrame(this.frameId);
		this.frameId = null;
	}

	private frame = (): void => {
		if (!this.running) return;
		this.update();
		if (this.running) this.frameId = requestAnimationFrame(this.frame);
	};

	update(): void {
		const p = this.ports;
		p.syncControls();
		if (!p.readState().loaded) {
			p.aiOverlay.clear();
			return;
		}
		const position = p.playback.position;
		p.setPosition(position);
		p.followPosition(position);
		p.autoScrollDrag();
		p.playback.tick();
		const s = p.readState();
		const loop = p.playback.loopRegion;
		p.waveform.draw(position, s.selection, s.curves, loop, s.renderingRange, s.selectedAnchors);
		p.referenceWaveform.draw(position, s.selection, loop, s.beatAnchors, s.barStarts, s.virtualBarStarts,
			s.bpm, s.meter, s.analyzedBeats, s.beatRecords, s.referenceSlopeGuide);
		const curves = s.previewCurves ?? s.curves;
		p.pianoroll.draw(position, s.selection, curves, loop, s.renderingRange, s.selectedAnchors);
		if (curves && s.pitchMidi) {
			p.aiOverlay.draw(s.aiRegions, curves, s.pitchMidi, p.timeToX,
				p.pianoroll.rangeOf('pitch'), p.pitchHeight(), s.locked, s.aiRegions.length ? s.selection : null);
		} else {
			p.aiOverlay.clear();
		}
		p.syncNavigation();
	}
}
