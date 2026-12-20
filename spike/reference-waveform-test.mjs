import assert from 'node:assert/strict';
import { referenceBeatMarkerColor, referenceSlopeGuideGeometry } from '../src/view/waveform.ts';
import { beatsBelowPeakSlope, measureReferencePeakSlope } from '../src/analysis/reference-peak-slope.ts';

assert.equal(referenceBeatMarkerColor(true), '#ff6b6b');
assert.equal(referenceBeatMarkerColor(true, true, false), '#ff6b6b', 'virtual first-beat chord remains red');
assert.equal(referenceBeatMarkerColor(true, false, true), '#ff6b6b', 'low-confidence first-beat chord remains red');
assert.equal(referenceBeatMarkerColor(false), '#ffd54a');
assert.equal(referenceBeatMarkerColor(false, true), '#65d68c');
assert.equal(referenceBeatMarkerColor(false, false, true), '#65d68c');

const audio = new Float32Array(1000);
audio[300] = .1; audio[700] = .8;
const measured = measureReferencePeakSlope(audio, 1000, .5, .8);
assert.equal(measured.start.timeSec, .3); assert.equal(measured.end.timeSec, .7);
assert.ok(measured.riseDb > 17 && measured.riseDb < 19);
const guide = referenceSlopeGuideGeometry(measured, 100, time => time * 200, .8, 32);
assert.deepEqual({ x0: guide.x0, x1: guide.x1 }, { x0: 60, x1: 140 });
assert.ok(guide.y1 < guide.y0, 'a stronger later peak draws an upward yellow line');
assert.match(guide.label, /^最低要求 40 dB\/s · 實測 45 · 800ms/);
assert.equal(guide.passes, true);
const rejected = referenceSlopeGuideGeometry(measured, 100, time => time * 200, .8, 80);
assert.equal(rejected.passes, false);
assert.match(rejected.label, /最低要求 100 dB\/s/);
assert.equal(referenceSlopeGuideGeometry(measured, 0, time => time, .8), null);
assert.deepEqual(beatsBelowPeakSlope(audio, 1000, [.5, .9], .8, 32), [.9]);

console.log('PASS: reference waveform beat colors and boundary/slope guide geometry');
