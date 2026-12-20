import { DEFAULT_AI_SETTINGS, endpoint, listAIModels, type AISettings } from '../analysis/ai-correction';
import { normalizeAudioDetectionSettings, type AudioDetectionSettings } from '../model/audio-detection-settings';

const STORAGE_KEY = 'wipitch.ai-settings';
export class AISettingsView {
	settings: AISettings = { ...DEFAULT_AI_SETTINGS, audio: normalizeAudioDetectionSettings(DEFAULT_AI_SETTINGS.audio) };
	private testing: AbortController | null = null;
	private builtinReady = false;
	private builtinMessage = '正在檢查本機訓練資料';
	private provider: HTMLSelectElement;
	private status: HTMLElement;
	constructor(private dialog: HTMLDialogElement, private changed: () => void) {
		try {
			const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
			if (saved && ['builtin', 'rules', 'builtin-ai', 'ollama', 'openai'].includes(saved.provider) && typeof saved.baseUrl === 'string' && typeof saved.model === 'string') {
				this.settings = { provider: saved.provider === 'builtin' ? 'rules' : saved.provider, baseUrl: saved.baseUrl, model: saved.model, apiKey: '', audio: normalizeAudioDetectionSettings(saved.audio) };
			}
		} catch { /* 使用預設設定 */ }
		const provider = this.provider = dialog.querySelector<HTMLSelectElement>('#ai-provider')!;
		const url = dialog.querySelector<HTMLInputElement>('#ai-url')!;
		const model = dialog.querySelector<HTMLInputElement>('#ai-model')!;
		const key = dialog.querySelector<HTMLInputElement>('#ai-api-key')!;
		const status = this.status = dialog.querySelector<HTMLElement>('#ai-settings-status')!;
		const test = dialog.querySelector<HTMLButtonElement>('#ai-test')!;
		const save = dialog.querySelector<HTMLButtonElement>('#ai-save')!;
		const audioFields: Record<keyof AudioDetectionSettings, HTMLInputElement> = {
			minimumNoteMs: dialog.querySelector('#audio-minimum-note-ms')!, triggerCents: dialog.querySelector('#audio-trigger-cents')!,
			releaseCents: dialog.querySelector('#audio-release-cents')!, maximumSpreadCents: dialog.querySelector('#audio-maximum-spread-cents')!,
			targetAmbiguityCents: dialog.querySelector('#audio-target-ambiguity-cents')!, maximumTargetDistanceCents: dialog.querySelector('#audio-maximum-target-distance-cents')!,
			contextMs: dialog.querySelector('#audio-context-ms')!, minimumVoicedRatio: dialog.querySelector('#audio-minimum-voiced-ratio')!,
			maximumVibratoCrossings: dialog.querySelector('#audio-maximum-vibrato-crossings')!, boundaryPaddingMs: dialog.querySelector('#audio-boundary-padding-ms')!,
			edgeFadeMs: dialog.querySelector('#audio-edge-fade-ms')!, residualCents: dialog.querySelector('#audio-residual-cents')!,
			builtinConfidencePercent: dialog.querySelector('#audio-builtin-confidence-percent')!,
		};
		const readAudio = () => normalizeAudioDetectionSettings(Object.fromEntries(Object.entries(audioFields).map(([name, field]) => [name, Number(field.value)])));
		const read = (): AISettings => ({ provider: provider.value as AISettings['provider'], baseUrl: url.value.trim(), model: model.value.trim(), apiKey: key.value.trim(), audio: readAudio() });
		const sync = () => {
			const off = provider.value === 'rules' || provider.value === 'builtin-ai';
			url.disabled = model.disabled = key.disabled = test.disabled = off;
			url.placeholder = provider.value === 'ollama' ? 'http://localhost:11434' : 'https://服務網址/v1';
		};
		provider.addEventListener('change', () => {
			this.testing?.abort(); this.testing = null;
			key.value = ''; model.value = ''; status.textContent = '';
			dialog.querySelector('#ai-models')!.replaceChildren();
			url.value = provider.value === 'ollama' ? 'http://localhost:11434' : '';
			sync();
		});
		test.addEventListener('click', async () => {
			const request = new AbortController(); this.testing = request;
			test.disabled = save.disabled = true; status.textContent = '讀取模型清單中…';
			try {
				const names = await listAIModels(read(), request.signal);
				if (request.signal.aborted) return;
				const list = dialog.querySelector('#ai-models')!;
				list.replaceChildren(...names.map(name => { const option = document.createElement('option'); option.value = name; return option; }));
				status.textContent = `連線成功，找到 ${names.length} 個模型。請選擇或填入模型名稱。`;
			} catch (error) { if (!request.signal.aborted) status.textContent = error instanceof Error ? error.message : '連線失敗'; }
			finally { if (this.testing === request) this.testing = null; save.disabled = false; sync(); }
		});
		dialog.querySelector('form')!.addEventListener('submit', event => {
			event.preventDefault();
			try {
				const next = read();
				if (next.provider === 'builtin-ai' && !this.builtinReady) throw new Error(this.builtinMessage);
				if (next.provider === 'ollama' || next.provider === 'openai') {
					endpoint(next);
					if (!next.model) throw new Error('請填入模型名稱');
				}
				this.settings = next;
				// 憑證僅存在分頁記憶體，不寫入 localStorage 或專案檔。
				try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ provider: next.provider, baseUrl: next.baseUrl, model: next.model, audio: next.audio })); } catch { /* 仍可使用本次設定 */ }
				this.changed(); dialog.close();
			} catch (error) { status.textContent = error instanceof Error ? error.message : '設定不正確'; }
		});
		dialog.querySelector('#ai-close')!.addEventListener('click', () => dialog.close());
		dialog.addEventListener('close', () => { this.testing?.abort(); this.testing = null; });
		dialog.addEventListener('keydown', event => event.stopPropagation());
		this.populate = () => {
			provider.value = this.settings.provider; url.value = this.settings.baseUrl;
			model.value = this.settings.model; key.value = this.settings.apiKey;
			const audio = normalizeAudioDetectionSettings(this.settings.audio);
			for (const name of Object.keys(audioFields) as (keyof AudioDetectionSettings)[]) audioFields[name].value = String(audio[name]);
			status.textContent = ''; sync();
		};
	}
	private populate: () => void;
	open() { this.populate(); this.dialog.showModal(); }
	setBuiltinAIState(ready: boolean, message: string) {
		this.builtinReady = ready; this.builtinMessage = message;
		const option = this.provider.querySelector<HTMLOptionElement>('option[value="builtin-ai"]');
		if (option) { option.disabled = !ready; option.textContent = ready ? `內建 AI 模式（${message}）` : `內建 AI 模式（${message}）`; }
		if (this.provider.value === 'builtin-ai') this.status.textContent = message;
		this.changed();
	}
	get ready() { return this.settings.provider !== 'builtin-ai' || this.builtinReady; }
	get label() {
		if (this.settings.provider === 'rules') return '傳統內建模式（固定規則）';
		if (this.settings.provider === 'builtin-ai') return this.builtinReady ? '內建 AI 模式' : `內建 AI：${this.builtinMessage}`;
		return `${this.settings.provider === 'ollama' ? '外部 Ollama' : '外部 API'} · ${this.settings.model || '未設定模型'}`;
	}
}
