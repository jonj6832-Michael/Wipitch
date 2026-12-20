import assert from 'node:assert/strict';
import { resolveReferenceAnchorRange } from '../src/model/reference-anchor-range.ts';

const resolve = (detection, selection, viewport) => resolveReferenceAnchorRange(detection, selection, viewport, 2, 20, 30);
assert.deepEqual(resolve({ start: 5, end: 8 }, { start: 9, end: 10 }, { start: 2, end: 12 }),
	{ range: { start: 5, end: 8 }, source: 'detection' });
assert.deepEqual(resolve(null, { start: 1, end: 5 }, { start: 2, end: 12 }),
	{ range: { start: 2, end: 5 }, source: 'selection' });
assert.deepEqual(resolve(null, null, { start: 10, end: 40 }),
	{ range: { start: 10, end: 22 }, source: 'viewport' });
assert.deepEqual(resolve(null, null, null),
	{ range: { start: 2, end: 22 }, source: 'overlap' });
assert.equal(resolveReferenceAnchorRange(null, null, null, 40, 5, 30), null);
console.log('PASS: reference anchor range resolves detection, selection, viewport and audio overlap fallbacks');
