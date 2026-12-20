const AMP_MIN = 0.25;
const AMP_MAX = 100;
const TRACK_MIN_PX = 40;
const ampToFraction = (zoom: number) => Math.log(zoom / AMP_MIN) / Math.log(AMP_MAX / AMP_MIN);
const fractionToAmp = (fraction: number) => AMP_MIN * Math.pow(AMP_MAX / AMP_MIN, fraction);

export interface WaveformLayoutEvents {
	mainZoomChanged(zoom: number): void;
	referenceZoomChanged(zoom: number): void;
}

/** 波形顯示倍率與軌道尺寸完全由 UI 層管理。 */
export class WaveformLayoutView {
	constructor(private elements: {
		stage: HTMLElement;
		hbar: HTMLElement;
		waveform: HTMLCanvasElement;
		referenceWaveform: HTMLCanvasElement;
		waveSplitter: HTMLElement;
		referenceSplitter: HTMLElement;
		mainZoom: HTMLInputElement;
		referenceZoom: HTMLInputElement;
	}, private events: WaveformLayoutEvents) {
		this.bindZoom(elements.mainZoom, events.mainZoomChanged);
		this.bindZoom(elements.referenceZoom, events.referenceZoomChanged);
		this.bindSplitter(elements.waveSplitter, elements.waveform, elements.referenceWaveform,
			'--wave-h', 'wipitch.waveHeight', 150);
		this.bindSplitter(elements.referenceSplitter, elements.referenceWaveform, elements.waveform,
			'--ref-h', 'wipitch.refHeight', 60);
	}

	setMainZoom(zoom: number): void {
		this.setZoom(this.elements.mainZoom, zoom, this.events.mainZoomChanged);
	}

	setReferenceZoom(zoom: number): void {
		this.setZoom(this.elements.referenceZoom, zoom, this.events.referenceZoomChanged);
	}

	private bindZoom(input: HTMLInputElement, changed: (zoom: number) => void): void {
		input.value = String(ampToFraction(1));
		input.addEventListener('input', () => this.setZoom(input, fractionToAmp(Number.parseFloat(input.value)), changed));
		input.addEventListener('dblclick', () => this.setZoom(input, 1, changed));
	}

	private setZoom(input: HTMLInputElement, zoom: number, changed: (zoom: number) => void): void {
		const normalized = this.normalizeZoom(zoom);
		input.value = String(ampToFraction(normalized));
		changed(normalized);
	}

	private bindSplitter(splitter: HTMLElement, canvas: HTMLCanvasElement, other: HTMLCanvasElement,
		cssVariable: string, storageKey: string, defaultHeight: number): void {
		const set = (pixels: number) => {
			const { stage, hbar, waveSplitter, referenceSplitter } = this.elements;
			const max = Math.max(TRACK_MIN_PX, stage.clientHeight - waveSplitter.clientHeight
				- referenceSplitter.clientHeight - hbar.parentElement!.clientHeight - other.clientHeight - TRACK_MIN_PX);
			const height = Math.round(Math.max(TRACK_MIN_PX, Math.min(max, pixels)));
			stage.style.setProperty(cssVariable, `${height}px`);
			try { localStorage.setItem(storageKey, String(height)); } catch { /* 受限儲存空間時只保留目前畫面。 */ }
		};
		try {
			const saved = Number.parseFloat(localStorage.getItem(storageKey) || '');
			if (saved > 0) this.elements.stage.style.setProperty(cssVariable, `${saved}px`);
		} catch { /* 使用預設高度。 */ }

		let drag: { startY: number; startHeight: number } | null = null;
		splitter.addEventListener('pointerdown', event => {
			drag = { startY: event.clientY, startHeight: canvas.clientHeight };
			splitter.setPointerCapture(event.pointerId);
		});
		splitter.addEventListener('pointermove', event => {
			if (drag) set(drag.startHeight - (event.clientY - drag.startY));
		});
		splitter.addEventListener('pointerup', event => {
			drag = null;
			if (splitter.hasPointerCapture(event.pointerId)) splitter.releasePointerCapture(event.pointerId);
		});
		splitter.addEventListener('pointercancel', () => { drag = null; });
		splitter.addEventListener('dblclick', () => set(defaultHeight));
	}

	private normalizeZoom(value: number): number {
		return Math.max(AMP_MIN, Math.min(AMP_MAX, value));
	}
}
