import { runPitchBenchmark } from '../application/pitch-benchmark';
import type { WorkState } from '../application/work-state';
import type { ComputeModeControl } from './compute-mode';

/** UI 層取得測速結果後自行呈現。 */
export function installPitchBenchmark(root: HTMLElement, workState: WorkState, control: ComputeModeControl) {
	const button = root.querySelector<HTMLButtonElement>('#compute-benchmark')!;
	const input = root.querySelector<HTMLInputElement>('#compute-benchmark-file')!;
	const status = root.querySelector<HTMLElement>('#compute-benchmark-status')!;
	button.addEventListener('click', () => { if (!workState.isBusy) input.click(); });
	workState.subscribe(() => { button.disabled = workState.isBusy; });
	input.addEventListener('change', async () => {
		const file = input.files?.[0]; input.value = '';
		if (!file) return;
		status.textContent = '正在進行 GPU／CPU 測速…';
		try {
			const result = await runPitchBenchmark(file, workState);
			control.setMode(result.selected);
			const format = (milliseconds: number | undefined) => milliseconds === undefined ? '不可用' : `${(milliseconds / 1000).toFixed(2)} 秒`;
			status.textContent = `GPU ${format(result.times.gpu)}；CPU ${format(result.times.wasm)}。下次使用${result.selected === 'gpu' ? ' GPU' : ' CPU'}。${result.errors.join('；')}`;
		} catch (error) {
			status.textContent = `測速失敗：${error instanceof Error ? error.message : String(error)}`;
		}
	});
}
