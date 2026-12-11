# Geometric Thresholds in the Hénon–Heiles System

An interactive companion to the note **Geometric Thresholds in the Hénon–Heiles System**. The
complete paper, including its appendix and the original logged output, ships in
`research-paper.md` and is readable in the site.

The stack is plain JavaScript (ES modules), HTML and CSS, built by Vite, with Three.js for the
three-dimensional section and KaTeX for the paper's mathematics. There is no React, no TypeScript,
no Tailwind and no browser-test framework.

## Run

```bash
npm install
npm run dev      # local dev server
npm run build    # production build into dist/
npm run preview  # serve the production build
npm test         # node --test geometry suite
```

No API keys or external services are required, and the page makes no third-party requests at
runtime.

## What the site does

- The hero and the research lab draw the exact bounded well and the potential surface from the
  geometry module: the boundary radius is solved per ray, and the well is drawn at the selected
  energy.
- A three-dimensional section draws the potential surface with Three.js: the bounded well at the
  current energy, the three saddle rays, and the fixed (`α = 1`) and adaptive (`β = 0.5`) threshold
  level curves. Scroll raises the energy and moves the camera, and the last fifth of the section is
  a fly-through that drops toward the well. The fixed curve simply does not appear below
  `E = 9/64`, where no state can reach it. Without WebGL the same curves are shown as a static
  top-view SVG, and reduced motion gets one fixed view.
- Clicking the surface, or the "Launch a sample bundle" button, integrates a bundle of nearby
  initial conditions at the current energy and reveals their paths in 3D: a violet central orbit
  and a teal bundle of 48 members from the same fourth-order integrator. The bundle stays inside
  the well; its fade at the end of the section is a display effect, not dynamics.
- Table 1 also appears as a slowly turning wheel whose six faces carry the energy, `D(E)` and the
  turning radii. It is decorative (`aria-hidden`); the readable table stays next to it.
- The lab has an energy control (capped at 0.1665, below the escape energy 1/6) and a fixed
  threshold alpha, and reports `r−`, `r+`, `D(E)`, `β_eff`, the onset energy `E_α` and the
  maximum absolute excursion. Every value is a closed-form evaluation of equations (3), (4) and
  (7a).
- Launching an orbit — the button, or a click inside the drawn well — integrates a trajectory at
  the selected energy with Yoshida's fourth-order symplectic step in a Web Worker and reports the
  exact energy drift. Nothing about the orbit is scripted.
- Figure 1a plots `D(E)` from the geometry module, with the fixed `α = 1` line and the crossing at
  `E = 9/64`. Figure 1b compares the fixed threshold with the adaptive `α(E) = 0.5 D(E)`.
- Table 1 is generated from the same module at build/run time.
- The header's **Full paper** button opens `research-paper.md` in a native dialog: KaTeX typesets
  every expression, the contents list jumps to each section, Escape closes it, and focus returns
  to the button that opened it.
- Text is selectable and copyable everywhere. No selection, copy, context-menu or drag handler is
  installed.
- `src/worker.js` samples the `D(E)` curve in a module worker; if the worker is unavailable the
  main thread draws the same curve, so nothing breaks.
- Without JavaScript, the page keeps its title, description and a link to the complete paper.

Nothing on the page claims anything about transport: the note is a geometric calibration, and the
site says so.

## Numerical model

`src/geometry.js` is the single source of truth and a line-by-line port of the original
`src/lib/geometry.ts`: same formulas, same branch choices, same bisection. It provides

- `geometricValues(E)`: `r_−`, `r_+`, `|V₃|max`, `max V₃`, `D(E)`, and the two ratio diagnostics,
  only for `0 < E < 1/6` (it throws otherwise);
- `thresholdValues(E, α, β)`: `β_eff`, `r_α`, `E_α` from equation (7a), and the attainability flag;
- `boundaryRadius(E, φ)` / `boundaryPoints(E)`: the unique inner root of `V = E` along a ray;
- `TABLE_ROWS` for Table 1.

`src/physics.js` holds the Hamiltonian, the harmonic/cubic split, Hamilton's vector field and the
Yoshida fourth-order integrator (`S4(h) = S2(w1 h) ∘ S2(w0 h) ∘ S2(w1 h)` over velocity Verlet).
A launch point `(x, y)` needs `V(x, y) < E`; the momentum is tangential with `|p|²/2 = E − V`, so
the state starts exactly on `H = E`. The site integrates 8 000 steps at `dt = 0.005` for the
drawing and reports the largest `|ΔH|` seen; the test suite runs 100 000 steps at `dt = 0.005` and
at `dt = 0.01` for `E = 0.05, 0.1, 0.15` and requires the drift to stay below `1e-9`.

