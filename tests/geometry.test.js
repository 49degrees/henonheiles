import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ESCAPE_ENERGY,
  UNIT_THRESHOLD_ONSET,
  geometricValues,
  thresholdValues,
  boundaryRadius,
  potential,
  cubicPotential,
} from '../src/geometry.js';

const close = (actual, expected, tolerance = 1e-12) =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance} of ${expected}`,
  );

test('r_- = 1/2 and D = 1/2 at E = 1/12', () => {
  const values = geometricValues(1 / 12);
  close(values.rMinus, 0.5, 1e-15);
  close(values.D, 0.5, 1e-15);
  // The positive steep-ray value at the same energy is a different quantity.
  close(values.rPlus, (Math.sqrt(3) - 1) / 2, 1e-15);
  close(values.steepRatio, 3 * Math.sqrt(3) - 5, 1e-14);
});

test('D = 1 at E = 9/64', () => {
  const values = geometricValues(9 / 64);
  close(values.D, 1, 1e-12);
  close(values.rMinus, 0.75, 1e-15);
});

test('D -> 2 as E -> 1/6 from below', () => {
  // The approach is square-root slow, so the test compares the shrinking gap
  // to sqrt(1/6 - E) with a generous constant instead of demanding a tight
  // absolute tolerance far from the limit.
  let previousGap = Infinity;
  for (const offset of [-1e-2, -1e-4, -1e-6, -1e-8]) {
    const gap = ESCAPE_ENERGY + offset;
    const values = geometricValues(gap);
    const distance = 2 - values.D;
    assert.ok(distance > 0, 'D stays below its one-sided limit');
    assert.ok(distance < 10 * Math.sqrt(-offset), `D=${values.D} at gap ${-offset}`);
    assert.ok(distance < previousGap, 'the gap to 2 shrinks monotonically');
    previousGap = distance;
  }
  close(geometricValues(ESCAPE_ENERGY - 1e-12).D, 2, 1e-5);
  // The theorem excludes the endpoint itself.
  assert.throws(() => geometricValues(ESCAPE_ENERGY), RangeError);
  assert.throws(() => geometricValues(0), RangeError);
  assert.throws(() => geometricValues(-0.01), RangeError);
});

test('D is strictly increasing across 0 < E < 1/6', () => {
  const steps = 4000;
  let previous = -Infinity;
  for (let i = 0; i <= steps; i++) {
    const energy = (ESCAPE_ENERGY * i) / (steps + 1) + 1e-9;
    if (!(energy < ESCAPE_ENERGY)) break;
    const { D } = geometricValues(energy);
    assert.ok(D > previous, `D must increase: E=${energy} gave ${D} after ${previous}`);
    previous = D;
  }
  // The documented endpoints and the crossing value of the curve.
  assert.ok(geometricValues(0.05).D < 1);
  close(geometricValues(0.05).D, 0.3195600483341383, 1e-12);
  assert.ok(geometricValues(0.165).D > geometricValues(0.1).D);
  assert.ok(geometricValues(0.1665).D > 1.89);
  assert.ok(geometricValues(9 / 64 - 1e-6).D < 1);
  assert.ok(geometricValues(9 / 64 + 1e-6).D > 1);
});

test('E_alpha = 0.002430, 0.008452, 0.036, 1/12, 0.118076, 9/64', () => {
  const expected = [
    [0.05, 0.002430],
    [0.1, 0.008452],
    [0.25, 0.036],
    [0.5, 1 / 12],
    [0.75, 0.118076],
    [1, 9 / 64],
  ];
  for (const [alpha, onset] of expected) {
    const values = thresholdValues(0.05, alpha);
    close(values.onsetEnergy, onset, 5e-7);
    // Eq. (7a) is exactly consistent with the crossing condition D(E_alpha) = alpha.
    const atOnset = geometricValues(values.onsetEnergy);
    close(atOnset.D, alpha, 1e-12);
  }
  close(thresholdValues(0.05, 1).onsetEnergy, UNIT_THRESHOLD_ONSET, 1e-15);
});

test('the bounded well geometry is consistent with the potential', () => {
  const energy = 0.1;
  for (const phi of [0, 0.7, Math.PI / 2, 2.4, 4.1, 5.8]) {
    const r = boundaryRadius(energy, phi);
    // The boundary radius is the unique inner root V = E along the ray.
    close(potential(r * Math.cos(phi), r * Math.sin(phi)), energy, 1e-9);
    assert.ok(r > 0 && r < 1);
  }
  // Saddle-approach ray: cubic potential is negative, steep ray: positive.
  const radiusAt = (phi) => boundaryRadius(energy, phi);
  const v3 = (phi) => {
    const r = radiusAt(phi);
    return cubicPotential(r * Math.cos(phi), r * Math.sin(phi));
  };
  assert.ok(v3(Math.PI / 2) < 0);
  assert.ok(v3(Math.PI / 6) > 0);
  // The saddle-approach excursion is the larger absolute one.
  assert.ok(Math.abs(v3(Math.PI / 2)) > Math.abs(v3(Math.PI / 6)));
});
