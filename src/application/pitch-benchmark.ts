import { decodeFile } from '../audio/decode';
import { detectPitchParallel } from '../analysis/pitch-parallel';
import type { ComputeMode } from '../analysis/compute-mode';
import type { WorkState } from './work-state';

export interface PitchBenchmarkResult {
	selected: ComputeMode;
	times: Partial<Record<ComputeMode, number>>;
	errors: string[];
}

/** 執行測速並回傳資料；不讀寫 DOM，也不呈現結果。 */
export async function runPitchBenchmark(file: File, workState: WorkState): Promise<PitchBenchmarkResult> {
	const task = workState.tryBegin('load', 'GPU／CPU 音高測速');
	if (!task) throw new Error('請等待目前工作完成後再測速');
	try {
		task.update('正在解碼測試音訊');
		const source = await decodeFile(file);
		const audio = source.mono16k;
		if (!audio?.length) throw new Error('音檔沒有可分析的內容');
		const times: Partial<Record<ComputeMode, number>> = {};
		const errors: string[] = [];
		for (const mode of ['gpu', 'wasm'] as const) {
			let fallback = false;
			const start = performance.now();
			try {
				await detectPitchParallel(audio.slice(), {
					mode,
					onBackend: state => { if (mode === 'gpu' && state.backend !== 'webgpu') fallback = true; },
					onProgress: fraction => task.update(`測試 ${mode === 'gpu' ? 'GPU' : 'CPU'} 音高分析`, fraction),
				});
				if (fallback) errors.push('GPU 回退 CPU，未列入 GPU 成績');
				else times[mode] = performance.now() - start;
			} catch (error) {
				errors.push(`${mode === 'gpu' ? 'GPU' : 'CPU'} 失敗：${error instanceof Error ? error.message : String(error)}`);
			}
		}
		const selected = times.gpu === undefined ? 'wasm'
			: times.wasm === undefined || times.gpu < times.wasm ? 'gpu' : 'wasm';
		if (times[selected] === undefined) throw new Error(errors.join('；') || '兩種模式均未成功');
		return { selected, times, errors };
	} finally {
		task.finish('音高測速結束');
	}
}
