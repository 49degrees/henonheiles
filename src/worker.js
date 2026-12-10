// Module worker: samples the D(E) curve off the main thread. The geometry is
// identical to src/geometry.js; this only moves the loop, it does not change it.

import { ESCAPE_ENERGY, geometricValues } from './geometry.js';

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type !== 'd-curve') return;
  const count = Number.isInteger(data.samples) ? data.samples : 420;
  const points = [];
  for (let i = 0; i <= count; i++) {
    const raw = (ESCAPE_ENERGY * i) / count;
    const energy = Math.min(Math.max(raw, 1e-9), ESCAPE_ENERGY - 1e-9);
    points.push({ energy, D: geometricValues(energy).D });
  }
  self.postMessage({ type: 'd-curve', points });
});
