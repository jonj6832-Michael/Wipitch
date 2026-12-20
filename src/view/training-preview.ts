import { pitchDeviation } from '../model/pitch-deviation';
import type { KeySignature } from '../model/keys';
import type { TrainingImageLayout, TrainingPitchPoints } from '../training/recorder';

/** Canvas 只存在 View 層；輸入全部由訓練功能層提供。 */
export function renderTrainingPreview(
	before: TrainingPitchPoints,
	after: TrainingPitchPoints,
	layout: TrainingImageLayout,
	key: KeySignature | null,
): string {
	const { width, height, start, end, midiMin: lo, midiMax: hi, colors } = layout;
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext('2d')!;
	context.fillStyle = '#13171e';
	context.fillRect(0, 0, width, height);
	const x = (time: number) => 4 + (time - start) / (end - start) * (width - 8);
	const y = (midi: number) => 4 + (hi - midi) / (hi - lo) * (height - 8);
	for (const row of layout.rows) {
		context.strokeStyle = '#303640';
		context.lineWidth = 1;
		context.beginPath();
		context.moveTo(4, row.y);
		context.lineTo(width - 4, row.y);
		context.stroke();
	}
	for (const [points, original] of [[before, true], [after, false]] as const) {
		context.lineWidth = original ? 2 : 1.5;
		for (let index = 1; index < points.length; index++) {
			const a = points[index - 1];
			const b = points[index];
			if (a.midi === null || b.midi === null || a.time < start || b.time > end) continue;
			const direction = pitchDeviation(b.midi, key)?.direction ?? 'near';
			context.strokeStyle = original ? colors.before : colors[direction];
			context.beginPath();
			context.moveTo(x(a.time), y(a.midi));
			context.lineTo(x(b.time), y(b.midi));
			context.stroke();
		}
	}
	return canvas.toDataURL('image/png').split(',')[1];
}
