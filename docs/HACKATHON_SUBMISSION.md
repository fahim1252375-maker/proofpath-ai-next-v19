# ProofPath AI — Hackathon Submission Brief

## Product summary

ProofPath AI is an international student platform under development. It brings private study planning, personal opportunities, applications, documents and follow-up tasks into one account-scoped workspace. Its AI Copilot is designed to organize planning around available published evidence and to abstain when that evidence is missing. It does not make admissions, funding or visa decisions.

## Problem and audience

Students often coordinate study options, university requirements, funding leads, documents and application milestones across separate websites and spreadsheets. ProofPath is designed for students who need a structured journey, with collaboration foundations for agency counsellors and institution teams.

## Product journey

Registration → student profile → personal or published opportunities → pathway and comparison → applications → documents and tasks → progress and follow-up.

Personal entries are private and labelled student-provided/unverified. Verified Catalogue entries require source evidence, human review and publication controls. The separate Source-Listed Discovery index identifies source-listed records as not independently verified.

## Implemented in source

- Student profile and Command Center foundations.
- Personal opportunity library and saved comparisons.
- Study pathways, milestones, applications, tasks and deadline tracking.
- Private document workflows and review-oriented extraction foundations.
- Agency CRM/workspace and institution workspace foundations.
- Administrator account lifecycle, audit and catalogue review controls.
- Server-side Copilot provider adapters, PostgreSQL lexical retrieval and five read-only MCP catalogue tools.
- Responsive React/TypeScript client and Express/PostgreSQL API.
- A separate, owner-approved Source-Listed Discovery release published on staging with 68 university, 157 programme and 48 scholarship/award identities (273 total). Live APIs label records source-listed and not independently verified; they are excluded from verified eligibility evidence and the Verified Catalogue publication lifecycle.
- University, Academic Programmes, Scholarship and Opportunities pages expose those records in separate source-listed views with category-aware search and filters, detail/source links and a path to save an unverified private copy for planning. This does not add records to the Verified Catalogue.

## Verification categories

- **Locally tested (2026-12-18):** 95 server test files passed and 1 was skipped; 358 tests passed and 2 were skipped. The focused Source-Listed Discovery integration test passed all 3 tests. Client and server TypeScript checks, production build and Gitleaks secret scan passed. Server tests used the disposable local PostgreSQL database.
- **Staging verified:** Source-Listed Discovery APIs return 68 universities, 157 programmes and 48 scholarships/awards (273 total), with “Source-listed” and “Not independently verified” labels. The three Verified Catalogue APIs each return zero. Health and readiness return HTTP 200; readiness reports the database connected and AI unconfigured.
- **Source-listed discovery:** The approved sanitized package is published on staging as identity/source listings only, not independent verification. It remains separate from the Verified Catalogue and Copilot evidence. The live `/docs` page reads current counts from the public API.
- **Requires configuration:** hosted AI, email delivery verification, payment provider and approved commercial terms.
- **Planned/limited:** a populated Verified Catalogue, broad AI quality validation and third-party production storage/malware scanning.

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

Staging URL: [https://proofpath-atlas-staging-onma.onrender.com](https://proofpath-atlas-staging-onma.onrender.com). At the 2026-12-18 staging verification, Source-Listed Discovery APIs returned 68 universities, 157 programmes and 48 scholarships/awards (273 total); sample records returned HTTP 200 with `verified: false` and the explicit “Not independently verified” label. The Verified Catalogue APIs each returned zero. `/api/health/readiness` returned HTTP 200 with database connected. Hosted AI remains unconfigured. See the release report for deployment identifiers and details; production is outside this staging verification.
