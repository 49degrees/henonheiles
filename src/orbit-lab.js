import { boundaryPoints } from './geometry.js';
import { hamiltonian, launchOrbit, step } from './physics.js';

const MAX_STEPS = 12_000;
const SVG_SAMPLES = 360;
const RENDER_INTERVAL = 1000 / 30;

const elements = {
  energy: document.querySelector('#energy-input'),
  energyOutput: document.querySelector('#energy-output'),
  plotEnergy: document.querySelector('#plot-energy'),
  x: document.querySelector('#x-input'),
  y: document.querySelector('#y-input'),
  angle: document.querySelector('#angle-input'),
  angleOutput: document.querySelector('#angle-output'),
  dt: document.querySelector('#dt-input'),
  traceLength: document.querySelector('#trace-length-input'),
  speed: document.querySelector('#speed-input'),
  boundary: document.querySelector('#well-boundary'),
  orbit: document.querySelector('#orbit-trace'),
  initialMarker: document.querySelector('#initial-marker'),
  currentMarker: document.querySelector('#current-marker'),
  plotDescription: document.querySelector('#plot-description'),
  time: document.querySelector('#time-readout'),
  steps: document.querySelector('#step-readout'),
  energyValue: document.querySelector('#hamiltonian-readout'),
  energyError: document.querySelector('#energy-error-readout'),
  position: document.querySelector('#position-readout'),
  momentum: document.querySelector('#momentum-readout'),
  launchButton: document.querySelector('#launch-button'),
  stepButton: document.querySelector('#step-button'),
  plotButton: document.querySelector('#plot-button'),
  runButton: document.querySelector('#run-button'),
  validation: document.querySelector('#validation-message'),
  status: document.querySelector('#orbit-status'),
  reducedMotionNote: document.querySelector('#reduced-motion-note'),
};

let state = null;
let initialState = null;
let config = null;
let initialHamiltonian = 0;
let stepCount = 0;
let trajectory = [];
let running = false;
let animationId = 0;
let lastRenderTime = 0;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function readConfig() {
  return {
    energy: Number(elements.energy.value),
    x: Number(elements.x.value),
    y: Number(elements.y.value),
    angle: (Number(elements.angle.value) * Math.PI) / 180,
    dt: Number(elements.dt.value),
  };
}

function setStatus(message) {
  elements.status.textContent = message;
}

function setValidation(message = '') {
  elements.validation.textContent = message;
  elements.validation.hidden = !message;
}

function formatNumber(value, digits = 5) {
  return Number.isFinite(value) ? value.toFixed(digits) : '—';
}

function formatError(value) {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0.000e+0';
  return value.toExponential(3);
}

function updateEnergyLabels() {
  const energy = Number(elements.energy.value);
  const text = formatNumber(energy, 4);
  elements.energyOutput.value = text;
  elements.energyOutput.textContent = text;
  elements.plotEnergy.value = text;
  elements.plotEnergy.textContent = text;
  elements.energy.setAttribute('aria-valuetext', `Energy ${text}; below one sixth`);
  drawBoundary(energy);
}

function drawBoundary(energy) {
  const points = boundaryPoints(energy, SVG_SAMPLES);
  const path = points.map((point, index) => {
    const command = index === 0 ? 'M' : 'L';
    return `${command}${point.x.toFixed(5)} ${(-point.y).toFixed(5)}`;
  }).join(' ') + ' Z';
  elements.boundary.setAttribute('d', path);
}

function pauseRun(updateStatus = true) {
  if (!running) return;
  running = false;
  cancelAnimationFrame(animationId);
  elements.runButton.textContent = 'Run live';
  elements.runButton.setAttribute('aria-pressed', 'false');
  elements.stepButton.disabled = false;
  elements.plotButton.disabled = false;
  elements.launchButton.disabled = false;
  if (updateStatus) setStatus(`Paused at integration step ${stepCount.toLocaleString()}.`);
}

