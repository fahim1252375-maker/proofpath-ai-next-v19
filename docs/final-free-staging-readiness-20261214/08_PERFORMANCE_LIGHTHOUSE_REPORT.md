# Performance and Lighthouse Report

Lighthouse 13.8.0 ran against the local production build on loopback, with no field data.

| Profile | Performance | Accessibility | Best practices | FCP | LCP | TBT | CLS |
|---|---:|---:|---:|---:|---:|---:|---:|
| Mobile, after font preload | 98 | 100 | 100 | 1.2 s | 1.2 s | 170 ms | 0 |
| Desktop, after font preload | 100 | 100 | 100 | 0.4 s | 0.4 s | 0 ms | 0 |

The original desktop audit found CLS 0.139 caused by Sora and Instrument Serif loading after the hero had been laid out. Preloading the existing same-origin font files changed CLS to 0 on the desktop and mobile retests. The earlier mobile audit scored 70/TBT 2,610 ms, with a single 3,049 ms `Unattributable` long task; that result did not reproduce after the preload (post-change TBT 170 ms). Treat the first result as noisy lab evidence, not a proven application regression.

The browser still transfers a roughly 304 kB main JS resource and 218 kB main CSS resource before compression; Lighthouse estimated around 41 KiB unused JS and 38 KiB unused CSS in the audited route. Three.js remains a deferred 543.62 kB minified / 134.75 kB gzip chunk. The focused Atlas smoke verified deferral and reduced-motion/offscreen frame behavior. Lighthouse is a local lab run; INP field data and real-user Core Web Vitals are unavailable.

Raw local Lighthouse JSON/HTML are under `artifacts/final-free-readiness-20261214/performance/`; they are not committed.
