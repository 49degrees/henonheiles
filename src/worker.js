// Module worker: samples the D(E) curve and integrates orbits off the main
// thread. The geometry and the integrator are the same modules the page uses;
// moving them here changes nothing about the numbers.

import { ESCAPE_ENERGY, geometricValues } from './geometry.js';
import { DEFAULT_DT, DEFAULT_STEPS, integrate, launchState } from './physics.js';

const SAMPLE_EVERY = 25;
const BATCH_SIZE = 100;

function postCurve(samples) {
  const count = Number.isInteger(samples) ? samples : 420;
  const points = [];
  for (let i = 0; i <= count; i++) {
    const raw = (ESCAPE_ENERGY * i) / count;
    const energy = Math.min(Math.max(raw, 1e-9), ESCAPE_ENERGY - 1e-9);
    points.push({ energy, D: geometricValues(energy).D });
  }
  self.postMessage({ type: 'd-curve', points });
}

function runOrbit({ energy, x, y, heading, steps = DEFAULT_STEPS, dt = DEFAULT_DT }) {
  let state;
  try {
    state = launchState({ x, y }, energy, heading);
  } catch (error) {
    self.postMessage({ type: 'orbit-error', message: error.message });
    return;
  }

  let batch = [];
  const flush = () => {
    if (!batch.length) return;
    self.postMessage({ type: 'orbit-batch', points: batch });
    batch = [];
  };

  const result = integrate(state, {
    steps,
    dt,
    targetEnergy: energy,
    sampleEvery: SAMPLE_EVERY,
    onSample: (sample) => {
      batch.push(sample);
      if (batch.length >= BATCH_SIZE) flush();
    },
  });
  flush();
  self.postMessage({
    type: 'orbit-done',
    maxDrift: result.maxDrift,
    finalDrift: result.finalDrift,
    steps: result.steps,
    dt: result.dt,
    samples: result.samples.length,
    start: { x, y, heading },
  });
}

// A bundle of nearby initial conditions: the central path plus a small
// deterministic ring around the launch point. Every member is integrated with
// the same fourth-order step and stays inside the bounded well.
function runEnsemble({ energy, x, y, heading, count = 48, steps = 4000, dt = DEFAULT_DT }) {
  const trails = [];
  const final = [];
  let orbit = [];
  let maxDrift = 0;

  for (let k = 0; k < count; k++) {
    const angle = (k / count) * Math.PI * 2;
    const offset = 0.014 * Math.sqrt((k + 0.5) / count);
    let state;
    try {
      state = launchState({ x: x + offset * Math.cos(angle), y: y + offset * Math.sin(angle) }, energy, heading);
    } catch {
      continue;
    }
    const result = integrate(state, { steps, dt, targetEnergy: energy, sampleEvery: 60 });
    if (!orbit.length) orbit = result.samples;
    trails.push(result.samples);
    final.push([state.x, state.y]);
    if (result.maxDrift > maxDrift) maxDrift = result.maxDrift;
  }

  self.postMessage({ type: 'ensemble-done', orbit, trails, final, count: trails.length, maxDrift });
}

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'd-curve') postCurve(data.samples);
  else if (data.type === 'orbit') runOrbit(data);
  else if (data.type === 'ensemble') runEnsemble(data);
});
