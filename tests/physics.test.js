import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DT,
  drift,
  hamiltonian,
  integrate,
  launchState,
  step,
} from '../src/physics.js';
import { boundaryRadius, potential } from '../src/geometry.js';

const launch = (energy, phi = 0.9, fraction = 0.55) => {
  const radius = fraction * boundaryRadius(energy, phi);
  return launchState(
    { x: radius * Math.cos(phi), y: radius * Math.sin(phi) },
    energy,
    phi + Math.PI / 2,
  );
};

test('the Yoshida step is fourth order', () => {
  const longRun = (dt) => {
    const state = launch(0.1);
    const start = { ...state };
    let worst = 0;
    for (let i = 0; i < Math.round(40 / dt); i++) {
      step(state, dt);
      const deviation = Math.abs(hamiltonian(state) - hamiltonian(start));
      if (deviation > worst) worst = deviation;
    }
    return worst;
  };
  const coarse = longRun(0.02);
  const fine = longRun(0.01);
  const ratio = coarse / fine;
  // Fourth order gives ~16; second order would give ~4.
  assert.ok(ratio > 8 && ratio < 40, `expected a 4th-order ratio near 16, got ${ratio}`);
});

test('energy drift stays below 1e-9 over 100000 steps', () => {
  for (const energy of [0.05, 0.1, 0.15]) {
    const state = launch(energy);
    const result = integrate(state, {
      steps: 100000,
      dt: DEFAULT_DT,
      targetEnergy: energy,
      sampleEvery: 1000,
    });
    assert.ok(
      result.maxDrift < 1e-9,
      `E=${energy}: max drift ${result.maxDrift.toExponential(3)} exceeds 1e-9`,
    );
    assert.ok(Number.isFinite(result.state.x) && Number.isFinite(result.state.py));
  }
});

test('the drift requirement also holds at a coarser step', () => {
  for (const energy of [0.05, 0.1, 0.15]) {
    const state = launch(energy);
    const result = integrate(state, { steps: 100000, dt: 0.01, targetEnergy: energy, sampleEvery: 5000 });
    assert.ok(result.maxDrift < 1e-9, `E=${energy} at dt=0.01: ${result.maxDrift.toExponential(3)}`);
  }
});

test('a launch needs a point strictly inside the bounded well', () => {
  for (const energy of [0.01, 0.05, 0.12]) {
    // Just beyond the boundary radius, where V is safely above E.
    const radius = boundaryRadius(energy, 1.1) * 1.01;
    const outside = { x: radius * Math.cos(1.1), y: radius * Math.sin(1.1) };
    assert.ok(potential(outside.x, outside.y) > energy);
    assert.throws(() => launchState(outside, energy), RangeError);
  }
  // The origin is always inside, and the launch respects H = E exactly.
  const state = launchState({ x: 0, y: 0 }, 0.05, Math.PI / 2);
  assert.ok(Math.abs(hamiltonian(state) - 0.05) < 1e-15);
});

test('the orbit stays inside the bounded well below the escape energy', () => {
  const energy = 0.15;
  const state = launch(energy, 0.4, 0.5);
  const result = integrate(state, { steps: 40000, dt: DEFAULT_DT, targetEnergy: energy, sampleEvery: 5 });
  for (const [x, y] of result.samples) {
    assert.ok(Math.abs(potential(x, y)) < 1, `V=${potential(x, y)} at (${x}, ${y}) leaves the well`);
  }
  assert.ok(result.maxDrift > 0);
  assert.ok(drift(result.state, energy) === result.finalDrift);
});
