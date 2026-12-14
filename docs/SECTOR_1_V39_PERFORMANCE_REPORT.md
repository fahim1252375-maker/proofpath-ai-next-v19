# V39 Performance Report

Date: 2026-12-14.

## Build evidence for current checkout

`npm run build` passed. Vite reports the Three.js module at 742.28 KB minified / 187.43 KB gzip, exceeding its 500 KB advisory threshold. There is no verified V39 browser measurement from this checkout.

The separate Sector 2 V38 report measured a lazy scene at 543.61 KB / 134.74 KB gzip and stated that its browser run verified deferred loading. That implementation/report is in another worktree and is not evidence that this checkout includes the same scene split.

## Remaining checks

- Reconcile and build the Sector 2 branch with the backend branch.
- Measure actual initial route transfer and interaction latency in a production-like local build.
- Run WebGL performance QA on representative low-power devices; no device benchmark is claimed.
- Keep the existing Vite chunk-size warning visible until the scene payload is further reduced or separately justified.