function clearOrbit(message = 'Settings changed. Launch an orbit to apply the new initial condition.') {
  pauseRun(false);
  state = null;
  initialState = null;
  config = null;
  initialHamiltonian = 0;
  stepCount = 0;
  trajectory = [];
  elements.orbit.setAttribute('d', '');
  elements.initialMarker.setAttribute('visibility', 'hidden');
  elements.currentMarker.setAttribute('visibility', 'hidden');
  elements.time.value = '0.0000';
  elements.time.textContent = '0.0000';
  elements.steps.value = '0';
  elements.steps.textContent = '0';
  elements.energyValue.value = '—';
  elements.energyValue.textContent = '—';
  elements.energyError.value = '—';
  elements.energyError.textContent = '—';
  elements.position.value = '—';
  elements.position.textContent = '—';
  elements.momentum.value = '—';
  elements.momentum.textContent = '—';
  elements.plotDescription.textContent = 'The dark curve is the exact V(x, y) = E boundary of the origin-connected well. Set an initial condition to display an integrated orbit.';
  setValidation();
  setStatus(message);
}

function renderOrbit() {
  if (!state || !initialState || !config) return;

  const path = trajectory.map((point, index) => {
    const command = index === 0 ? 'M' : 'L';
    return `${command}${point.x.toFixed(5)} ${(-point.y).toFixed(5)}`;
  }).join(' ');
  elements.orbit.setAttribute('d', path);

  elements.initialMarker.setAttribute('cx', initialState.x.toFixed(5));
  elements.initialMarker.setAttribute('cy', (-initialState.y).toFixed(5));
  elements.initialMarker.setAttribute('visibility', 'visible');
  elements.currentMarker.setAttribute('cx', state.x.toFixed(5));
  elements.currentMarker.setAttribute('cy', (-state.y).toFixed(5));
  elements.currentMarker.setAttribute('visibility', 'visible');

  const currentHamiltonian = hamiltonian(state);
  const drift = currentHamiltonian - initialHamiltonian;
  elements.time.value = formatNumber(stepCount * config.dt, 4);
  elements.time.textContent = elements.time.value;
  elements.steps.value = stepCount.toLocaleString();
  elements.steps.textContent = elements.steps.value;
  elements.energyValue.value = formatNumber(currentHamiltonian, 8);
  elements.energyValue.textContent = elements.energyValue.value;
  elements.energyError.value = formatError(drift);
  elements.energyError.textContent = elements.energyError.value;
  elements.position.value = `(${formatNumber(state.x, 5)}, ${formatNumber(state.y, 5)})`;
  elements.position.textContent = elements.position.value;
  elements.momentum.value = `(${formatNumber(state.px, 5)}, ${formatNumber(state.py, 5)})`;
  elements.momentum.textContent = elements.momentum.value;
  elements.plotDescription.textContent =
    `The dark curve is the exact bounded-well boundary at energy ${config.energy.toFixed(4)}. ` +
    `The violet path contains ${stepCount.toLocaleString()} numerically integrated steps. ` +
    `The initial position is marked in rust and the current position in dark violet.`;
}

function launchOrbitFromControls() {
  pauseRun(false);
  const nextConfig = readConfig();
  try {
    const nextState = launchOrbit(
      nextConfig.x,
      nextConfig.y,
      nextConfig.energy,
      nextConfig.angle,
    );
    config = nextConfig;
    state = nextState;
    initialState = { ...nextState };
    initialHamiltonian = hamiltonian(nextState);
    stepCount = 0;
    trajectory = [{ ...nextState }];
    setValidation();
    renderOrbit();
    setStatus(
      `Orbit launched at E=${config.energy.toFixed(4)}. ` +
      `Initial Hamiltonian ${initialHamiltonian.toFixed(8)}.`,
    );
    return true;
  } catch (error) {
    clearOrbit();
    const message = error instanceof Error ? error.message : 'The initial condition is invalid.';
    setValidation(message);
    setStatus('The orbit was not launched. Correct the initial condition and try again.');
    return false;
  }
}

function advanceSteps(count) {
  if (!state || !config) return false;
  for (let index = 0; index < count; index++) {
    if (stepCount >= MAX_STEPS) return false;
    const nextState = step(state, config.dt);
    if (![nextState.x, nextState.y, nextState.px, nextState.py].every(Number.isFinite)) {
      pauseRun(false);
      setValidation('Integration stopped because the state became non-finite. Reduce the time step and relaunch.');
      setStatus('Numerical integration stopped safely.');
      return false;
    }
    state = nextState;
    trajectory.push(nextState);
    stepCount += 1;
  }
  return true;
}

