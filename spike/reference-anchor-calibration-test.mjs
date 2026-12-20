import assert from 'node:assert/strict';
import { calibratedBeatConfirmationThreshold, selectNearestOnsetCandidate } from '../src/analysis/reference-cache.ts';

assert.equal(calibratedBeatConfirmationThreshold(undefined, .58), .58, 'legacy projects retain the configured threshold');
assert.equal(calibratedBeatConfirmationThreshold(.82, .58), .82 * .58, 'confirmed anchor becomes the relative reference');
assert.equal(calibratedBeatConfirmationThreshold(.4, .3), .3, 'calibrated threshold keeps the safe minimum');
assert.equal(calibratedBeatConfirmationThreshold(1, .9), .9, 'calibrated threshold keeps the safe maximum');
assert.equal(calibratedBeatConfirmationThreshold(.8, Number.NaN), .8 * .58, 'invalid setting uses the established default');

const candidates = [
	{ timeSec: 1.04, strength: .55, score: .58 },
	{ timeSec: 1.31, strength: 1, score: .95 },
	{ timeSec: .96, strength: .7, score: .7 },
];
assert.equal(selectNearestOnsetCandidate(candidates, 1)?.timeSec, .96,
	'nearest onset wins even when a farther onset has the largest amplitude and score');
assert.equal(selectNearestOnsetCandidate(candidates, 1, candidate => candidate.timeSec > 1)?.timeSec, 1.04,
	'boundary and slope eligibility is applied before proximity ranking');
assert.equal(selectNearestOnsetCandidate(candidates, 1, () => false), null,
	'anchor falls back to the red line when no nearby region satisfies edit limits');

console.log('PASS: anchor confidence calibrates later beat confirmation with safe bounds and legacy fallback');
