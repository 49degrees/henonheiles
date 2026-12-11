import { boundaryPoints, geometricValues, thresholdValues } from './geometry.js';
import { createScrollScenes } from './scroll-scenes.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const NS = 'http://www.w3.org/2000/svg';
const ENERGY_MAX = 0.1665;
const DEFAULTS = { energy: 0.1, alpha: 1, beta: 0.5, mode: 'fixed' };
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
let thresholdMode = 'fixed';
let currentEnergy = 0.1;
let revealObserver = null;
let scrollScenes = null;
let markdownProcessorPromise = null;
let paperLoaded = false;
let paperLoadingPromise = null;
let paperOpener = null;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function setText(selector, value) {
  const node = $(selector);
  if (node) node.textContent = value;
}

function svgPath(points, project, close = false) {
  const d = points.map((point, index) => {
    const [x, y] = project(point);
    return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(' ');
  return close ? `${d} Z` : d;
}

function drawHeroContours() {
  const contours = [
    ['#hero-contour-low', 0.05],
    ['#hero-contour-mid', 0.1],
    ['#hero-contour-high', 0.15],
  ];
  for (const [selector, energy] of contours) {
    const points = boundaryPoints(energy, 240);
    $(selector).setAttribute('d', svgPath(points, ({ x, y }) => [320 + 280 * x, 260 - 280 * y], true));
  }
}

function chartPoint(energy) {
  const { D } = geometricValues(energy);
  return {
    x: 68 + (energy / ENERGY_MAX) * 552,
    y: 250 - (D / 2) * 220,
  };
}

function drawGeometryCurve() {
  const points = [];
  for (let index = 0; index <= 220; index++) {
    const energy = Math.max(0.0001, (ENERGY_MAX * index) / 220);
    points.push({ energy, value: geometricValues(energy).D });
  }
  const curve = svgPath(points, ({ energy, value }) => [68 + (energy / ENERGY_MAX) * 552, 250 - (value / 2) * 220]);
  $('#geometry-chart-curve').setAttribute('d', curve);
  $('#geometry-chart-guide').setAttribute('d', curve);
}

function updateGeometryCursor(energy) {
  const { x, y } = chartPoint(energy);
  const cursor = $('#geometry-chart-cursor');
  cursor.setAttribute('x1', x.toFixed(2));
  cursor.setAttribute('x2', x.toFixed(2));
  cursor.setAttribute('visibility', 'visible');
  const point = $('#geometry-chart-point');
  point.setAttribute('cx', x.toFixed(2));
  point.setAttribute('cy', y.toFixed(2));
}

function drawWell(energy, values, compare) {
  const geometry = geometricValues(energy);
  const boundary = boundaryPoints(energy, 320);
  $('#lab-well-boundary').setAttribute('d', svgPath(boundary, ({ x, y }) => [220 + x * 190, 220 - y * 190], true));

  const extrema = $('#lab-extrema');
  extrema.replaceChildren();
  for (let index = 0; index < 3; index++) {
    const phi = -Math.PI / 6 + (index * 2 * Math.PI) / 3;
    const marker = document.createElementNS(NS, 'circle');
    marker.setAttribute('cx', (220 + geometry.rMinus * 190 * Math.cos(phi)).toFixed(3));
    marker.setAttribute('cy', (220 - geometry.rMinus * 190 * Math.sin(phi)).toFixed(3));
    marker.setAttribute('r', '4.5');
    marker.setAttribute('class', 'extremum-marker');
    marker.setAttribute('data-testid', 'global-extremum');
    extrema.append(marker);
    if (Math.abs(values.betaEffective - 1) <= 1e-9) {
      const fixedPoint = marker.cloneNode();
      fixedPoint.setAttribute('data-testid', 'fixed-extremum');
      extrema.append(fixedPoint);
    }
    if (compare && Math.abs(Number($('#beta-range').value) - 1) <= 1e-9) {
      const adaptivePoint = marker.cloneNode();
      adaptivePoint.setAttribute('data-testid', 'adaptive-extremum');
      extrema.append(adaptivePoint);
    }
  }

  $('#lab-well-desc').textContent =
    `Exact contour V(x, y) = E at energy ${energy.toFixed(4)}. ` +
    'The three rust points are global extrema of the absolute cubic potential on the boundary.';
}

function drawCalibrationCurve(alpha, energy, onsetEnergy) {
  const points = [];
  for (let index = 0; index <= 220; index++) {
    const sampleEnergy = Math.max(0.0001, (ENERGY_MAX * index) / 220);
    points.push({ energy: sampleEnergy, value: geometricValues(sampleEnergy).D });
  }
  $('#calibration-curve').setAttribute('d', svgPath(points, ({ energy: sampleEnergy, value }) => [65 + (sampleEnergy / ENERGY_MAX) * 585, 252 - (value / 2) * 220]));

  const thresholdY = 252 - (alpha / 2) * 220;
  const thresholdLine = $('#threshold-line');
  thresholdLine.setAttribute('y1', thresholdY.toFixed(2));
  thresholdLine.setAttribute('y2', thresholdY.toFixed(2));

  const onsetX = 65 + (clamp(onsetEnergy, 0, ENERGY_MAX) / ENERGY_MAX) * 585;
  const onsetLine = $('#onset-line');
  onsetLine.setAttribute('x1', onsetX.toFixed(2));
  onsetLine.setAttribute('x2', onsetX.toFixed(2));
  onsetLine.setAttribute('visibility', onsetEnergy <= ENERGY_MAX ? 'visible' : 'hidden');

  const geometry = geometricValues(energy);
  const point = $('#calibration-point');
  point.setAttribute('cx', (65 + (energy / ENERGY_MAX) * 585).toFixed(2));
  point.setAttribute('cy', (252 - (geometry.D / 2) * 220).toFixed(2));

  const summary = onsetEnergy <= ENERGY_MAX
    ? `D(E) reaches α = ${alpha.toFixed(2)} at Eα = ${onsetEnergy.toFixed(6)}.`
    : 'The selected threshold is above the maximum shown in this bounded-well range.';
  $('#calibration-chart-summary').textContent = summary;
  $('#calibration-chart-desc').textContent =
    `The increasing D absolute curve is compared with alpha ${alpha.toFixed(2)}. ` +
    `The geometric onset energy is ${onsetEnergy.toFixed(6)}.`;
}

function updateLab() {
  const energy = currentEnergy;
  const alpha = Number($('#alpha-range').value);
  const beta = Number($('#beta-range').value);
  const compare = thresholdMode === 'compare';
  const values = thresholdValues(energy, alpha, beta);

  setText('#energy-value', energy.toFixed(4));
  setText('#well-energy', energy.toFixed(4));
  setText('#alpha-value', alpha.toFixed(2));
  setText('#beta-value', beta.toFixed(2));

  if (document.activeElement !== $('#energy-number')) $('#energy-number').value = String(energy);
  if (document.activeElement !== $('#alpha-number')) $('#alpha-number').value = alpha.toFixed(2);
  if (document.activeElement !== $('#beta-number')) $('#beta-number').value = beta.toFixed(2);

  setText('#r-minus', values.rMinus.toFixed(4));
  setText('#r-plus', values.rPlus.toFixed(4));
  setText('#d-value', values.D.toFixed(4));
  setText('#max-value', values.maxAbs.toFixed(6));
  setText('#steep-value', values.steepRatio.toFixed(4));
  setText('#beta-effective', values.betaEffective.toFixed(4));
  setText('#onset-energy', values.onsetEnergy.toFixed(6));
  setText('#adaptive-alpha', values.adaptiveAlpha.toFixed(4));

  $('.adaptive-value').hidden = !compare;
  $('#compare-controls').hidden = !compare;
  $('#lab-panel').setAttribute('aria-labelledby', compare ? 'compare-tab' : 'fixed-tab');

  const attainable = $('#attainability');
  const attainableLabel = $('#attainability-label');
  const attainableDetail = $('#attainability-detail');
  attainable.classList.toggle('is-unattainable', !values.attainable);
  attainable.dataset.attainable = String(values.attainable);
  attainableLabel.textContent = `Geometrically ${values.attainable ? 'attainable' : 'unattainable'}`;
  if (values.attainable) {
    attainableDetail.textContent = 'Some states in the bounded well can meet this threshold. A particular orbit need not reach them.';
  } else {
    attainableDetail.textContent = 'The fixed threshold is above the global maximum, so no state in this well can meet it.';
  }
  if (compare) {
    const adaptiveDetail = beta === 1
      ? ' The normalized threshold β = 1 is met only at the three global extrema, marked with circles rather than shaded area.'
      : ` The normalized threshold remains at ${(beta * 100).toFixed(0)}% of the available maximum at every energy.`;
    attainableDetail.textContent += adaptiveDetail;
  }

  const percent = values.betaEffective * 100;
  setText('#fraction-text', `${percent.toFixed(1)}%`);
  $('#fraction-fill').style.width = `${clamp(percent, 0, 100)}%`;
  $('#fraction-fill').classList.toggle('is-overflow', percent > 100);
  $('#available-marker').style.left = '100%';
  const adaptiveMarker = $('#adaptive-marker');
  adaptiveMarker.hidden = !compare;
  adaptiveMarker.style.left = `${beta * 100}%`;
  setText('#fraction-note', compare
    ? `The fixed criterion requires ${percent.toFixed(1)}% of the maximum; the adaptive marker stays at β = ${beta.toFixed(2)}.`
    : values.attainable
      ? 'The fixed threshold uses this fraction of the global maximum absolute excursion in D_E.'
      : 'This threshold lies beyond the entire available absolute excursion in D_E.');
  $('#adaptive-fraction').hidden = !compare;
  setText('#adaptive-fraction', `Normalized: ${(beta * 100).toFixed(0)}% at every energy.`);

  drawWell(energy, values, compare);
  drawCalibrationCurve(alpha, energy, values.onsetEnergy);
  updateGeometryCursor(energy);
  $('#energy-range').setAttribute('aria-valuetext', `Energy ${energy.toFixed(4)}; maximum allowed is 0.1665`);
  $('#alpha-range').setAttribute('aria-valuetext', `Fixed threshold alpha ${alpha.toFixed(2)}`);
  $('#beta-range').setAttribute('aria-valuetext', `Normalized fraction beta ${beta.toFixed(2)}`);
}

function setMode(mode) {
  thresholdMode = mode === 'compare' ? 'compare' : 'fixed';
  const compare = thresholdMode === 'compare';
  $('#fixed-tab').setAttribute('aria-selected', String(!compare));
  $('#fixed-tab').tabIndex = compare ? -1 : 0;
  $('#compare-tab').setAttribute('aria-selected', String(compare));
  $('#compare-tab').tabIndex = compare ? 0 : -1;
  $('#lab-panel').setAttribute('aria-labelledby', compare ? 'compare-tab' : 'fixed-tab');
  document.body.dataset.thresholdMode = thresholdMode;
  updateLab();
}

function pairRangeAndNumber(rangeSelector, numberSelector, onUpdate, onValueChange = () => {}) {
  const range = $(rangeSelector);
  const number = $(numberSelector);
  const format = (value) => String(Number(value));

  range.addEventListener('input', () => {
    const value = Number(range.value);
    onValueChange(value);
    if (document.activeElement !== number) number.value = format(value);
    onUpdate();
  });

  number.addEventListener('input', () => {
    const value = Number(number.value);
    if (number.value.trim() === '' || !Number.isFinite(value)) return;
    const min = Number(range.min);
    const max = Number(range.max);
    if (value < min || value > max) return;
    onValueChange(value);
    range.value = String(value);
    onUpdate();
  });

  const commit = () => {
    const value = Number(number.value);
    if (number.value.trim() === '' || !Number.isFinite(value)) {
      number.value = format(range.value);
      return;
    }
    const clamped = clamp(value, Number(range.min), Number(range.max));
    onValueChange(clamped);
    range.value = String(clamped);
    number.value = format(clamped);
    onUpdate();
  };
  number.addEventListener('change', commit);
  number.addEventListener('blur', commit);
}

function slugify(text) {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'section';
}

function labelScrollablePaperContent() {
  const article = $('#paper-content');
  $$('.katex-display', article).forEach((equation, index) => {
    if (equation.scrollWidth > equation.clientWidth + 1) {
      equation.tabIndex = 0;
      equation.setAttribute('role', 'region');
      equation.setAttribute('aria-label', `Displayed equation ${index + 1}; scroll horizontally to read the full expression`);
    } else {
      equation.removeAttribute('tabindex');
      equation.removeAttribute('role');
      equation.removeAttribute('aria-label');
    }
  });
  $$('pre', article).forEach((block, index) => {
    if (block.scrollWidth > block.clientWidth + 1) {
      block.tabIndex = 0;
      block.setAttribute('role', 'region');
      block.setAttribute('aria-label', `Scrollable code or output block ${index + 1}`);
    } else {
      block.removeAttribute('tabindex');
      block.removeAttribute('role');
      block.removeAttribute('aria-label');
    }
  });
}

function getMarkdownProcessor() {
  if (!markdownProcessorPromise) {
    markdownProcessorPromise = Promise.all([
      import('unified'),
      import('remark-parse'),
      import('remark-gfm'),
      import('remark-math'),
      import('remark-rehype'),
      import('rehype-katex'),
      import('rehype-stringify'),
      import('katex/dist/katex.min.css'),
    ]).then(([unifiedModule, parseModule, gfmModule, mathModule, rehypeModule, katexModule, stringifyModule]) =>
      unifiedModule.unified()
        .use(parseModule.default)
        .use(gfmModule.default)
        .use(mathModule.default)
        .use(rehypeModule.default)
        .use(katexModule.default, { throwOnError: false, trust: false })
        .use(stringifyModule.default));
  }
  return markdownProcessorPromise;
}

async function loadPaper() {
  if (paperLoaded) return;
  if (paperLoadingPromise) return paperLoadingPromise;
  paperLoadingPromise = (async () => {
    const response = await fetch('/research-paper.md');
    if (!response.ok) throw new Error(`Paper request failed (${response.status}).`);
    const markdown = (await response.text()).replace(/^\$\$([^\n]*)\$\$$/gm, (_match, equation) => `\n\n$$\n${equation}\n$$\n\n`);
    const markdownProcessor = await getMarkdownProcessor();
    const rendered = await markdownProcessor.process(markdown);
    const article = $('#paper-content');
    article.innerHTML = String(rendered);
    $$('img', article).forEach((image) => {
      image.loading = 'lazy';
      image.decoding = 'async';
    });
    const usedIds = new Set();
    const headings = $$('h2, h3', article);
    const toc = $('#paper-toc-list');
    toc.replaceChildren();
    for (const heading of headings) {
      const base = `paper-${slugify(heading.textContent)}`;
      let id = base;
      let suffix = 2;
      while (usedIds.has(id)) id = `${base}-${suffix++}`;
      usedIds.add(id);
      heading.id = id;
      const item = document.createElement('li');
      if (heading.tagName === 'H3') item.classList.add('toc-subsection');
      const link = document.createElement('a');
      link.href = `#${id}`;
      link.textContent = heading.textContent.trim();
      item.append(link);
      toc.append(item);
    }
    labelScrollablePaperContent();
    window.addEventListener('resize', labelScrollablePaperContent, { passive: true });
    paperLoaded = true;
  })().catch((error) => {
    paperLoadingPromise = null;
    $('#paper-content').innerHTML =
      '<p class="paper-error">The reader could not load the formatted paper. The complete Markdown source remains available.</p>' +
      '<p><a href="/research-paper.md">Open the source paper</a></p>';
    throw error;
  });
  return paperLoadingPromise;
}

async function openPaper(opener, updateAddress = true) {
  if (opener instanceof HTMLElement) paperOpener = opener;
  const dialog = $('#paper-dialog');
  if (!dialog.open) dialog.showModal();
  if (updateAddress && window.location.hash !== '#paper') {
    history.pushState(null, '', `${window.location.pathname}${window.location.search}#paper`);
  }
  $('#paper-close').focus();
  try {
    await loadPaper();
  } catch (error) {
    console.error('Could not render research-paper.md', error);
  }
}

function closePaper() {
  const dialog = $('#paper-dialog');
  if (dialog.open) dialog.close();
  if (window.location.hash === '#paper') {
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  }
}

function setMotion(enabled) {
  const motionToggle = $('#motion-toggle');
  const motionStatus = $('#motion-status');
  const effective = Boolean(enabled && !motionPreference.matches);
  revealObserver?.disconnect();
  revealObserver = null;
  document.body.classList.toggle('motion-enabled', effective);
  motionToggle.setAttribute('aria-pressed', String(effective));
  motionToggle.textContent = `MOTION ${effective ? 'ON' : 'OFF'}`;
  motionToggle.title = effective
    ? 'Turn off optional reveal effects; all content stays readable.'
    : motionPreference.matches
      ? 'Motion is off because your system requests reduced motion.'
      : 'Turn on optional reveal effects; all content stays readable.';
  motionStatus.hidden = effective;
  scrollScenes?.setEnabled(effective);
  if (effective && 'IntersectionObserver' in window) {
    revealObserver = new IntersectionObserver((entries, currentObserver) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-visible');
        currentObserver.unobserve(entry.target);
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    $$('[data-reveal]').forEach((node) => {
      node.classList.remove('is-visible');
      revealObserver.observe(node);
    });
  } else {
    $$('[data-reveal]').forEach((node) => node.classList.add('is-visible'));
  }
}

function enableControls() {
  document.body.classList.add('js-enabled');
  $$('button:disabled, input:disabled').forEach((control) => control.disabled = false);
  $('#motion-toggle').disabled = motionPreference.matches;
  if (motionPreference.matches) {
    $('#motion-toggle').textContent = 'MOTION OFF';
    $('#motion-toggle').setAttribute('aria-pressed', 'false');
  }
}

function initializeNavigation() {
  const toggle = $('#menu-toggle');
  const navigation = $('#main-nav');
  const closeMenu = () => {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open navigation menu');
    navigation.classList.remove('is-open');
  };

  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    navigation.classList.toggle('is-open', open);
  });
  $$('a', navigation).forEach((link) => link.addEventListener('click', closeMenu));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') closeMenu();
  });
}

