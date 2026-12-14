# Performance Report

Date: 2026-12-14 (Asia/Dhaka)

Production Vite build passes. The existing `OrbitalAtlasScene` remains lazy-loaded at 543.62 kB minified / 134.75 kB gzip, and Vite emits its standard warning for chunks over 500 kB. The calendar panel and its styles are in the existing workspace route chunk; no 3D dependency was added.

The local Atlas browser test verified that the scene chunk is not requested before opening the atlas route, reduced-motion schedules one initial frame, visible normal motion renders, and offscreen frames suspend (0 offscreen frames). Axe reported zero violations and six widths (360–1440px) had no horizontal overflow. Evidence: `artifacts/v41-v45/browser-rerun/atlas-performance-final2/`.

No Lighthouse/Core Web Vitals measurement was run. The OCR utilities add runtime image packages; full container image-size and startup-time benchmarking remains a follow-up. The oversized lazy 3D chunk is measured and disclosed, not claimed optimized.


## Verification status

- **Implemented:** Deferred Atlas scene and reduced-motion/offscreen behavior are implemented.
- **Locally tested:** Vite production build PASS; chunk-size warning is retained in report.
- **Authenticated browser tested:** Browser performance smoke PASS: lazy load, one reduced-motion frame, zero offscreen frames, six widths.
- **Provider sandbox tested:** Not applicable.
- **Staging verified:** Not verified.
- **Production verified:** Not performed.
- **Blocked:** No Lighthouse/CWV run; 543.62 kB minified lazy chunk remains a follow-up.
