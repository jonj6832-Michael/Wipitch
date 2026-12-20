import assert from 'node:assert/strict';
import { hzToMidi, midiToHz } from '../src/analysis/swiftf0.ts';
import { a4HzFromCents, estimateReferenceTuning } from '../src/model/pitch-tuning.ts';

const expectedCents = 12.5;
const a4Hz = a4HzFromCents(expectedCents);
const notes = [48, 52, 55, 57, 60, 64, 67, 69];
const f0 = [], confidence = [], voiced = [];
for (let repeat = 0; repeat < 6; repeat++) {
	for (const midi of notes) {
		const vibratoCents = (repeat - 2.5) * 0.8;
		f0.push(midiToHz(midi, a4Hz) * 2 ** (vibratoCents / 1200));
		confidence.push(0.98); voiced.push(1);
	}
}
// 少量錯音與低信心幀不可拉歪整體校正值。
for (const cents of [-42, 38, -35, 46]) {
	f0.push(midiToHz(60, a4HzFromCents(cents))); confidence.push(0.99); voiced.push(1);
}
f0.push(880); confidence.push(0.2); voiced.push(1);

const estimate = estimateReferenceTuning({
	f0: Float32Array.from(f0), confidence: Float32Array.from(confidence), voiced: Uint8Array.from(voiced), length: f0.length,
});
assert.ok(Math.abs(estimate.cents - expectedCents) < 0.2, `${estimate.cents} cents`);
assert.ok(Math.abs(estimate.a4Hz - a4Hz) < 0.05);
assert.ok(estimate.spreadCents < 2);
assert.ok(Math.abs(hzToMidi(midiToHz(60, a4Hz), a4Hz) - 60) < 1e-9);
assert.throws(() => estimateReferenceTuning({
	f0: new Float32Array(4).fill(440), confidence: new Float32Array(4).fill(1), voiced: new Uint8Array(4).fill(1), length: 4,
}), /穩定音高不足/);
console.log('pitch tuning: robust cents estimate, calibrated MIDI conversion and insufficient-data rejection passed');