function initializePaperReader() {
  const dialog = $('#paper-dialog');
  const launchers = [$('#paper-open'), $('#paper-open-bottom')];
  for (const launcher of launchers) launcher.addEventListener('click', () => openPaper(launcher));
  $('#paper-close').addEventListener('click', closePaper);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closePaper();
  });
  dialog.addEventListener('close', () => {
    if (window.location.hash === '#paper') {
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    paperOpener?.focus({ preventScroll: true });
    paperOpener = null;
  });
  $('#paper-toc').addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#paper-"]');
    if (!link) return;
    event.preventDefault();
    const target = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (!target) return;
    target.scrollIntoView({ behavior: motionPreference.matches ? 'auto' : 'smooth', block: 'start' });
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });

  const syncHash = () => {
    if (window.location.hash === '#paper' && !dialog.open) {
      openPaper(document.activeElement instanceof HTMLElement ? document.activeElement : null, false);
    } else if (window.location.hash !== '#paper' && dialog.open) {
      paperOpener = null;
      dialog.close();
    }
  };
  window.addEventListener('hashchange', syncHash);
  window.addEventListener('popstate', syncHash);
  if (window.location.hash === '#paper') openPaper(null, false);
}

function initializeLab() {
  currentEnergy = Number($('#energy-range').value);
  pairRangeAndNumber('#energy-range', '#energy-number', updateLab, (value) => { currentEnergy = value; });
  pairRangeAndNumber('#alpha-range', '#alpha-number', updateLab);
  pairRangeAndNumber('#beta-range', '#beta-number', updateLab);

  for (const button of $$('[data-energy]')) {
    button.addEventListener('click', () => {
      const energy = Number(button.dataset.energy);
      currentEnergy = energy;
      $('#energy-range').value = String(energy);
      $('#energy-number').value = String(energy);
      updateLab();
    });
  }

  const tabs = [$('#fixed-tab'), $('#compare-tab')];
  tabs[0].addEventListener('click', () => setMode('fixed'));
  tabs[1].addEventListener('click', () => setMode('compare'));
  tabs.forEach((tab, index) => tab.addEventListener('keydown', (event) => {
    const nextIndex = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? (index + 1) % tabs.length
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? (index + tabs.length - 1) % tabs.length
        : event.key === 'Home' ? 0
          : event.key === 'End' ? tabs.length - 1
            : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    setMode(nextIndex === 0 ? 'fixed' : 'compare');
    tabs[nextIndex].focus();
  }));

  $('#reset-lab').addEventListener('click', () => {
    currentEnergy = DEFAULTS.energy;
    $('#energy-range').value = String(DEFAULTS.energy);
    $('#energy-number').value = String(DEFAULTS.energy);
    $('#alpha-range').value = String(DEFAULTS.alpha);
    $('#alpha-number').value = DEFAULTS.alpha.toFixed(2);
    $('#beta-range').value = String(DEFAULTS.beta);
    $('#beta-number').value = DEFAULTS.beta.toFixed(2);
    setMode(DEFAULTS.mode);
  });

  updateLab();
}

