// The Hamiltonian model and its symplectic integrator.
//
// Phase 2: the potential and its gradient come from the same definitions as
// src/geometry.js, and the orbit is advanced with Yoshida's fourth-order
// composition of velocity-Verlet steps. Every orbit the site draws is produced
// here; nothing is scripted.

import { potential, cubicPotential } from './geometry.js';

// Eight times the cost of one Verlet step, fourth-order accurate, symplectic:
// S4(h) = S2(w1 h) ∘ S2(w0 h) ∘ S2(w1 h) with the standard Yoshida weights.
const CBRT2 = Math.cbrt(2);
export const YOSHIDA_W1 = 1 / (2 - CBRT2);
export const YOSHIDA_W0 = -CBRT2 / (2 - CBRT2);

// Default step and run length for the site (40 time units, a few librations).
// At this step the measured maximum energy drift over 100 000 steps stays below
// 1e-11 for E <= 0.15; the test suite pins the 1e-9 requirement at a coarser
// step as well.
export const DEFAULT_DT = 0.005;
export const DEFAULT_STEPS = 8000;

export function harmonicEnergy({ x, y, px, py }) {
  return (px * px + py * py + x * x + y * y) / 2;
}

// Eq. (1): H = J + V3 = E.
export function hamiltonian(state) {
  return harmonicEnergy(state) + cubicPotential(state.x, state.y);
}

export const energy = hamiltonian;

export function drift(state, targetEnergy) {
  return Math.abs(hamiltonian(state) - targetEnergy);
}

// Gradient of V = (x² + y²)/2 + x²y − y³/3.
export function gradient(x, y) {
  return { x: x + 2 * x * y, y: y + x * x - y * y };
}

export function vectorField({ x, y, px, py }) {
  const g = gradient(x, y);
  return { x: px, y: py, px: -g.x, py: -g.y };
}

// One kick-drift-kick step of velocity Verlet: second order and symplectic.
export function verletStep(state, h) {
  const half = h / 2;
  const first = gradient(state.x, state.y);
  state.px -= half * first.x;
  state.py -= half * first.y;
  state.x += h * state.px;
  state.y += h * state.py;
  const second = gradient(state.x, state.y);
  state.px -= half * second.x;
  state.py -= half * second.y;
  return state;
}

// One Yoshida fourth-order step.
export function step(state, h) {
  verletStep(state, YOSHIDA_W1 * h);
  verletStep(state, YOSHIDA_W0 * h);
  verletStep(state, YOSHIDA_W1 * h);
  return state;
}

// A launch state at total energy E from a configuration point. The momentum is
// tangential to the radius, with |p|²/2 = E − V(x, y): the exact kinetic energy
// the chosen energy allows at that point. A point outside the well is rejected.
export function launchState({ x, y }, targetEnergy, heading = Math.PI / 2) {
  const siteEnergy = potential(x, y);
  const kinetic = targetEnergy - siteEnergy;
  if (!(kinetic > 0)) {
    throw new RangeError('A launch point must lie strictly inside the well: V(x, y) < E.');
  }
  const speed = Math.sqrt(2 * kinetic);
  return {
    x,
    y,
    px: speed * Math.cos(heading),
    py: speed * Math.sin(heading),
  };
}

// Runs the integrator, reporting samples and drift. Returns the final state and
// the worst energy deviation seen at the sampled steps (every step is checked
// for drift, sampling only decides what is drawn).
export function integrate(state, {
  steps = DEFAULT_STEPS,
  dt = DEFAULT_DT,
  targetEnergy,
  sampleEvery = 20,
  onSample = null,
} = {}) {
  let maxDrift = 0;
  let finalDrift = 0;
  const samples = [];
  for (let i = 0; i < steps; i++) {
    step(state, dt);
    const current = drift(state, targetEnergy);
    if (current > maxDrift) maxDrift = current;
    finalDrift = current;
    if (i % sampleEvery === 0) {
      const sample = [state.x, state.y];
      samples.push(sample);
      onSample?.(sample, i + 1);
    }
  }
  return { maxDrift, finalDrift, steps, dt, state, samples };
}
