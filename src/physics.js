import {
  ESCAPE_ENERGY,
  boundaryRadius,
  potential,
} from './geometry.js';

const cubeRootTwo = 2 ** (1 / 3);
const w1 = 1 / (2 - cubeRootTwo);
const w0 = -cubeRootTwo / (2 - cubeRootTwo);

const c1 = w1 / 2;
const c2 = (w0 + w1) / 2;
const c3 = c2;
const c4 = c1;
const d1 = w1;
const d2 = w0;
const d3 = w1;

// States are plain objects: { x, y, px, py }.
export function hamiltonian(state) {
  const { x, y, px, py } = state;
  return (px * px + py * py) / 2 + potential(x, y);
}

// One fourth-order Yoshida step: drift-kick-drift-kick-drift-kick-drift.
// The input state is not mutated; the integrated state is returned.
export function step(state, dt) {
  let { x, y, px, py } = state;

  const drift = (coefficient) => {
    x += coefficient * px;
    y += coefficient * py;
  };
  const kick = (coefficient) => {
    px += coefficient * (-x - 2 * x * y);
    py += coefficient * (-y - x * x + y * y);
  };

  drift(c1 * dt);
  kick(d1 * dt);
  drift(c2 * dt);
  kick(d2 * dt);
  drift(c3 * dt);
  kick(d3 * dt);
  drift(c4 * dt);

  return { x, y, px, py };
}

// Launch at (x, y) with momentum direction `angle` and total energy E.
export function launchOrbit(x, y, energy, angle) {
  if (![x, y, energy, angle].every(Number.isFinite)) {
    throw new TypeError('x, y, E, and angle must be finite numbers.');
  }
  if (!(energy > 0 && energy < ESCAPE_ENERGY)) {
    throw new RangeError('The bounded-well orbit requires 0 < E < 1/6.');
  }

  const V = potential(x, y);
  if (V >= energy) {
    throw new RangeError('The configuration point must satisfy V(x, y) < E.');
  }

  const radius = Math.hypot(x, y);
  const phi = Math.atan2(y, x);
  const wellBoundary = boundaryRadius(energy, phi);
  if (radius > wellBoundary) {
    throw new RangeError('The configuration point lies outside the bounded well D_E.');
  }

  const momentumMagnitude = Math.sqrt(2 * (energy - V));
  return {
    x,
    y,
    px: momentumMagnitude * Math.cos(angle),
    py: momentumMagnitude * Math.sin(angle),
  };
}
