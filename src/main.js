// Page entry. Plain ES module: no framework, no JSX, no TypeScript.
// Every displayed number is computed from src/geometry.js.

import 'katex/dist/katex.min.css';
import './styles.css';

import { mathHtml } from './math.js';
import {
  TABLE_ROWS,
  clamp,
  geometricValues,
  mix,
  thresholdValues,
} from './geometry.js';
import { createWellScene } from './scenes/well.js';
import { renderComparisonChart, renderGrowthChart } from './scenes/chart.js';
import { initPaperReader } from './reader.js';

const $ = (selector, root = document) => root.querySelector(selector);

/* ---------- math ---------- */

function typesetPageMath() {
  document.querySelectorAll('[data-tex]').forEach((element) => {
    const display = element.classList.contains('equation');
    element.innerHTML = mathHtml(element.dataset.tex, display);
    if (display && element.dataset.number) {
      const number = document.createElement('span');
      number.className = 'equation-number';
      number.textContent = `(${element.dataset.number})`;
      element.append(number);
    }
    element.removeAttribute('data-tex');
  });
}

/* ---------- Table 1 ---------- */

function renderTable() {
  const body = $('#table-1-body');
  if (!body) return;
  for (const { label, energy } of TABLE_ROWS) {
    const values = geometricValues(energy);
    const row = document.createElement('tr');
    const cells = [
      label === '1/12' ? '1/12' : label,
      values.rMinus.toFixed(4),
      values.rPlus.toFixed(4),
      values.D.toFixed(4),
      values.steepRatio.toFixed(4),
      values.rangeRatio.toFixed(4),
    ];
    for (const cell of cells) {
      const td = document.createElement('td');
      td.textContent = cell;
      row.append(td);
    }
    body.append(row);
  }
}

/* ---------- hero scene and motion control ---------- */

function initHero() {
  const hero = $('#top');
  const canvas = $('#hero-well');
  if (!hero || !canvas) return;

  const scene = createWellScene(canvas, { mode: 'hero', energy: 0.125, progress: 0 });
  const button = $('#motion-control');
  const label = $('#motion-label');
  const note = $('#motion-note');
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  let userChoice = null;
  let enabled = !preference.matches;
  let ticking = false;

  function syncButton() {
    button.setAttribute('aria-pressed', String(enabled));
    label.textContent = enabled ? 'MOTION ON' : 'MOTION OFF';
    button.title = enabled
      ? 'Pause the scroll-driven geometry. It also pauses automatically if your system requests reduced motion.'
      : 'Scroll animation is paused. Press to resume the scroll-driven geometry.';
    if (note) note.hidden = enabled;
  }

  function paint() {
    if (!scene) return;
    if (!enabled) return;
    const rect = hero.getBoundingClientRect();
    const progress = clamp(-rect.top / Math.max(rect.height * 0.85, 1), 0, 1);
    scene.setProgress(progress);
    scene.setEnergy(mix(0.125, 0.158, progress));
  }

  function onScroll() {
    if (!enabled || ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      paint();
    });
  }

  button?.addEventListener('click', () => {
    enabled = !enabled;
    userChoice = enabled;
    syncButton();
    if (enabled) paint();
    else scene?.setProgress(0);
  });

  preference.addEventListener('change', (event) => {
    if (userChoice !== null) return;
    enabled = !event.matches;
    syncButton();
    if (enabled) paint();
  });

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  syncButton();
  paint();
}

/* ---------- research lab and figures ---------- */

function initLab() {
  const energyInput = $('#energy-input');
  const alphaInput = $('#alpha-input');
  if (!energyInput || !alphaInput) return;

  const labCanvas = $('#lab-well');
  labCanvas?.style.setProperty('aspect-ratio', '4 / 3');
  const labScene = labCanvas ? createWellScene(labCanvas, { mode: 'lab', energy: Number(energyInput.value) }) : null;

  const growthChart = $('#growth-chart');
  const comparisonChart = $('#comparison-chart');
  let curveSamples = null;

  const readout = (id) => $(`#${id}`);

  function update() {
    const energy = Number(energyInput.value);
    const alpha = Number(alphaInput.value);
    const values = thresholdValues(energy, alpha);

    readout('energy-value').textContent = energy.toFixed(4);
    readout('alpha-value').textContent = alpha.toFixed(2);
    readout('readout-rminus').textContent = values.rMinus.toFixed(4);
    readout('readout-rplus').textContent = values.rPlus.toFixed(4);
    readout('readout-d').textContent = values.D.toFixed(4);
    readout('readout-beta').textContent = values.betaEffective.toFixed(4);
    readout('readout-onset').textContent = values.onsetEnergy.toFixed(4);
    readout('readout-maxabs').textContent = values.maxAbs.toFixed(4);

    const verdict = readout('verdict-text');
    if (values.attainable) {
      verdict.textContent = `Reachable at this energy: the threshold sits at ${(values.betaEffective * 100).toFixed(1)}% of the maximum absolute excursion.`;
    } else {
      verdict.textContent = `Not reachable at this energy: the threshold would need ${(values.betaEffective * 100).toFixed(0)}% of the maximum absolute excursion. Onset is E_α = ${values.onsetEnergy.toFixed(4)}.`;
    }

    labScene?.setEnergy(energy);
    if (growthChart) renderGrowthChart(growthChart, { markerEnergy: energy, samples: curveSamples });
    if (comparisonChart) renderComparisonChart(comparisonChart, { markerEnergy: energy });
  }

  energyInput.addEventListener('input', update);
  alphaInput.addEventListener('input', update);

  document.querySelectorAll('.presets [data-energy]').forEach((button) => {
    button.addEventListener('click', () => {
      energyInput.value = button.dataset.energy;
      update();
      energyInput.focus({ preventScroll: true });
    });
  });

  update();

  // The D(E) curve is sampled in a module worker; the path above already drew
  // the same curve on the main thread, so a worker failure changes nothing on
  // screen.
  try {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (event) => {
      if (event.data?.type !== 'd-curve' || !growthChart) return;
      curveSamples = event.data.points;
      renderGrowthChart(growthChart, { markerEnergy: Number(energyInput.value), samples: curveSamples });
      worker.terminate();
    });
    worker.addEventListener('error', () => worker.terminate());
    worker.postMessage({ type: 'd-curve', samples: 420 });
  } catch {
    /* keep the main-thread curve */
  }
}

/* ---------- boot ---------- */

typesetPageMath();
renderTable();
initHero();
initLab();

initPaperReader({
  dialog: $('#paper-reader'),
  openers: [$('#open-paper'), $('#open-paper-2')],
  contents: $('#paper-contents'),
  article: $('#paper-text'),
});
