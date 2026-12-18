# ProofPath AI — Hackathon Submission Brief

## Product summary

ProofPath AI is an international student platform under development. It brings private study planning, personal opportunities, applications, documents and follow-up tasks into one account-scoped workspace. Its AI Copilot is designed to organize planning around available published evidence and to abstain when that evidence is missing. It does not make admissions, funding or visa decisions.

## Problem and audience

Students often coordinate study options, university requirements, funding leads, documents and application milestones across separate websites and spreadsheets. ProofPath is designed for students who need a structured journey, with collaboration foundations for agency counsellors and institution teams.

## Product journey

Registration → student profile → personal or published opportunities → pathway and comparison → applications → documents and tasks → progress and follow-up.

Personal entries are private and labelled student-provided/unverified. Public catalogue entries are subject to source evidence, human review and publication controls.

## Implemented in source

- Student profile and Command Center foundations.
- Personal opportunity library and saved comparisons.
- Study pathways, milestones, applications, tasks and deadline tracking.
- Private document workflows and review-oriented extraction foundations.
- Agency CRM/workspace and institution workspace foundations.
- Administrator account lifecycle, audit and catalogue review controls.
- Server-side Copilot provider adapters, PostgreSQL lexical retrieval and five read-only MCP catalogue tools.
- Responsive React/TypeScript client and Express/PostgreSQL API.
- A separate, owner-approved Source-Listed Discovery release with 68 university, 157 programme and 48 scholarship/award identities (273 total). Records are labelled source-listed and not independently verified; they are excluded from verified eligibility evidence and the Verified Catalogue publication lifecycle.

## Verification categories

- **Locally tested:** production build, TypeScript, migration rehearsal, server tests and local Ollama integration are run as part of the final release checks. Exact counts are reported in `FINAL_RELEASE_REPORT.md` after those checks complete.
- **Staging verified before this release:** Render service health and readiness returned HTTP 200 at the pre-release integration commit. Public catalogue totals were zero; readiness reported AI unconfigured.
- **Source-listed discovery:** The approved sanitized package has 273 records (68 universities, 157 programmes, 48 scholarships/awards). These are identity/source listings only, not independent verification. The live `/docs` page reads the public API and distinguishes a published staging release from a package that is still private/prepared.
- **Requires configuration:** hosted AI, email delivery verification, payment provider and approved commercial terms.
- **Planned/limited:** populated public catalogues, broad AI quality validation and third-party production storage/malware scanning.

## Architecture and responsible AI

The browser uses React 19, TypeScript, React Router and Vite. Express 5 provides authenticated APIs; PostgreSQL 17 persists product data. Local Ollama is bound to loopback and is not available to Render. Optional hosted adapters require owner-managed server-side secrets. Retrieval is lexical/full-text over eligible published records; no vector store is claimed. Candidate research and reviewer notes are excluded from student APIs and Copilot retrieval.

AI responses are subject to bounded requests, authentication, rate limits and response validation. Unsupported facts should be marked unavailable. AI output does not approve catalogue entries or determine student eligibility.

## Commercial model status

The API exposes a Free Student plan and proposed premium student, agency/counsellor and institution foundations. Prices are unset, checkout is disabled and no payment, subscriber, revenue or customer outcomes are claimed.

## Release and live status

Repository: [fahim1252375-maker/proofpath-ai-next-v19](https://github.com/fahim1252375-maker/proofpath-ai-next-v19)

Staging: [proofpath-atlas-staging-onma.onrender.com](https://proofpath-atlas-staging-onma.onrender.com/)

Live readiness: [staging readiness JSON](https://proofpath-atlas-staging-onma.onrender.com/api/health/readiness)

Product/engineering brief: [staging /docs](https://proofpath-atlas-staging-onma.onrender.com/docs)

At the pre-release check, staging was running the integration baseline (commit `6d1a26dc5d5d1927d014de9dd6d1c532a6508f27`); its three Verified Catalogue APIs each had zero published records. The 273-record Source-Listed package is separate and remains unverified; its public staging counts are not claimed until the authenticated Administrator workflow publishes it. The final release merge SHA, Render deployment ID and post-deployment results are reported only after the release has actually merged and deployed. See the release report for the exact local check results and current deployment status.
