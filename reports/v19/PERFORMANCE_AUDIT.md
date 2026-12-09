# V19 Performance Audit

## Current evidence

The latest fresh local V16 Lighthouse matrix remains the authoritative measurement because V19 source changes are deployment/build-path only. Desktop medians were 1.00 with CLS 0. Performance-profile medians were home 0.68 (LCP 5.15s), login 0.80 (4.52s), and docs 0.81 (3.65s).

## Open issues

- Mobile/performance-profile targets of 90+ and LCP ≤2.5s are not met.
- The Vite output still reports an uncompressed 511.56 kB entry chunk and 552.45 kB `OrbitalAtlas` chunk.
- Field Core Web Vitals and physical low-power device testing are not available here.

## PASS

- Brotli/gzip middleware and immutable hashed-asset caching remain active.
- The production build completes successfully and emits the new server runtime separately from the client bundle.
