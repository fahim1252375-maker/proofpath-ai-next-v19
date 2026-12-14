# ProofPath AI Performance Report

Date: 2026-12-14 (Asia/Dhaka)
Branch: `codex/proofpath-final-zero-cost-readiness`
Base SHA: `0ddf314c7517405bee430b55fd8f6193c30a7f3c`
Implementation commit: `7e92f2ad3aae084a276f482ad50719ff81b67070`
PR: [#19 draft](https://github.com/fahim1252375-maker/proofpath-ai-next-v19/pull/19)

## Measured

- Production Vite build passes.
- Lazy `OrbitalAtlasScene` chunk: 543.62 kB minified / 134.75 kB gzip. Vite retains its >500 kB warning. This does not meet an assumed “small bundle” objective, so it remains open work rather than being described as optimized.
- Inherited Atlas browser evidence verified deferred chunk loading, reduced-motion behavior, offscreen render pause, six responsive widths, and no serious/critical Axe findings.
- The `/roadmap` browser test reports no horizontal overflow at 360, 390, 768, 1024, 1280 and 1440 px; Axe reported zero violations.

## Not measured

No Lighthouse run, LCP/INP/CLS measurement, real-user Core Web Vitals, startup-time test, or independent mobile/desktop performance lab run was completed. The acceptance targets LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1 therefore remain unverified. Screenshots document layout, not performance metrics.
