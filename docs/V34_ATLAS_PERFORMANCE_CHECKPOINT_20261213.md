# Orbital Atlas Performance Checkpoint — 2026-12-13

The existing atlas already lazy-loaded Three.js only when the canvas approached the viewport, exposed an accessible image label, respected reduced-motion preferences, and paused offscreen. The animation scheduler now draws on demand for reduced-motion users and during static/drag states, and resumes its continuous loop only when a visible, normal-motion scene needs it.

`npm run test:browser:atlas-performance` passed in `artifacts/v34/browser-atlas-performance-20261213-c/`: Three.js was absent before the atlas entered view, reduced motion scheduled no recurring frames after the initial draw, normal mode rendered while visible and stopped offscreen, tagged Axe reported zero violations, all six responsive widths had no horizontal overflow, no browser errors occurred, and the synthetic session cleaned up.

The production build still reports the existing 742.28 kB `three.module` chunk advisory. Lazy loading keeps this chunk off the initial route bundle. Route-wide performance, asset-size work, and broader accessibility review remain open.
