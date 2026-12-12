# ProofPath AI — Ultimate design system status

## Existing foundation

The client uses shared semantic tokens and CSS in `src/styles/atlas-tokens.css`, `src/styles/midnight-atlas.css`, `src/index.css` and component-level styles. Existing public Atlas, student workspace, directory, admin and Pathfinder components use Cobalt/Jade/Porcelain-oriented values, cards, responsive grids, reduced-motion rules and focus treatments. React is the product source; there is no connected ProofPath Framer project to replace or mirror.

Three.js globe/orbital modules are already emitted as a separate chunk. Production output measured the entry JavaScript at 300.79 kB (93.95 kB gzip) and `three.module` at 742.28 kB minified (187.43 kB gzip). The build warns above 500 kB. The heavy module is separately emitted, but mobile rendering and actual network performance have not been measured on a device lab.

## Verified design changes in this pass

The Admin Analytics integration-readiness area now includes a responsive AI usage card with request/error, token and neuron totals plus an explicitly estimated OpenAI cost. It presents provider/model/status breakdowns without user identity, with an empty state and an unavailable state. The panel labels provider readiness as configuration-only and does not imply an external service is live.

## Remaining design work

- No complete visual review or design-token contrast audit of every route was performed.
- No full high-fidelity design system or public/students/admin redesign has been delivered in this pass; existing V27/V28 pages were retained.
- The 3D Atlas needs device-level performance profiling, reduced-motion confirmation across all animations and marker validation against populated published data.
- Catalogue cards cannot demonstrate real imagery, programmes or scholarships because the live public catalogue is empty.
- Framer inspiration project was not found; no project was invented or edited.

The current screenshots and route results are in the release package's browser evidence folder and `docs/evidence/` where previously tracked. Automated responsive checks are not a substitute for visual owner review.
