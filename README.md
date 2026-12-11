# Geometric Thresholds in the Hénon–Heiles System

A responsive, framework-free visual companion to the complete paper in `research-paper.md`. The main site is plain semantic HTML, CSS, and JavaScript ES modules. Its formula-derived diagrams use SVG; the separate orbit explorer integrates real trajectories with the Yoshida method.

## Run

1. `npm install`
2. `npm run dev`
3. `npm run build` creates `dist/`, including `/orbit-lab.html` and its local geometry/physics modules.
4. `npm run preview` serves the production build.
5. `npm test` runs the dependency-free geometry and Hamiltonian integration checks.
6. `npx playwright test` runs browser, responsive, accessibility, and interaction checks. Install Chromium with `npx playwright install chromium` if needed.

No API keys, external services, or remote font requests are required. The editorial fonts are OFL-licensed and embedded in `src/fonts.css`; their license texts are in `public/fonts/`.

## Main-site experience

- A semantic paper introduction, exact bounded-well geometry, computed-value table, live calibration lab, context, references, and closing note.
- SVG contours and analytic charts are generated from the same turning-radius and boundary functions used by the geometry checks. Energy changes update the contour, numerical results, and chart cursor; they never fabricate or imply an orbit.
- Scroll-linked scenes restore the original paper's visual argument in plain JavaScript: the opening well contour draws and expands, a sticky four-beat stage scrubs the exact boundary and fixed/adaptive scale, the geometric-bound curve draws with a moving energy cursor, and the closing construction rotates into place. These are level sets and algebraic samples, never simulated orbits.
- The lab exposes keyboard-operable energy, fixed-threshold, and normalized-fraction controls, numeric entry, exact energy presets, attainability status, and a reset action. Its energy domain is `0 < E < 1/6`, capped in the UI at `0.1665`. The one-sided graph endpoint is not treated as a theorem value.
- Fixed and adaptive criteria are compared against the maximum absolute cubic excursion. Equality at the global maximum is identified as three points, not a shaded area. The positive steep-ray value and peak-to-peak range remain distinct.
- The complete Markdown paper opens in a native dialog with a generated contents list, GFM tables, accessible KaTeX equations, code, references, and Appendix A's logged output. Markdown parsing, KaTeX code, and its stylesheet load only when the reader opens. The source document is unchanged; the reader normalizes single-line display-math delimiters for block rendering.
- The motion toggle enables or pauses the optional scroll choreography. Reduced motion disables it and shows a static-reading status; every story beat remains readable in normal document flow, and the diagrams retain useful static states. Text selection, copy, context menus, and browser shortcuts are not blocked.
- With JavaScript disabled, the page retains its stylesheet and readable paper content, controls remain safely disabled, and direct links to the complete source paper are available.

## Orbit explorer

`/orbit-lab.html` is a separate framework-free page that launches actual initial conditions, steps the Yoshida integrator, draws the trace and bounded contour in SVG, reports Hamiltonian drift, and supports static traces when reduced motion is requested. It is a numerical explorer, not a transport claim.

## Mathematical scope and source integrity

The bounded-well theorem and main-site controls are restricted to `0 < E < 1/6`; the slider stops at `0.1665`. No claim is made that all trajectories escape or disintegrate at or above `1/6`. The paper distinguishes the global maximum absolute excursion, the positive steep-ray excursion, and the peak-to-peak range.

The source paper is preserved in both `research-paper.md` and `public/research-paper.md`. Appendix A's corrected onset energies are `0.002430` for `α = 0.05` and `0.008452` for `α = 0.10`; the downloadable script and output transcript are in `public/downloads/`. The illustrative passage protocol in the paper is not executed by the site.

The Appendix A transcript is captured stdout from `python public/downloads/appendix_a.py` using Python 3.12.3, SymPy 1.14.0, NumPy 2.5.5, SciPy 1.18.1, and Matplotlib 3.11.2; the paper quotes the same output. Its onset energies match Eq. (7a); values printed by an earlier script version were stale and have been replaced.

## Project map

- `index.html`: semantic main paper page, SVG figures, calibration controls, full-paper dialog, and no-JavaScript fallback.
- `src/main.js`: lightweight interactions, geometry rendering, controls, accessible navigation, reduced-motion behavior, and lazy full-paper reader.
- `src/index.css`, `src/fonts.css`: visual system, responsive layouts, focus states, reduced-motion rules, print styles, and embedded fonts.
- `src/geometry.js`: bounded-well equations and analytic values; `src/physics.js`: Hamiltonian, launch constraints, and Yoshida integration.
- `public/orbit-lab.html`, `public/orbit-lab.css`, `src/orbit-lab.js`: standalone real-orbit explorer. `scripts/copy-orbit-modules.mjs` packages its local ES modules for production.
- `research-paper.md`, `public/research-paper.md`: complete paper source.
- `public/downloads/`: Appendix A, its output transcript, and the recomputed vector figure.
- `test/geometry.test.js`: Node checks for geometry, thresholds, launch validity, and long-run energy drift.
- `tests/*.spec.js`: browser checks for the plain-JS UI, accessible full paper, responsive layouts, reduced motion, and orbit explorer.

The application contains no React, JSX, Tailwind, TypeScript, canvas renderer, or WebGL requirement. Vite is used only for local development and production asset packaging.
