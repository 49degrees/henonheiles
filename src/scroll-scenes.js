import {
  boundaryPoints,
  boundaryRadius,
  clamp,
  cubicPotential,
  geometricValues,
  mix,
  smoothstep,
  thresholdValues,
} from './geometry.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const NS = 'http://www.w3.org/2000/svg';
const ENERGY_MIN = 0.05;
const ENERGY_MAX = 0.1665;
const WELL_CENTER = 220;
const WELL_SCALE = 182;

function toPath(points, project, close = false) {
  const path = points.map((point, index) => {
    const [x, y] = project(point);
    return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(' ');
  return close ? `${path} Z` : path;
}

function write(selector, value) {
  const element = $(selector);
  if (element) element.textContent = value;
}

function progressThrough(element, startAt = 0.4) {
  if (!element) return 0;
  const rect = element.getBoundingClientRect();
  return clamp((window.innerHeight * startAt - rect.top) / Math.max(1, rect.height));
}

function pagePassProgress(element) {
  if (!element) return 0;
  const rect = element.getBoundingClientRect();
  return clamp((window.innerHeight - rect.top) / Math.max(1, window.innerHeight + rect.height));
}

export function createScrollScenes() {
  const hero = $('.hero');
  const heroCopy = $('.hero-copy');
  const heroFigure = $('.hero-figure');
  const heroContour = $('#hero-active-contour');
  const heroDot = $('#hero-sample-dot');
  const journey = $('[data-scroll-scene="argument"]');
  const journeyBoundary = $('#journey-boundary');
  const journeySample = $('#journey-sample');
  const geometrySection = $('#geometry');
  const geometryCurve = $('#geometry-chart-curve');
  const geometryScrollCursor = $('#geometry-scroll-cursor');
  const geometryScrollPoint = $('#geometry-scroll-point');
  const closingArt = $('.closing-art');
  let enabled = false;
  let frame = 0;

  function updateHero(progress) {
    if (!heroContour || !heroDot) return;
    const energy = mix(ENERGY_MIN, 0.158, smoothstep(0, 0.94, progress));
    const boundary = boundaryPoints(energy, 160);
    heroContour.setAttribute('d', toPath(boundary, ({ x, y }) => [320 + 280 * x, 260 - 280 * y], true));
    heroContour.style.strokeDasharray = '1';
    heroContour.style.strokeDashoffset = String(1 - progress);
    heroContour.style.opacity = String(0.28 + 0.72 * progress);

    const phi = 0.9 + progress * 8;
    const radius = 0.72 * boundaryRadius(energy, phi);
    heroDot.setAttribute('cx', (320 + 280 * radius * Math.cos(phi)).toFixed(2));
    heroDot.setAttribute('cy', (260 - 280 * radius * Math.sin(phi)).toFixed(2));
    heroDot.style.opacity = String(progress);
    write('#hero-scroll-readout', `scroll to unfold · E=${energy.toFixed(4)}`);
    const description = $('#hero-svg-desc');
    if (description) {
      description.textContent = `Three reference contours show energies 0.05, 0.10, and 0.15. The rust contour is an exact level set at scroll-selected energy ${energy.toFixed(4)}; the moving point is a configuration sample, not an orbit.`;
    }
    if (heroFigure) {
      heroFigure.style.transform = `translate3d(0, ${(progress * 24).toFixed(1)}px, 0) rotate(${(progress * 1.4).toFixed(2)}deg) scale(${(1 - progress * 0.025).toFixed(4)})`;
    }
    if (heroCopy) heroCopy.style.transform = `translate3d(0, ${(-progress * 16).toFixed(1)}px, 0)`;
  }

  function updateArgument(progress) {
    if (!journeyBoundary || !journeySample) return;
    const energy = mix(ENERGY_MIN, 0.165, smoothstep(0.02, 0.98, progress));
    const values = thresholdValues(energy, 1, 0.5);
    const points = boundaryPoints(energy, 220);
    journeyBoundary.setAttribute('d', toPath(points, ({ x, y }) => [WELL_CENTER + x * WELL_SCALE, WELL_CENTER - y * WELL_SCALE], true));

    const phi = 0.9 + progress * 8;
    const radius = 0.72 * boundaryRadius(energy, phi);
    const x = radius * Math.cos(phi);
    const y = radius * Math.sin(phi);
    const cubic = cubicPotential(x, y);
    journeySample.setAttribute('cx', (WELL_CENTER + x * WELL_SCALE).toFixed(2));
    journeySample.setAttribute('cy', (WELL_CENTER - y * WELL_SCALE).toFixed(2));

    write('#journey-energy', energy.toFixed(4));
    write('#journey-energy-small', energy.toFixed(4));
    write('#journey-energy-balance', energy.toFixed(4));
    write('#journey-radius', values.rMinus.toFixed(4));
    write('#journey-bound', values.D.toFixed(4));
    write('#journey-action', (energy - cubic).toFixed(4));
    write('#journey-cubic', cubic.toFixed(4));

    const available = $('#journey-range-fill');
    if (available) available.style.width = `${clamp(values.D / 2, 0, 1) * 100}%`;
    const fixedMarker = $('#journey-fixed-marker');
    if (fixedMarker) fixedMarker.style.left = '50%';
    const adaptiveMarker = $('#journey-adaptive-marker');
    if (adaptiveMarker) adaptiveMarker.style.left = `${values.adaptiveAlpha / 2 * 100}%`;

    const adaptive = progress >= 0.72;
    write('#journey-threshold-mode', adaptive ? 'NORMALIZED β = 0.5' : 'FIXED α = 1');
    write('#journey-verdict', adaptive
      ? 'The adaptive marker stays at 50% of the changing maximum.'
      : values.attainable
        ? 'Some states can meet the fixed threshold; an orbit need not reach them.'
        : 'The fixed threshold is above the available maximum.');
    write('#journey-step-readout', `SCROLL BEAT ${Math.min(4, Math.floor(progress * 4) + 1)} / 04`);

    const activeBeat = Math.min(3, Math.floor(progress * 4));
    $$('[data-scroll-beat]').forEach((beat, index) => {
      beat.classList.toggle('is-active', index === activeBeat);
    });
  }

  function updateGeometry(progress) {
    if (!geometryCurve || !geometryScrollCursor || !geometryScrollPoint) return;
    const energy = mix(ENERGY_MIN, 0.165, smoothstep(0.02, 0.98, progress));
    const values = geometricValues(energy);
    const x = 68 + (energy / ENERGY_MAX) * 552;
    const y = 250 - (values.D / 2) * 220;
    const rect = geometrySection.getBoundingClientRect();
    const inView = rect.bottom > 0 && rect.top < window.innerHeight;

    document.body.classList.toggle('geometry-scroll-active', inView);
    geometryCurve.style.strokeDasharray = '1';
    geometryCurve.style.strokeDashoffset = String(1 - progress);
    geometryScrollCursor.setAttribute('x1', x.toFixed(2));
    geometryScrollCursor.setAttribute('x2', x.toFixed(2));
    geometryScrollCursor.setAttribute('visibility', inView ? 'visible' : 'hidden');
    geometryScrollPoint.setAttribute('cx', x.toFixed(2));
    geometryScrollPoint.setAttribute('cy', y.toFixed(2));
    geometryScrollPoint.setAttribute('visibility', inView ? 'visible' : 'hidden');
    write('#geometry-scroll-readout', `SCROLL ENERGY E = ${energy.toFixed(4)} · D(E) = ${values.D.toFixed(4)}`);
  }

  function reset() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    heroContour?.style.removeProperty('stroke-dasharray');
    heroContour?.style.removeProperty('stroke-dashoffset');
    if (heroContour) heroContour.style.opacity = '0';
    if (heroDot) heroDot.style.opacity = '0';
    heroFigure?.style.removeProperty('transform');
    heroCopy?.style.removeProperty('transform');
    write('#hero-scroll-readout', 'scroll to unfold · E=.0500');
    write('#journey-step-readout', 'SCROLL TO UNFOLD');
    updateArgument(0);

    geometryCurve?.style.removeProperty('stroke-dasharray');
    geometryCurve?.style.removeProperty('stroke-dashoffset');
    document.body.classList.remove('geometry-scroll-active');
    geometryScrollCursor?.setAttribute('visibility', 'hidden');
    geometryScrollPoint?.setAttribute('visibility', 'hidden');
    write('#geometry-scroll-readout', 'SCROLL TO TRACE THE GEOMETRIC BOUND');
    closingArt?.style.removeProperty('transform');
  }

  function render() {
    frame = 0;
    if (!enabled) return;
    const heroProgress = hero ? clamp(-hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight * 0.9)) : 0;
    updateHero(heroProgress);
    updateArgument(progressThrough(journey));
    updateGeometry(pagePassProgress(geometrySection));
    const endingProgress = pagePassProgress($('.closing'));
    if (closingArt) {
      const rotation = mix(-12, 0, endingProgress);
      const scale = mix(1.12, 0.9, endingProgress);
      closingArt.style.transform = `rotate(${rotation.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    }
  }

  function schedule() {
    if (!enabled || frame) return;
    frame = window.requestAnimationFrame(render);
  }

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });

  return {
    setEnabled(value) {
      enabled = Boolean(value);
      if (enabled) render();
      else reset();
    },
  };
}
