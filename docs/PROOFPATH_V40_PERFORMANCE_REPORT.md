# ProofPath V40 Performance Report

- Production Vite build passed.
- The 3D globe scene is deferred through dynamic import and IntersectionObserver; the 2D/fallback path remains available.
- Browser smoke recorded zero animation frames while the scene was off-screen, one frame under reduced motion, and normal animation while visible.
- The lazy `OrbitalAtlasScene` chunk is 543.62 kB minified and 134.75 kB gzip. It exceeds Vite's 500 kB minified warning threshold, so desktop/mobile delivery can be improved by splitting Three.js helpers and reducing scene payload.
- Pathfinder, Agency, Institution, Visa/Pre-departure, Document Intelligence, and catalogue workflows reported no horizontal overflow at tested widths 360, 390, 768, 1024, 1280, and 1440px. A 1920px sweep remains unverified.
- No load test or production database query benchmark was run. Do not treat browser checks as capacity evidence.
