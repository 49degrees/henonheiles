// Canvas scenes for the bounded well. Everything drawn here is computed from
// src/geometry.js: the potential mesh, the level contours, the boundary at the
// current energy, and the three saddle rays. No trajectory is drawn, scripted
// or implied.

import {
  boundaryPoints,
  boundaryRadius,
  cubicPotential,
  potential,
  ESCAPE_ENERGY,
  smoothstep,
} from '../geometry.js';

const INK = '#262329';
const VIOLET = '#7954c5';
const PAPER = '#f7f6f2';
const MUTED = '#827a89';

const MESH = buildMesh();
const CONTOURS = buildContours();

function buildMesh() {
  const lines = [];
  for (let axis = 0; axis < 2; axis++) {
    for (let j = -26; j <= 26; j++) {
      let line = [];
      for (let i = 0; i <= 100; i++) {
        const a = j / 25;
        const b = -1.15 + (i / 100) * 2.3;
        const x = axis === 0 ? a : b;
        const y = axis === 0 ? b : a;
        const z = potential(x, y);
        if (x * x + y * y <= 1.32 ** 2 && z < 0.66) {
          line.push({ x, y, z });
        } else if (line.length > 1) {
          lines.push(line);
          line = [];
        } else {
          line = [];
        }
      }
      if (line.length > 1) lines.push(line);
    }
  }
  return lines;
}

function buildContours() {
  return Array.from({ length: 15 }, (_, i) => {
    const energy = 0.008 + (i / 14) * (ESCAPE_ENERGY - 1e-6 - 0.008);
    return boundaryPoints(energy, 200).map(({ x, y }) => ({ x, y, z: energy }));
  });
}

function projection(width, height, mode, progress) {
  const hero = mode === 'hero';
  const flatten = hero ? smoothstep(0.12, 1, progress) * 0.62 : 0.55;
  const angle = hero ? -0.32 + progress * 0.72 : -0.3;
  const narrow = hero && width < 700;
  const scale = Math.min(width / (narrow ? 2.7 : hero ? 2.9 : 2.5), height / (hero ? 2.2 : 2.05)) * (hero ? 1.05 + progress * 0.08 : 1);
  const centerX = width * (hero ? (narrow ? 0.5 : 0.73) : 0.5);
  // On phones the art sits in the upper half so the headline and copy below it
  // stay legible; the wide layout keeps it to the right of the type.
  const centerY = height * (hero ? (narrow ? 0.44 : 0.68) : 0.56);
  const tilt = hero ? 0.52 + flatten * 0.48 : 0.92;
  const zScale = hero ? 2.18 * (1 - flatten) : 1.35;
  return { angle, scale, centerX, centerY, tilt, zScale };
}

