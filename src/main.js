// Page entry. Plain ES module: no framework, no JSX, no TypeScript.
// Every displayed number is computed from src/geometry.js.

import 'katex/dist/katex.min.css';
import './styles.css';

import { mathHtml } from './math.js';
import {
  TABLE_ROWS,
  boundaryRadius,
  clamp,
  geometricValues,
  mix,
  potential,
  thresholdValues,
} from './geometry.js';
import { DEFAULT_DT, DEFAULT_STEPS } from './physics.js';
import { createWellScene } from './scenes/well.js';
import { renderComparisonChart, renderGrowthChart } from './scenes/chart.js';
import { initPaperReader } from './reader.js';

const $ = (selector, root = document) => root.querySelector(selector);

const formatDriftValue = (value) =>
  value === 0 ? '0' : value < 1e-3 ? value.toExponential(2) : value.toFixed(6);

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

  let lastPainted = -1;
  function paint() {
    if (!scene) return;
    if (!enabled) return;
    const rect = hero.getBoundingClientRect();
    const progress = clamp(-rect.top / Math.max(rect.height * 0.85, 1), 0, 1);
    // Skip redraws smaller than a pixel of travel: the hero mesh is the most
    // expensive main-thread drawing on the page.
    if (Math.abs(progress - lastPainted) < 0.0015) return;
    lastPainted = progress;
    scene.setFrame(progress, mix(0.125, 0.158, progress));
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

/* ---------- 3D world ---------- */

async function initWorldSection() {
  const section = $('#world');
  const canvas = $('#world-canvas');
  if (!section || !canvas) return;
  // Three.js is its own chunk and is fetched only when the reader approaches
  // the section, so first paint never waits for it.
  await new Promise((resolve) => {
    if (!('IntersectionObserver' in window)) {
      resolve();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        resolve();
      },
      { threshold: 0.02, rootMargin: '300px 0px' },
    );
    observer.observe(section);
  });
  const { initWorld } = await import('./scenes/world.js');
  const stage = initWorld({
    section,
    canvas,
    fallback: $('#world-fallback'),
    readouts: {
      energy: $('#world-energy'),
      d: $('#world-d'),
      fixed: $('#world-fixed'),
      adaptive: $('#world-adaptive'),
    },
    reduceMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  });

  const status = $('#world-orbit-status');
  if (!stage.supported || !stage.pick) {
    const button = $('#world-launch');
    if (button) button.hidden = true;
    if (status) {
      status.textContent = 'The 3D launching view needs WebGL, so it is not available here; the static figure and the research lab remain.';
    }
    return;
  }
  let worker = null;

  function launchAt(point) {
    if (!point) return;
    const energy = Number(stage.energy);
    const radius = Math.hypot(point.x, point.y);
    const phi = Math.atan2(point.y, point.x);
    const limit = boundaryRadius(energy, phi);
    let x = point.x;
    let y = point.y;
    if (!(radius < limit * 0.97)) {
      const r = 0.96 * limit;
      x = r * Math.cos(phi);
      y = r * Math.sin(phi);
    }
    if (!(energy - potential(x, y) > 0)) return;

    if (worker) worker.terminate();
    if (status) status.textContent = 'Integrating the bundle…';
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (event2) => {
      const data = event2.data;
      if (data.type !== 'ensemble-done') return;
      stage.setOrbit(data.orbit);
      stage.setEnsemble(data.trails, data.final);
      if (status) {
        status.textContent = `Launched ${data.count} nearby conditions at (${x.toFixed(3)}, ${y.toFixed(3)}), E = ${energy.toFixed(4)}; worst |ΔH| = ${formatDriftValue(data.maxDrift)} over the run. The bundle stays inside the well; the fade on exit is a display effect.`;
      }
      worker?.terminate();
      worker = null;
    });
    worker.addEventListener('error', () => {
      if (status) status.textContent = 'The integrator worker could not start, so no path was drawn.';
      worker?.terminate();
      worker = null;
    });
    worker.postMessage({
      type: 'ensemble',
      energy,
      x,
      y,
      heading: phi + Math.PI / 2,
      count: 48,
      steps: 4000,
      dt: DEFAULT_DT,
    });
  }

  canvas.addEventListener('click', (event) => {
    launchAt(stage.pick(event.clientX, event.clientY));
  });

  $('#world-launch')?.addEventListener('click', () => {
    const energy = Number(stage.energy);
    const phi = 0.9;
    const radius = 0.55 * boundaryRadius(energy, phi);
    launchAt({ x: radius * Math.cos(phi), y: radius * Math.sin(phi) });
  });
}

/* ---------- Table 1 wheel ---------- */