The node suites (`tests/geometry.test.js`, `tests/physics.test.js`) pin the paper's checks and the
integrator's behaviour:

- `r_− = 1/2` and `D = 1/2` at `E = 1/12`;
- `D = 1` at `E = 9/64`;
- `D → 2` as `E → 1/6⁻`;
- `D` strictly increasing over the domain;
- `E_α = 0.002430, 0.008452, 0.036, 1/12, 0.118076, 9/64` for `α = 0.05, 0.10, 0.25, 0.5, 0.75, 1`.

For the physics:

- the step is fourth order (the drift ratio between `dt` and `dt/2` is near 16, not 4);
- `max |ΔH| < 1e-9` over 100 000 steps at `E = 0.05, 0.1, 0.15`, at both `dt = 0.005` and `dt = 0.01`;
- a launch point outside the well is rejected, and the orbit stays inside it.

## Project map

- `index.html`: the whole page, including the dialog shell and the noscript fallback.
- `src/main.js`: page entry — typesets math, fills Table 1, wires the lab, the figures, the hero
  scene and the paper reader.
- `src/geometry.js`: the numerical model (above).
- `src/physics.js`: Hamiltonian, vector field, Yoshida fourth-order integrator, launch states.
- `src/worker.js`: `D(E)` curve sampling and orbit integration off the main thread.
- `src/markdown.js`: markdown plus KaTeX, with math extracted before markdown runs.
- `src/reader.js`: the paper dialog — rendering, contents, focus and Escape handling.
- `src/scenes/well.js`: the potential-surface and bounded-well canvas.
- `src/scenes/chart.js`: the two SVG figures.
- `src/scenes/world.js`: the Three.js world, loaded as its own chunk; also the no-WebGL static
  figure.
- `src/styles.css`, `src/fonts.css`: the design, and self-hosted woff2 faces.
- `public/fonts/`: Instrument Serif, DM Sans and IBM Plex Mono woff2 files with their OFL texts.
- `public/downloads/`: Appendix A script, original log and the recomputed Figure 1.
- `research-paper.md` and `public/research-paper.md`: the paper source, identical copies — one
  for the repository, one served by the site.

## Source integrity

The appendix is a real run: `public/downloads/original-output.txt` is the captured stdout of
`python public/downloads/appendix_a.py` (Python 3.12.3, SymPy 1.14.0, NumPy 2.5.5, SciPy 1.18.1,
Matplotlib 3.11.2), and the logged output quoted in the paper is the same text. That run prints
onset energies 0.002430 and 0.008452 for alpha = 0.05 and 0.10, matching Eq. (7a). An earlier log
in this repository printed 0.006024 and 0.010300, stale values from an older script version; it
has been replaced with the real output.

The bounded-well theorem is implemented only for `0 < E < 1/6`. The lab stops at 0.1665 and graph
endpoints at 1/6 are one-sided limits. The positive steep-ray excursion is kept separate from the
maximum absolute excursion and the peak-to-peak range. Shading is a level-set inequality, not an
area normalization or a probability.

## Performance, fallbacks and shipping

- First paint does not wait for Three.js: the 3D module is a separate chunk, fetched when the reader
  approaches that section (or immediately on a deep link). The hero mesh redraws only when the
  scroll position has moved by more than a thousandth of its range, and the world rebuilds its level
  curves only when the energy moves by more than `8e-4`.
- A scroll through the whole page produced no main-thread long task (over 50 ms) in a
  software-rendered Chrome; the only long task on load was the first KaTeX typeset (~120 ms). Real
  frame rates still need a check on a machine with a GPU — this sandbox's Chrome runs `--disable-gpu`.
- Reduced motion: the world holds one fixed view, the wheel is static, the hero does not follow
  scroll, and the motion control still reports its state.
- No WebGL: a static top-view SVG of the same curves, the launch button hidden, and the rest of the
  page unchanged. No JavaScript: a banner above the article links to the complete paper, and the
  prose stays readable.
- Mobile: the navigation collapses into a scrollable row under the header, the 3D camera widens its
  framing, and the lab controls stack. Checked at 390 × 844 with no horizontal overflow.

## Deployment

`.github/workflows/deploy.yml` builds with `npm ci && npm run build` and publishes `dist/` to
GitHub Pages; `CNAME` (root and `public/`) points the site at henonheiles.com. The build writes
absolute `/assets/...` paths, which is correct for an apex domain.