function renderGeometryTable() {
  const rows = [
    { label: '0.050', energy: 0.05 },
    { label: '1/12', energy: 1 / 12 },
    { label: '0.100', energy: 0.1 },
    { label: '1/8', energy: 1 / 8 },
    { label: '0.150', energy: 0.15 },
    { label: '0.165', energy: 0.165 },
  ];
  const body = $('#geometry-table-body');
  const tableRows = rows.map(({ label, energy }) => {
    const values = geometricValues(energy);
    return [label, values.rMinus.toFixed(4), values.rPlus.toFixed(4), values.D.toFixed(4), values.steepRatio.toFixed(4)];
  });
  tableRows.push(['1/6− (limit)', '1.0000', '0.5000', '2.0000', '0.2500']);
  body.replaceChildren(...tableRows.map((values) => {
    const row = document.createElement('tr');
    for (const text of values) {
      const cell = document.createElement('td');
      cell.textContent = text;
      row.append(cell);
    }
    return row;
  }));
}

function initializeMotion() {
  let active = !motionPreference.matches;
  $('#motion-toggle').addEventListener('click', () => {
    if (motionPreference.matches) return;
    active = !active;
    setMotion(active);
  });
  motionPreference.addEventListener('change', (event) => {
    if (event.matches) {
      active = false;
      setMotion(false);
      $('#motion-toggle').disabled = true;
    } else {
      $('#motion-toggle').disabled = false;
    }
  });
  setMotion(active);
}

function initialize() {
  enableControls();
  drawHeroContours();
  drawGeometryCurve();
  renderGeometryTable();
  initializeNavigation();
  initializePaperReader();
  initializeLab();
  initializeMotion();
  scrollScenes = createScrollScenes();
  scrollScenes.setEnabled(document.body.classList.contains('motion-enabled'));
}

initialize();
