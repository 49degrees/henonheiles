// SVG figures. The curves are sampled from src/geometry.js; nothing is drawn
// from a hard-coded table.

import { ESCAPE_ENERGY, UNIT_THRESHOLD_ONSET, geometricValues } from '../geometry.js';

const W = 720;
const H = 420;
const PAD = { left: 62, right: 44, top: 34, bottom: 58 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

const preserved = new WeakMap();

function paint(svg, body) {
  if (!preserved.has(svg)) {
    preserved.set(svg, [...svg.children].map((child) => child.outerHTML).join(''));
  }
  svg.innerHTML = preserved.get(svg) + body;
}

const fmt = (value, digits = 2) => value.toFixed(digits);

function axes({ yMax, yTicks, yLabel }) {
  let out = '';
  for (const tick of yTicks) {
    const y = PAD.top + PLOT_H - (tick / yMax) * PLOT_H;
    out += `<line class="grid" x1="${PAD.left}" y1="${y.toFixed(2)}" x2="${PAD.left + PLOT_W}" y2="${y.toFixed(2)}" />`;
    out += `<text x="${PAD.left - 10}" y="${(y + 3.5).toFixed(2)}" text-anchor="end">${tick.toFixed(2)}</text>`;
  }
  const xTicks = [0, 0.05, 0.1, 0.15];
  for (const tick of xTicks) {
    const x = PAD.left + (tick / ESCAPE_ENERGY) * PLOT_W;
    out += `<line class="grid" x1="${x.toFixed(2)}" y1="${PAD.top}" x2="${x.toFixed(2)}" y2="${PAD.top + PLOT_H}" />`;
    out += `<text x="${x.toFixed(2)}" y="${PAD.top + PLOT_H + 20}" text-anchor="middle">${tick.toFixed(2)}</text>`;
  }
  const endX = PAD.left + PLOT_W;
  out += `<text x="${endX.toFixed(2)}" y="${PAD.top + PLOT_H + 20}" text-anchor="end">1/6⁻</text>`;
  out += `<line class="axis" x1="${PAD.left}" y1="${PAD.top + PLOT_H}" x2="${endX}" y2="${PAD.top + PLOT_H}" />`;
  out += `<line class="axis" x1="${PAD.left}" y1="${PAD.top}" x2="${PAD.left}" y2="${PAD.top + PLOT_H}" />`;
  out += `<text x="${PAD.left + PLOT_W / 2}" y="${H - 12}" text-anchor="middle">ENERGY E (DIMENSIONLESS)</text>`;
  out += `<text x="16" y="${PAD.top + PLOT_H / 2}" text-anchor="middle" transform="rotate(-90 16 ${PAD.top + PLOT_H / 2})">${yLabel}</text>`;
  return out;
}

function curvePath(pointAt, samples = 420) {
  let path = '';
  for (let i = 0; i <= samples; i++) {
    // Endpoint is the one-sided limit, never the excluded energy itself.
    const energy = (ESCAPE_ENERGY * i) / samples;
    const safe = Math.min(Math.max(energy, 1e-9), ESCAPE_ENERGY - 1e-9);
    const [x, y] = pointAt(safe);
    path += `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`;
  }
  return path;
}

export function renderGrowthChart(svg, { markerEnergy = null, samples = null } = {}) {
  const yMax = 2.15;
  const toX = (energy) => PAD.left + (energy / ESCAPE_ENERGY) * PLOT_W;
  const toY = (D) => PAD.top + PLOT_H - (D / yMax) * PLOT_H;

  let body = axes({ yMax, yTicks: [0, 0.5, 1, 1.5, 2], yLabel: 'D(E) = |V₃|max / E' });

  // D = 1, the fixed alpha = 1 threshold.
  body += `<line class="fixed-line" x1="${PAD.left}" y1="${toY(1).toFixed(2)}" x2="${PAD.left + PLOT_W}" y2="${toY(1).toFixed(2)}" />`;
  body += `<text x="${PAD.left + 8}" y="${(toY(1) - 8).toFixed(2)}">FIXED α = 1</text>`;

  // Onset of alpha = 1 at E = 9/64.
  body += `<line class="onset-line" x1="${toX(UNIT_THRESHOLD_ONSET).toFixed(2)}" y1="${PAD.top}" x2="${toX(UNIT_THRESHOLD_ONSET).toFixed(2)}" y2="${PAD.top + PLOT_H}" />`;
  body += `<text x="${(toX(UNIT_THRESHOLD_ONSET) - 8).toFixed(2)}" y="${PAD.top + 14}" text-anchor="end">E = 9/64</text>`;

  if (Array.isArray(samples) && samples.length > 4) {
    body += `<path class="curve" d="${samples
      .map((sample, index) => `${index === 0 ? 'M' : 'L'}${toX(sample.energy).toFixed(2)},${toY(sample.D).toFixed(2)}`)
      .join('')}" />`;
  } else {
    body += `<path class="curve" d="${curvePath((energy) => [toX(energy), toY(geometricValues(energy).D)])}" />`;
  }

  // The crossing E = 9/64, D = 1.
  body += `<circle class="marker" cx="${toX(UNIT_THRESHOLD_ONSET).toFixed(2)}" cy="${toY(1).toFixed(2)}" r="4.5" />`;

  // One-sided limit at escape: open endpoint.
  body += `<circle cx="${(PAD.left + PLOT_W).toFixed(2)}" cy="${toY(2).toFixed(2)}" r="4" fill="${'#f7f6f2'}" stroke="#7954c5" stroke-width="2" />`;
  body += `<text x="${(PAD.left + PLOT_W - 8).toFixed(2)}" y="${(toY(2) - 10).toFixed(2)}" text-anchor="end">LIMIT 2</text>`;

  if (markerEnergy && markerEnergy > 0 && markerEnergy < ESCAPE_ENERGY) {
    const values = geometricValues(Math.min(markerEnergy, ESCAPE_ENERGY - 1e-9));
    const x = toX(markerEnergy);
    const y = toY(values.D);
    body += `<line class="onset-line" x1="${x.toFixed(2)}" y1="${PAD.top}" x2="${x.toFixed(2)}" y2="${PAD.top + PLOT_H}" />`;
    body += `<circle class="marker" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="5.5" />`;
    body += `<text x="${x.toFixed(2)}" y="${(PAD.top + PLOT_H - 10).toFixed(2)}" text-anchor="middle">E = ${fmt(markerEnergy, 4)} · D = ${fmt(values.D, 4)}</text>`;
  }

  paint(svg, body);
}

export function renderComparisonChart(svg, { markerEnergy = null } = {}) {
  const yMax = 1.25;
  const toX = (energy) => PAD.left + (energy / ESCAPE_ENERGY) * PLOT_W;
  const toY = (value) => PAD.top + PLOT_H - (value / yMax) * PLOT_H;

  let body = axes({ yMax, yTicks: [0, 0.25, 0.5, 0.75, 1], yLabel: 'α' });

  body += `<line class="fixed-line" x1="${PAD.left}" y1="${toY(1).toFixed(2)}" x2="${PAD.left + PLOT_W}" y2="${toY(1).toFixed(2)}" />`;
  body += `<text x="${PAD.left + 8}" y="${(toY(1) - 8).toFixed(2)}">FIXED α = 1</text>`;

  body += `<path class="curve" d="${curvePath((energy) => [toX(energy), toY(0.5 * geometricValues(energy).D)])}" />`;
  body += `<text x="${PAD.left + PLOT_W - 8}" y="${(toY(0.5) - 10).toFixed(2)}" text-anchor="end">ADAPTIVE α(E) = 0.5 D(E)</text>`;

  body += `<circle cx="${(PAD.left + PLOT_W).toFixed(2)}" cy="${toY(1).toFixed(2)}" r="4" fill="#f7f6f2" stroke="#7954c5" stroke-width="2" />`;

  if (markerEnergy && markerEnergy > 0 && markerEnergy < ESCAPE_ENERGY) {
    const adaptive = 0.5 * geometricValues(Math.min(markerEnergy, ESCAPE_ENERGY - 1e-9)).D;
    const x = toX(markerEnergy);
    body += `<line class="onset-line" x1="${x.toFixed(2)}" y1="${PAD.top}" x2="${x.toFixed(2)}" y2="${PAD.top + PLOT_H}" />`;
    body += `<circle class="marker" cx="${x.toFixed(2)}" cy="${toY(adaptive).toFixed(2)}" r="5.5" />`;
    body += `<text x="${x.toFixed(2)}" y="${(PAD.top + PLOT_H - 10).toFixed(2)}" text-anchor="middle">α(E) = ${fmt(adaptive, 4)}</text>`;
  }

  paint(svg, body);
}
