import assert from 'node:assert';
import { test } from 'node:test';
import {
  ESCAPE_ENERGY,
  boundaryRadius,
  geometricValues,
  thresholdValues,
} from '../src/geometry.js';
import { hamiltonian, launchOrbit, step } from '../src/physics.js';

function assertClose(actual, expected, tolerance, message) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${message}: expected ${expected}, got ${actual}`,
  );
}

function regressionSlope(values) {
  const count = values.length;
  const meanX = (count - 1) / 2;
  const meanY = values.reduce((sum, value) => sum + value, 0) / count;
  let covariance = 0;
  let variance = 0;

  for (let i = 0; i < count; i++) {
    const dx = i - meanX;
    covariance += dx * (values[i] - meanY);
    variance += dx * dx;
  }

  return covariance / variance;
}

test('bounded-well geometry and fixed-threshold onset values', () => {
  const atOneTwelfth = geometricValues(1 / 12);
  const sqrt3 = Math.sqrt(3);
  assertClose(atOneTwelfth.theta, Math.PI / 2, 1e-12, 'theta at E=1/12');
  assertClose(atOneTwelfth.rMinus, 1 / 2, 1e-12, 'rMinus at E=1/12');
  assertClose(
    atOneTwelfth.rPlus,
    (sqrt3 - 1) / 2,
    1e-12,
    'rPlus at E=1/12',
  );
  assertClose(atOneTwelfth.maxAbs, 1 / 24, 1e-12, 'maxAbs at E=1/12');
  assertClose(
    atOneTwelfth.maxPositive,
    (3 * sqrt3 - 5) / 12,
    1e-12,
    'maxPositive at E=1/12',
  );
  assertClose(atOneTwelfth.D, 1 / 2, 1e-12, 'D at E=1/12');
  assertClose(
    atOneTwelfth.steepRatio,
    3 * sqrt3 - 5,
    1e-12,
    'steepRatio at E=1/12',
  );
  assertClose(
    atOneTwelfth.rangeRatio,
    3 * sqrt3 - 9 / 2,
    1e-12,
    'rangeRatio at E=1/12',
  );

  const atNineSixtyFourths = geometricValues(9 / 64);
  const sqrt5 = Math.sqrt(5);
  assertClose(
    atNineSixtyFourths.theta,
    Math.acos(-11 / 16),
    1e-12,
    'theta at E=9/64',
  );
  assertClose(
    atNineSixtyFourths.rMinus,
    3 / 4,
    1e-12,
    'rMinus at E=9/64',
  );
  assertClose(
    atNineSixtyFourths.rPlus,
    (3 * (sqrt5 - 1)) / 8,
    1e-12,
    'rPlus at E=9/64',
  );
  assertClose(
    atNineSixtyFourths.maxAbs,
    9 / 64,
    1e-12,
    'maxAbs at E=9/64',
  );
  assertClose(
    atNineSixtyFourths.maxPositive,
    (9 * (sqrt5 - 2)) / 64,
    1e-12,
    'maxPositive at E=9/64',
  );
  assertClose(atNineSixtyFourths.D, 1, 1e-12, 'D at E=9/64');
  assertClose(
    atNineSixtyFourths.steepRatio,
    sqrt5 - 2,
    1e-12,
    'steepRatio at E=9/64',
  );
  assertClose(
    atNineSixtyFourths.rangeRatio,
    sqrt5 - 1,
    1e-12,
    'rangeRatio at E=9/64',
  );

  for (const invalidEnergy of [0, -0.1, ESCAPE_ENERGY, 0.2, NaN]) {
    assert.throws(() => geometricValues(invalidEnergy), RangeError);
  }

  let previousD = -Infinity;
  for (let i = 1; i <= 200; i++) {
    const energy = (ESCAPE_ENERGY * i) / 201;
    const D = geometricValues(energy).D;
    assert.ok(D > previousD, `D must increase strictly at E=${energy}`);
    previousD = D;
  }

  const nearEscapeD = geometricValues(ESCAPE_ENERGY - 1e-9).D;
  assert.ok(nearEscapeD < 2, `D should approach 2 from below; got ${nearEscapeD}`);
  assertClose(nearEscapeD, 2, 1e-3, 'one-sided limit of D at E=1/6');

  const onsetCases = [
    [0.05, 0.002430],
    [0.10, 0.008452],
    [0.25, 0.036],
    [0.50, 1 / 12],
    [0.75, 0.118076],
    [1.00, 9 / 64],
  ];

  for (const [alpha, expected] of onsetCases) {
    const actual = thresholdValues(0.1, alpha).onsetEnergy;
    assertClose(actual, expected, 1e-6, `E_alpha for alpha=${alpha}`);
  }
});

test('orbit launches use the bounded-well boundary and conserve their requested energy', () => {
  const energy = 0.1;
  const angle = Math.PI / 3;
  const state = launchOrbit(0, 0, energy, angle);
  const expectedMomentum = Math.sqrt(2 * energy);
  assertClose(state.px, expectedMomentum * Math.cos(angle), 1e-15, 'launch px');
  assertClose(state.py, expectedMomentum * Math.sin(angle), 1e-15, 'launch py');
  assertClose(Math.hypot(state.px, state.py), expectedMomentum, 1e-15, 'launch momentum magnitude');
  assertClose(hamiltonian(state), energy, 1e-15, 'launch Hamiltonian');

  const phi = Math.PI / 4;
  const interiorRadius = 0.9 * boundaryRadius(energy, phi);
  const interiorState = launchOrbit(
    interiorRadius * Math.cos(phi),
    interiorRadius * Math.sin(phi),
    energy,
    0,
  );
  assertClose(hamiltonian(interiorState), energy, 1e-14, 'interior launch Hamiltonian');

  assert.throws(() => launchOrbit(1, 0, energy, 0), RangeError);
  // Along sin(3 phi) = -1, V falls below E again beyond the outer turning point.
  // This point satisfies V < E but is outside the origin-connected D_E.
  const outsidePhi = -Math.PI / 6;
  const outsideRadius = 1.5;
  assert.throws(
    () => launchOrbit(
      outsideRadius * Math.cos(outsidePhi),
      outsideRadius * Math.sin(outsidePhi),
      energy,
      0,
    ),
    /outside the bounded well D_E/,
  );
  assert.throws(() => launchOrbit(0, 0, ESCAPE_ENERGY, 0), RangeError);
  assert.throws(() => launchOrbit(NaN, 0, energy, 0), TypeError);
});

test('Yoshida energy drift stays bounded without a steady upward trend', () => {
  const energies = [0.05, 0.1, 0.15];
  const dt = 0.01;
  const totalSteps = 100_000;
  const windowSize = 10_000;

  for (const energy of energies) {
    let state = launchOrbit(0, 0, energy, 0);
    let maxDrift = Math.abs(hamiltonian(state) - energy);
    let windowDriftSum = 0;
    const windowMeanAbsoluteDrifts = [];

    for (let i = 1; i <= totalSteps; i++) {
      state = step(state, dt);
      const drift = Math.abs(hamiltonian(state) - energy);
      maxDrift = Math.max(maxDrift, drift);
      windowDriftSum += drift;

      if (i % windowSize === 0) {
        windowMeanAbsoluteDrifts.push(windowDriftSum / windowSize);
        windowDriftSum = 0;
      }
    }

    const upwardTrendSlope = regressionSlope(windowMeanAbsoluteDrifts);
    const totalUpwardTrend = upwardTrendSlope * (windowMeanAbsoluteDrifts.length - 1);
    console.log(
      `Yoshida E=${energy.toFixed(2)} max |H-E|=${maxDrift.toExponential(6)}; ` +
      `window-mean |drift| slope=${upwardTrendSlope.toExponential(3)}`,
    );

    assert.ok(
      maxDrift < 1e-7,
      `max |H-E| at E=${energy} was ${maxDrift}, expected < 1e-7`,
    );
    assert.ok(
      totalUpwardTrend <= maxDrift * 0.01,
      `energy drift shows a steady upward trend at E=${energy}: ` +
      `window means rise by ${totalUpwardTrend}, max drift=${maxDrift}`,
    );
  }
});