function handleSingleStep() {
  if (!state && !launchOrbitFromControls()) return;
  if (!advanceSteps(1)) {
    setStatus(`Step limit reached (${MAX_STEPS.toLocaleString()}). Launch again to start a new trace.`);
    return;
  }
  renderOrbit();
  setStatus(`Advanced one Yoshida step. Current time ${elements.time.value}.`);
}

function plotStaticTrace() {
  if (!launchOrbitFromControls()) return;
  const requestedSteps = Number(elements.traceLength.value);
  const completed = advanceSteps(requestedSteps);
  renderOrbit();
  if (completed) {
    setStatus(
      `Static trace plotted: ${stepCount.toLocaleString()} Yoshida steps over ` +
      `${elements.time.value} time units.`,
    );
  } else {
    setStatus(`Trace stopped at the ${MAX_STEPS.toLocaleString()}-step safety limit.`);
  }
}

function animationFrame(now) {
  if (!running) return;
  if (now - lastRenderTime >= RENDER_INTERVAL) {
    lastRenderTime = now;
    const stepsPerFrame = Number(elements.speed.value);
    const completed = advanceSteps(stepsPerFrame);
    renderOrbit();
    if (!completed) {
      if (running) {
        pauseRun(false);
        setStatus(`Run paused at the ${stepCount.toLocaleString()}-step safety limit.`);
      }
      return;
    }
    if (stepCount >= MAX_STEPS) {
      pauseRun(false);
      setStatus(`Run paused at the ${stepCount.toLocaleString()}-step safety limit.`);
      return;
    }
  }
  animationId = requestAnimationFrame(animationFrame);
}

function toggleRun() {
  if (reducedMotion.matches) return;
  if (running) {
    pauseRun();
    return;
  }
  if (!state && !launchOrbitFromControls()) return;
  if (stepCount >= MAX_STEPS) {
    setStatus(`The ${MAX_STEPS.toLocaleString()}-step safety limit has been reached. Launch again to reset.`);
    return;
  }
  setValidation();
  running = true;
  lastRenderTime = 0;
  elements.runButton.textContent = 'Pause run';
  elements.runButton.setAttribute('aria-pressed', 'true');
  elements.stepButton.disabled = true;
  elements.plotButton.disabled = true;
  elements.launchButton.disabled = false;
  setStatus(`Live integration running at ${elements.speed.value} steps per frame.`);
  animationId = requestAnimationFrame(animationFrame);
}

function updateMotionPreference() {
  const isReduced = reducedMotion.matches;
  elements.runButton.disabled = isReduced;
  if (isReduced) {
    elements.runButton.setAttribute('aria-describedby', 'reduced-motion-note');
  } else {
    elements.runButton.removeAttribute('aria-describedby');
  }
  elements.reducedMotionNote.hidden = !isReduced;
  if (isReduced && running) {
    pauseRun(false);
    setStatus('Live animation paused because reduced motion is enabled. Static plotting and single steps remain available.');
  }
}

function handleSettingChange(event) {
  if (event.target === elements.energy) updateEnergyLabels();
  clearOrbit();
}

for (const input of [elements.energy, elements.x, elements.y, elements.angle]) {
  input.addEventListener('input', handleSettingChange);
}
for (const select of [elements.dt, elements.traceLength, elements.speed]) {
  select.addEventListener('change', handleSettingChange);
}

elements.angle.addEventListener('input', () => {
  const angle = Number(elements.angle.value);
  const text = `${angle}°`;
  elements.angleOutput.value = text;
  elements.angleOutput.textContent = text;
});
elements.launchButton.addEventListener('click', launchOrbitFromControls);
elements.stepButton.addEventListener('click', handleSingleStep);
elements.plotButton.addEventListener('click', plotStaticTrace);
elements.runButton.addEventListener('click', toggleRun);
reducedMotion.addEventListener('change', updateMotionPreference);

updateEnergyLabels();
const initialAngle = `${Number(elements.angle.value)}°`;
elements.angleOutput.value = initialAngle;
elements.angleOutput.textContent = initialAngle;
updateMotionPreference();
launchOrbitFromControls();
