// The 3D world: the Hénon–Heiles potential surface, the bounded well at the
// current energy, the three saddle rays and the two threshold level curves,
// drawn with Three.js. Scroll moves the camera and raises the energy; every
// curve is computed from src/geometry.js. The orbits stay in the 2D lab.

import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import {
  AmbientLight,
  BufferGeometry,
  DirectionalLight,
  FrontSide,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import {
  ESCAPE_ENERGY,
  boundaryPoints,
  boundaryRadius,
  clamp,
  geometricValues,
  potential,
  smoothstep,
} from '../geometry.js';

const PAPER = 0xf7f6f2;
const VIOLET = 0x7954c5;
const CLAY = 0xa76f4d;
const TEAL = 0x2f7d72;
const INK = 0x262329;

const RADIUS = 1.02;
const HEIGHT_CLIP = 0.95;
const RINGS = 96;
const SECTORS = 168;
const BETA = 0.5;

function buildSurface() {
  const positions = [];
  const indices = [];
  for (let i = 0; i <= RINGS; i++) {
    const radius = (i / RINGS) * RADIUS;
    for (let j = 0; j < SECTORS; j++) {
      const phi = (j / SECTORS) * Math.PI * 2;
      const x = radius * Math.cos(phi);
      const y = radius * Math.sin(phi);
      const height = Math.min(potential(x, y), HEIGHT_CLIP);
      positions.push(x, height, y);
    }
  }
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < SECTORS; j++) {
      const a = i * SECTORS + j;
      const b = i * SECTORS + ((j + 1) % SECTORS);
      const c = (i + 1) * SECTORS + j;
      const d = (i + 1) * SECTORS + ((j + 1) % SECTORS);
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function buildWireframe() {
  const positions = [];
  const push = (a, b) => positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  for (let i = 3; i <= RINGS; i += 4) {
    const radius = (i / RINGS) * RADIUS;
    let previous = null;
    for (let j = 0; j <= SECTORS; j++) {
      const phi = (j / SECTORS) * Math.PI * 2;
      const x = radius * Math.cos(phi);
      const y = radius * Math.sin(phi);
      const point = new Vector3(x, Math.min(potential(x, y), HEIGHT_CLIP) + 0.001, y);
      if (previous) push(previous, point);
      previous = point;
    }
  }
  for (let j = 0; j < SECTORS; j += 6) {
    const phi = (j / SECTORS) * Math.PI * 2;
    let previous = null;
    for (let i = 0; i <= RINGS; i += 2) {
      const radius = (i / RINGS) * RADIUS;
      const x = radius * Math.cos(phi);
      const y = radius * Math.sin(phi);
      const point = new Vector3(x, Math.min(potential(x, y), HEIGHT_CLIP) + 0.001, y);
      if (previous) push(previous, point);
      previous = point;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return geometry;
}

function lineFromPoints(points, material) {
  const geometry = new BufferGeometry().setFromPoints(points);
  return new Line(geometry, material);
}

// The level set |V3| = c inside the well, drawn on the surface. It exists only
// where the radius (3c/|sin3φ|)^(1/3) stays inside the boundary radius; the
// arcs are split wherever that fails, so a threshold that is unreachable at
// this energy simply does not appear.
function levelSets(energy, c) {
  const runs = [];
  let run = [];
  const steps = 720;
  for (let i = 0; i <= steps; i++) {
    const phi = (i / steps) * Math.PI * 2;
    const s = Math.abs(Math.sin(3 * phi));
    const boundary = boundaryRadius(energy, phi);
    const radius = s > 1e-6 ? Math.cbrt((3 * c) / s) : Number.POSITIVE_INFINITY;
    if (Number.isFinite(radius) && radius < boundary * 0.998) {
      const x = radius * Math.cos(phi);
      const y = radius * Math.sin(phi);
      run.push(new Vector3(x, potential(x, y) + 0.004, y));
    } else if (run.length) {
      if (run.length > 1) runs.push(run);
      run = [];
    }
  }
  if (run.length > 1) runs.push(run);
  return runs;
}

function wellCurve(energy) {
  const points = boundaryPoints(energy, 260).map(({ x, y }) => new Vector3(x, energy + 0.004, y));
  points.push(points[0].clone());
  return points;
}

export function initWorld({ section, canvas, fallback, readouts, reduceMotion }) {
  let narrow = false;
  const stage = {
    supported: false,
    fallbackShown: false,
    energy: 0.125,
    progress: 0,
  };

  const showFallback = () => {
    stage.fallbackShown = true;
    if (canvas) canvas.hidden = true;
    if (fallback) {
      fallback.hidden = false;
      renderFallbackFigure(fallback, stage.energy);
    }
    if (readouts) {
      const values = geometricValues(stage.energy);
      readouts.energy.textContent = stage.energy.toFixed(4);
      readouts.d.textContent = values.D.toFixed(4);
      readouts.fixed.textContent = 'not reachable below 9/64';
      readouts.adaptive.textContent = `reachable · ${(BETA * 100).toFixed(0)}% of the range`;
    }
  };

  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (error) {
    showFallback();
    return stage;
  }
  if (!renderer || !renderer.getContext()) {
    showFallback();
    return stage;
  }
  stage.supported = true;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(PAPER, 1);

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 100);
  const world = new Group();
  scene.add(world);

  const surface = new Mesh(
    buildSurface(),
    new MeshStandardMaterial({
      color: 0xe6dff1,
      roughness: 0.92,
      metalness: 0,
      side: FrontSide,
      transparent: true,
      opacity: 0.92,
    }),
  );
  world.add(surface);
  world.add(new Line(buildWireframe(), new LineBasicMaterial({ color: 0x8f8799, transparent: true, opacity: 0.34 })));

  const wellMaterial = new LineMaterial({ color: VIOLET, linewidth: 2.6 });
  const adaptiveMaterial = new LineBasicMaterial({ color: TEAL, transparent: true, opacity: 0.95 });
  const fixedMaterial = new LineBasicMaterial({ color: CLAY, transparent: true, opacity: 0.95 });

  const wellGroup = new Group();
  const adaptiveGroup = new Group();
  const fixedGroup = new Group();
  world.add(wellGroup, adaptiveGroup, fixedGroup);

  const rayMaterial = new LineDashedMaterial({ color: 0x6f6777, dashSize: 0.03, gapSize: 0.045 });
  const saddleGroup = new Group();
  const saddleMaterial = new MeshBasicMaterial({ color: VIOLET });
  const saddleGeometry = new SphereGeometry(0.018, 14, 14);
  const saddleAngles = [Math.PI / 2, (7 * Math.PI) / 6, (11 * Math.PI) / 6];
  for (const phi of saddleAngles) {
    // The ray follows the surface from the origin to the saddle at r = 1.
    const points = [];
    for (let i = 0; i <= 60; i++) {
      const radius = i / 60;
      const x = radius * Math.cos(phi);
      const y = radius * Math.sin(phi);
      points.push(new Vector3(x, Math.min(potential(x, y), HEIGHT_CLIP) + 0.003, y));
    }
    const ray = lineFromPoints(points, rayMaterial);
    ray.computeLineDistances();
    saddleGroup.add(ray);
    const marker = new Mesh(saddleGeometry, saddleMaterial);
    marker.position.copy(points[points.length - 1]);
    saddleGroup.add(marker);
  }
  world.add(saddleGroup);

  scene.add(new AmbientLight(0xffffff, 1.5));
  const key = new DirectionalLight(0xffffff, 2.1);
  key.position.set(2.4, 4.2, 2.8);
  scene.add(key);
  const rim = new DirectionalLight(0x9d8fc0, 0.9);
  rim.position.set(-3, 1.6, -2.4);
  scene.add(rim);

  const clearGroup = (group) => {
    for (const child of [...group.children]) {
      group.remove(child);
      child.geometry?.dispose?.();
    }
  };

  function setEnergy(energy, { rebuild = true } = {}) {
    stage.energy = energy;
    if (!rebuild) return;
    const values = geometricValues(energy);

    clearGroup(wellGroup);
    clearGroup(adaptiveGroup);
    clearGroup(fixedGroup);

    const curve = wellCurve(energy);
    const geometry = new LineGeometry();
    geometry.setPositions(curve.flatMap(({ x, y, z }) => [x, y, z]));
    wellGroup.add(new Line2(geometry, wellMaterial));
    for (const run of levelSets(energy, BETA * values.maxAbs)) {
      adaptiveGroup.add(lineFromPoints(run, adaptiveMaterial));
    }
    for (const run of levelSets(energy, 1 * energy)) {
      fixedGroup.add(lineFromPoints(run, fixedMaterial));
    }

    if (readouts) {
      readouts.energy.textContent = energy.toFixed(4);
      readouts.d.textContent = values.D.toFixed(4);
      readouts.fixed.textContent =
        values.D >= 1 ? `reachable · ${(100 / values.D).toFixed(0)}% of the range` : 'not reachable below 9/64';
      readouts.adaptive.textContent = `reachable · ${(BETA * 100).toFixed(0)}% of the range`;
    }
    render();
  }

  function setProgress(progress) {
    stage.progress = progress;
    const eased = smoothstep(0.04, 0.96, progress);
    const energy = clamp(0.06 + (0.165 - 0.06) * eased, 0.06, 0.165);
    setEnergy(energy);
    const angle = -0.5 + progress * 0.95;
    const fit = narrow ? 1.42 : 1;
    const radius = (2.7 + progress * 0.35) * fit;
    const height = (3.85 - progress * 1.05) * fit;
    camera.position.set(radius * Math.sin(angle), height, radius * Math.cos(angle));
    camera.lookAt(-0.22 * (narrow ? 0.2 : 1), 0.06, 0);
    render();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    narrow = camera.aspect < 1;
    camera.fov = narrow ? 54 : 40;
    camera.updateProjectionMatrix();
    wellMaterial.resolution.set(rect.width, rect.height);
    render();
  }

  let scheduled = false;
  function render() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      renderer.render(scene, camera);
    });
  }

  const observer = new ResizeObserver(() => {
    resize();
    if (!reduceMotion) setProgress(stage.progress);
  });
  observer.observe(canvas);
  resize();

  const progressOf = () => {
    const rect = section.getBoundingClientRect();
    const distance = Math.max(rect.height - window.innerHeight, 1);
    return clamp(-rect.top / distance, 0, 1);
  };

  if (reduceMotion) {
    setProgress(0.55);
  } else {
    // Cheap pruning only: the section is skipped while it is far off screen,
    // and updated on any scroll that reaches it.
    const onScroll = () => {
      const rect = section.getBoundingClientRect();
      if (rect.bottom < -240 || rect.top > window.innerHeight + 240) return;
      setProgress(progressOf());
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
  }

  stage.dispose = () => {
    observer.disconnect();
    renderer.dispose();
  };

  return stage;
}

// A static figure for browsers without WebGL: the same curves, projected from
// above, from the same geometry module.
export function renderFallbackFigure(svg, energy = 0.125) {
  const size = 480;
  const scale = size / 2.6;
  const project = (x, y) => [size / 2 + x * scale, size / 2 - y * scale];
  const path = (points, close = true) =>
    points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point[0].toFixed(1)},${point[1].toFixed(1)}`).join(' ') +
    (close ? ' Z' : '');

  const boundary = boundaryPoints(energy, 220).map(({ x, y }) => project(x, y));
  const values = geometricValues(energy);
  const adaptive = levelSets(energy, BETA * values.maxAbs).map((run) => run.map(({ x, z }) => project(x, z)));
  const fixed = levelSets(energy, energy).map((run) => run.map(({ x, z }) => project(x, z)));

  const rays = [Math.PI / 2, (7 * Math.PI) / 6, (11 * Math.PI) / 6]
    .map((phi) => {
      const [x, y] = project(Math.cos(phi), Math.sin(phi));
      return `<line x1="${size / 2}" y1="${size / 2}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#6f6777" stroke-width="1" stroke-dasharray="3 5" />`;
    })
    .join('');

  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.innerHTML = `
    <rect width="${size}" height="${size}" fill="#f7f6f2" />
    <path d="${path(boundary)}" fill="rgba(119,83,196,0.08)" stroke="#7954c5" stroke-width="2" />
    ${rays}
    ${adaptive
      .map((run) => `<path d="${path(run, false)}" fill="none" stroke="#2f7d72" stroke-width="1.6" />`)
      .join('')}
    ${fixed.map((run) => `<path d="${path(run, false)}" fill="none" stroke="#a76f4d" stroke-width="1.4" />`).join('')}
    <circle cx="${size / 2}" cy="${size / 2}" r="2.5" fill="#262329" />
    <text x="18" y="${size - 16}" font-family="IBM Plex Mono, monospace" font-size="10" fill="#726b76">STATIC FIGURE · E = ${energy.toFixed(3)} · WEBGL UNAVAILABLE</text>
  `;
}