function initTableWheel() {
  const wheel = $('#table-wheel');
  const inner = $('#wheel-inner');
  if (!wheel || !inner) return;

  const count = TABLE_ROWS.length;
  const radius = 225;
  TABLE_ROWS.forEach(({ label, energy }, index) => {
    const values = geometricValues(energy);
    const face = document.createElement('div');
    face.className = 'wheel-face';
    face.style.transform = `rotateY(${(360 / count) * index}deg) translateZ(${radius}px)`;
    const energyLine = document.createElement('span');
    energyLine.textContent = `E = ${label}`;
    const value = document.createElement('strong');
    value.textContent = `D = ${values.D.toFixed(3)}`;
    const radii = document.createElement('span');
    radii.textContent = `r− ${values.rMinus.toFixed(3)} · r+ ${values.rPlus.toFixed(3)}`;
    face.append(energyLine, value, radii);
    inner.append(face);
  });

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let target = 0;
  let angle = 0;
  let visible = false;
  let running = false;

  const measure = () => {
    const rect = wheel.getBoundingClientRect();
    const centre = rect.top + rect.height / 2 - window.innerHeight / 2;
    // Half a turn through the reading pass.
    target = -(centre / window.innerHeight) * 180;
  };

  const tick = () => {
    running = false;
    angle += (target - angle) * 0.12;
    inner.style.transform = `rotateY(${angle}deg)`;
    if (visible && Math.abs(target - angle) > 0.05) {
      running = true;
      requestAnimationFrame(tick);
    }
  };

  const onScroll = () => {
    if (!visible) return;
    measure();
    if (!running) {
      running = true;
      requestAnimationFrame(tick);
    }
  };

  const observer = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    if (visible) onScroll();
  });
  observer.observe(wheel);

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  measure();
  angle = target;
  inner.style.transform = `rotateY(${angle}deg)`;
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

  const launchButton = $('#launch-orbit');
  const orbitStatus = $('#orbit-status');
  const driftMax = $('#drift-max');
  const driftFinal = $('#drift-final');
  const orbitSteps = $('#orbit-steps');
  const orbitEnergy = $('#orbit-energy');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let orbitWorker = null;
  let orbitPoints = [];

  const formatDrift = (value) => formatDriftValue(value);

  function stopOrbit(message) {
    if (orbitWorker) {
      orbitWorker.terminate();
      orbitWorker = null;
    }
    orbitPoints = [];
    labScene?.clearOrbit();
    for (const element of [driftMax, driftFinal, orbitSteps, orbitEnergy]) {
      if (element) element.textContent = '—';
    }
    if (orbitStatus && message) orbitStatus.textContent = message;
  }

  function launchOrbit(x, y, heading) {
    const energy = Number(energyInput.value);
    const radius = Math.hypot(x, y);
    const phi = Math.atan2(y, x);
    const limit = boundaryRadius(energy, phi);
    let px = x;
    let py = y;
    if (!(radius < limit) || !(energy - potential(x, y) > 0)) {
      const r = 0.98 * limit;
      px = r * Math.cos(phi);
      py = r * Math.sin(phi);
    }

    if (orbitWorker) orbitWorker.terminate();
    orbitPoints = [];
    labScene?.clearOrbit();
    orbitStatus.textContent = `Integrating ${DEFAULT_STEPS.toLocaleString('en-US')} steps at dt = ${DEFAULT_DT}…`;
    for (const element of [driftMax, driftFinal, orbitSteps]) {
      if (element) element.textContent = '…';
    }
    if (orbitEnergy) orbitEnergy.textContent = energy.toFixed(4);

    orbitWorker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    orbitWorker.addEventListener('message', (event) => {
      const data = event.data;
      if (data.type === 'orbit-batch') {
        orbitPoints.push(...data.points);
        if (!reduced) labScene?.setOrbit(orbitPoints.slice());
      } else if (data.type === 'orbit-done') {
        labScene?.setOrbit(orbitPoints.slice());
        if (driftMax) driftMax.textContent = formatDrift(data.maxDrift);
        if (driftFinal) driftFinal.textContent = formatDrift(data.finalDrift);
        if (orbitSteps) orbitSteps.textContent = `${data.steps.toLocaleString('en-US')} × ${data.dt}`;
        orbitStatus.textContent = `Launched at (${px.toFixed(3)}, ${py.toFixed(3)}) with V = ${potential(px, py).toFixed(4)} and E = ${energy.toFixed(4)}. The largest |ΔH| over ${data.steps.toLocaleString('en-US')} steps is ${formatDrift(data.maxDrift)}, with ${data.samples} drawn samples.`;
        orbitWorker?.terminate();
        orbitWorker = null;
      } else if (data.type === 'orbit-error') {
        orbitStatus.textContent = data.message;
        orbitWorker?.terminate();
        orbitWorker = null;
      }
    });
    orbitWorker.addEventListener('error', () => {
      orbitStatus.textContent = 'The integrator worker could not start, so no orbit was drawn.';
      orbitWorker?.terminate();
      orbitWorker = null;
    });
    orbitWorker.postMessage({
      type: 'orbit',
      energy,
      x: px,
      y: py,
      heading,
      steps: DEFAULT_STEPS,
      dt: DEFAULT_DT,
    });
  }

  launchButton?.addEventListener('click', () => {
    const energy = Number(energyInput.value);
    const phi = 0.9;
    const radius = 0.55 * boundaryRadius(energy, phi);
    launchOrbit(radius * Math.cos(phi), radius * Math.sin(phi), phi + Math.PI / 2);
  });

  labCanvas?.addEventListener('click', (event) => {
    if (!labScene) return;
    const rect = labCanvas.getBoundingClientRect();
    const point = labScene.screenToConfig(
      event.clientX - rect.left,
      event.clientY - rect.top,
      Number(energyInput.value),
    );
    if (!point) return;
    launchOrbit(point.x, point.y, Math.atan2(point.y, point.x) + Math.PI / 2);
  });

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
    stopOrbit('Energy changed. The previous orbit belonged to a different E; launch a new one.');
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
initWorldSection();
initTableWheel();
initLab();

initPaperReader({
  dialog: $('#paper-reader'),
  openers: [$('#open-paper'), $('#open-paper-2')],
  contents: $('#paper-contents'),
  article: $('#paper-text'),
});
