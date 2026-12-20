import type { PresentationSnapshot } from '../application/presentation-state';
import type { AIToolbarView } from './ai-toolbar';
import type { HeaderPanelView } from './header-panel';
import type { TransportView } from './transport';

/** 所有跨面板的 DOM 呈現集中在 UI 層，由 snapshot 決定畫面。 */
export class ApplicationShellView {
	private trainingStatus: HTMLElement;
	private referenceStatus: HTMLElement;
	private referenceAverage: HTMLOutputElement;
	private referenceAnchor: HTMLButtonElement;
	private previous: PresentationSnapshot | null = null;

	constructor(private ports: {
		header: HeaderPanelView;
		aiToolbar: AIToolbarView;
		transport: TransportView;
		stage: HTMLElement;
		globalBar: HTMLElement;
		waveform: HTMLCanvasElement;
	}) {
		this.referenceStatus = document.getElementById('ref-beat-status')!;
		this.referenceAverage = document.getElementById('ref-average-bpm') as HTMLOutputElement;
		this.referenceAnchor = document.getElementById('ref-anchor-set') as HTMLButtonElement;
		this.trainingStatus = document.getElementById('training-status') ?? document.createElement('div');
		if (!this.trainingStatus.id) {
			this.trainingStatus.id = 'training-status';
			this.trainingStatus.setAttribute('role', 'status');
			document.body.appendChild(this.trainingStatus);
		}
	}

	render(state: Readonly<PresentationSnapshot>): void {
		const previous = this.previous;
		if (!previous || previous.status !== state.status) this.ports.header.setStatus(state.status);
		if (!previous || previous.hint !== state.hint) this.ports.header.setHint(state.hint);
		if (!previous || previous.trainingStatus !== state.trainingStatus) this.trainingStatus.textContent = state.trainingStatus;
		if (!previous || previous.referenceStatus !== state.referenceStatus) this.referenceStatus.textContent = state.referenceStatus;
		if (!previous || previous.aiStatus !== state.aiStatus) this.ports.aiToolbar.setStatus(state.aiStatus);
		if (!previous || previous.aiService !== state.aiService) this.ports.aiToolbar.setService(state.aiService);
		if (!previous || previous.loaded !== state.loaded) {
			this.ports.stage.hidden = !state.loaded;
			this.ports.globalBar.hidden = !state.loaded;
			this.ports.transport.setEnabled(state.loaded);
		}
		if (!previous || previous.stageInert !== state.stageInert) this.ports.stage.inert = state.stageInert;
		if (!previous || previous.dragging !== state.dragging) document.body.classList.toggle('dragging', state.dragging);
		if (!previous || previous.waveformCursor !== state.waveformCursor) this.ports.waveform.style.cursor = state.waveformCursor;
		if (!previous || previous.referenceAverageBpm !== state.referenceAverageBpm) {
			this.referenceAverage.hidden = state.referenceAverageBpm === null;
			this.referenceAverage.textContent = state.referenceAverageBpm ?? '';
		}
		if (!previous || previous.referenceAnchored !== state.referenceAnchored) this.referenceAnchor.classList.toggle('set', state.referenceAnchored);
		this.previous = { ...state };
	}
}
