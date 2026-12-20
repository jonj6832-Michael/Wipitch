export interface PresentationSnapshot {
	status: string;
	hint: string;
	trainingStatus: string;
	referenceStatus: string;
	referenceAverageBpm: string | null;
	referenceAnchored: boolean;
	aiStatus: string;
	aiService: string;
	loaded: boolean;
	stageInert: boolean;
	dragging: boolean;
	waveformCursor: string;
}

/**
 * 功能層可寫入的純顯示狀態。這裡不持有 DOM、Canvas 或 View；UI 層只讀 snapshot。
 */
export class PresentationState {
	private state: PresentationSnapshot = {
		status: '拖一個音檔進來，或按「開啟音檔」',
		hint: '',
		trainingStatus: '手動修音記錄：匯出 WAV 時儲存',
		referenceStatus: '尚未錨定',
		referenceAverageBpm: null,
		referenceAnchored: false,
		aiStatus: '選擇 Key 並在檢測列標示範圍',
		aiService: '傳統內建模式（固定規則）',
		loaded: false,
		stageInert: false,
		dragging: false,
		waveformCursor: '',
	};

	get snapshot(): Readonly<PresentationSnapshot> { return this.state; }
	patch(next: Partial<PresentationSnapshot>): void { this.state = { ...this.state, ...next }; }
	setStatus(status: string): void { this.patch({ status }); }
	setHint(hint: string): void { this.patch({ hint }); }
	setTrainingStatus(trainingStatus: string): void { this.patch({ trainingStatus }); }
	setReferenceStatus(referenceStatus: string): void { this.patch({ referenceStatus }); }
	setReferenceAverageBpm(referenceAverageBpm: string | null): void { this.patch({ referenceAverageBpm }); }
	setAIStatus(aiStatus: string): void { this.patch({ aiStatus }); }
	setAIService(aiService: string): void { this.patch({ aiService }); }
}