export function createWellScene(canvas, { mode = 'hero', energy = 0.125, progress = 0 } = {}) {
  const context = canvas.getContext('2d');
  if (!context) return null;
  const state = { energy, progress, mode };
  let size = { width: 0, height: 0 };
  let view = null;
  let orbit = null;

  function projectFrom(projectionParams) {
    const { angle, scale, centerX, centerY, tilt, zScale } = projectionParams;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return ({ x, y, z }) => {
      const u = x * cos - y * sin;
      const v = x * sin + y * cos;
      return [centerX + u * scale, centerY - (v * tilt + z * zScale) * scale];
    };
  }

  function render() {
    const { width, height } = size;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    view = projection(width, height, state.mode, state.progress);
    const project = projectFrom(view);
    const hero = state.mode === 'hero';
    const flatten = hero ? smoothstep(0.12, 1, state.progress) * 0.62 : 0.55;

    const trace = (points) => {
      context.beginPath();
      points.forEach((point, index) => {
        const [x, y] = project(point);
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
    };

    context.strokeStyle = `rgba(64, 62, 64, ${0.27 - flatten * 0.23})`;
    context.lineWidth = 0.6;
    for (const line of MESH) {
      trace(line);
      context.stroke();
    }

    context.lineWidth = 0.85;
    context.strokeStyle = `rgba(93, 77, 124, ${0.12 + flatten * 0.08})`;
    for (const line of CONTOURS) {
      trace(line);
      context.stroke();
    }

    const boundary = boundaryPoints(state.energy, 260).map(({ x, y }) => ({ x, y, z: state.energy }));
    trace(boundary);
    context.fillStyle = `rgba(119, 83, 196, ${hero ? 0.075 : 0.11})`;
    context.fill();
    context.strokeStyle = VIOLET;
    context.lineWidth = hero ? 2.3 : 2;
    context.stroke();

    // An orbit is only ever drawn from integrator output handed in by the page.
    if (orbit && orbit.length > 1) {
      context.beginPath();
      orbit.forEach(([x, y], index) => {
        const [px, py] = project({ x, y, z: potential(x, y) });
        if (index === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      });
      context.strokeStyle = 'rgba(119, 83, 196, 0.72)';
      context.lineWidth = 1.3;
      context.lineJoin = 'round';
      context.stroke();
      const head = orbit[orbit.length - 1];
      const [hx, hy] = project({ x: head[0], y: head[1], z: potential(head[0], head[1]) });
      context.beginPath();
      context.arc(hx, hy, 3.4, 0, Math.PI * 2);
      context.fillStyle = VIOLET;
      context.fill();
    }

    // Rays stop at the actual saddle coordinates, not at the well boundary.
    const rays = [Math.PI / 2, (7 * Math.PI) / 6, (11 * Math.PI) / 6];
    context.font = '11px "IBM Plex Mono", monospace';
    rays.forEach((phi, index) => {
      const x = Math.cos(phi);
      const y = Math.sin(phi);
      context.setLineDash([3, 6]);
      context.strokeStyle = `rgba(77, 68, 86, ${hero ? 0.32 : 0.5})`;
      context.lineWidth = 0.8;
      trace([{ x: 0, y: 0, z: state.energy }, { x, y, z: state.energy }]);
      context.stroke();
      context.setLineDash([]);
      const [sx, sy] = project({ x, y, z: state.energy });
      context.beginPath();
      context.arc(sx, sy, 3, 0, Math.PI * 2);
      context.fillStyle = PAPER;
      context.fill();
      context.strokeStyle = '#89828d';
      context.stroke();
      if (!hero || width > 560) {
        context.fillStyle = MUTED;
        context.fillText(`S${index + 1}`, sx + 9, sy - 8);
      }
    });

    // A static configuration sample on the saddle-approach ray: a geometric
    // mark of the largest negative excursion, not a moving particle.
    const samplePhi = Math.PI / 2;
    const boundedEnergy = Math.min(Math.max(state.energy, 1e-6), ESCAPE_ENERGY - 1e-9);
    const sampleRadius = 0.72 * boundaryRadius(boundedEnergy, samplePhi);
    const sampleX = sampleRadius * Math.cos(samplePhi);
    const sampleY = sampleRadius * Math.sin(samplePhi);
    if (sampleRadius > 0 && !orbit) {
      const sample = project({ x: sampleX, y: sampleY, z: cubicPotential(sampleX, sampleY) });
      const origin = project({ x: 0, y: 0, z: 0 });
      context.beginPath();
      context.arc(origin[0], origin[1], 2, 0, Math.PI * 2);
      context.fillStyle = '#6f6777';
      context.fill();
      context.beginPath();
      context.arc(sample[0], sample[1], hero ? 5 : 6, 0, Math.PI * 2);
      context.fillStyle = VIOLET;
      context.fill();
      context.strokeStyle = PAPER;
      context.lineWidth = 3;
      context.stroke();
    }

    context.fillStyle = '#746c7b';
    context.font = 'italic 14px Georgia, serif';
    const axisX = project({ x: 1.17, y: 0, z: 0 });
    const axisY = project({ x: 0, y: 1.17, z: 0 });
    context.fillText('x', axisX[0], axisX[1]);
    context.fillText('y', axisY[0], axisY[1]);
    context.fillStyle = INK;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    size = { width: rect.width, height: rect.height };
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    render();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    setEnergy(next) {
      state.energy = next;
      render();
    },
    setProgress(next) {
      state.progress = next;
      render();
    },
    setFrame(nextProgress, nextEnergy) {
      state.progress = nextProgress;
      state.energy = nextEnergy;
      render();
    },
    setOrbit(points) {
      orbit = Array.isArray(points) ? points : null;
      render();
    },
    clearOrbit() {
      orbit = null;
      render();
    },
    // Screen (CSS px inside the canvas) to a configuration point on the plane
    // z = planeZ, using the projection the last frame drew with.
    screenToConfig(clientX, clientY, planeZ = state.energy) {
      if (!view) return null;
      const { angle, scale, centerX, centerY, tilt, zScale } = view;
      const u = (clientX - centerX) / scale;
      const v = ((centerY - clientY) / scale - planeZ * zScale) / tilt;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      return { x: u * cos + v * sin, y: -u * sin + v * cos };
    },
    render,
    destroy() {
      observer.disconnect();
    },
    get energy() {
      return state.energy;
    },
  };
}
