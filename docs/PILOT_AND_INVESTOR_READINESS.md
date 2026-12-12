# Pilot and investor readiness

**Status as of 12 December 2026:** a planning pack and feedback/lead foundation are in source. No pilot participant, institution, agency, customer, investor, revenue, partnership, or outcome is represented as real by this document.

## Dual pilot design

Run a time-boxed, consent-based pilot only after the owner recruits participants and approves the protocol. A proposed six-week first cycle:

1. **Week 0 — baseline:** explain research status, privacy, AI limitations and support boundaries; capture a small set of baseline task-completion questions.
2. **Weeks 1–2 — student workflow:** observe registration, onboarding, university/programme/scholarship discovery and source checking using synthetic or participant-controlled data.
3. **Weeks 3–4 — planning:** observe comparison, pathway milestones, application planning and task organization. Record product defects separately from participant quotes.
4. **Weeks 3–5 — partner workflow:** only with recruited university/agency staff, evaluate enquiry intake, a manual CRM pipeline and the proposed counselling workflow. Multi-student access is not live.
5. **Week 6 — review:** aggregate completion, confusion, data-quality issues and qualitative feedback. Do not publish testimonials or partner names without explicit permission.

The private student feedback form stores audience, product area, optional 1–5 rating and comment. Partner interest is captured as an admin-only CRM lead. These records do not indicate that a pilot is running.

### Proposed measures (targets are not actual results)

- Students: completion of onboarding, successful use of a search/filter, opening an official source, saved comparison, next action recorded, and self-reported clarity.
- Partners: time to manually triage an enquiry, ability to describe a supported counselling workflow, and data-sharing/access requirements.
- Safety: no candidate record published by a pilot, no student document sent to AI, no unsupported detail accepted without its official source, and no unauthorised account access.
- Proposed initial sample: 12–20 student volunteers and 3–5 counsellor/partner staff over six weeks. The owner must approve recruitment, consent, participant age policy and privacy notice before invitations.

Questions for student interviews:

1. What were you trying to decide before using ProofPath?
2. Which result did you verify with its official source?
3. What information was missing or difficult to trust?
4. Which step felt useful, unclear or repetitive?
5. Did the next action reflect your own saved information?
6. What would make you stop using the product?
7. What should remain private or never be sent to an AI provider?

Questions for agency/university interviews:

1. Which workflow consumes the most staff time today?
2. What evidence would be required before staff rely on catalogue data?
3. Which roles need access, and which student fields must remain private?
4. What would a useful report measure without identifying a student?
5. Which integration or data export is mandatory before a pilot?
6. What procurement, security, privacy and legal review is required?

## Investor memo and pitch outline

1. **Problem:** international education research is fragmented across institutions, governments and funding providers. Quantify only after defining a geography, target cohort and research method.
2. **Product:** student-led discovery, evidence references, comparison and planning; clearly state that catalogue availability depends on reviewed/published records.
3. **Architecture:** existing Express/React/PostgreSQL product; lexical PostgreSQL retrieval; authenticated read-only catalogue MCP tools; provider-neutral LLM adapter; no vector database claim.
4. **Trust and governance:** source lineage, reviewer-controlled publication, account-scoped student data, visible unknowns, no admission guarantee.
5. **Business model:** proposed B2C Free/Premium plus agency and institution tiers. No prices, paid entitlements or live checkout have been approved.
6. **Validation:** proposed dual pilot and success criteria above. Report actual results only after the pilot concludes.
7. **Go-to-market:** validate one student acquisition channel and one partner segment before estimating scalable conversion.
8. **Competition:** research providers, application platforms, student CRM and general AI assistants; build a dated competitor matrix before making differentiation claims.
9. **Financial model:** use assumptions, not history. Forecast only after owner-approved pricing, observed funnel rates, payment fees, support cost and AI cost are available.
10. **Risks and roadmap:** catalogue coverage/refresh, licensing, under-18 safeguards, provider changes, partner integrations, operational support, procurement and Bangladesh/international payment access.
11. **Use of funds:** product/security, verified data operations, pilot support, infrastructure and compliance. Allocate only after budgets and hiring plan are approved.

## Market model: formulas, not unsupported TAM

Do not quote an addressable-market total until the owner selects target countries, student segments, data source year and a revenue basis. Use transparent formulas:

- **Student serviceable users** = selected-country eligible prospective students from a named dataset × a documented reachable share.
- **Student annual revenue scenario** = reachable users × observed paid conversion × approved annual student price.
- **Partner annual revenue scenario** = qualified organizations × observed close rate × approved annual contract value.
- **Contribution per account** = collected revenue − payment fees − AI/provider variable cost − direct support cost.
- **CAC payback** = acquisition cost ÷ monthly contribution per paid account.

Potential primary sources for market sizing: [UNESCO Institute for Statistics education and mobility data](https://uis.unesco.org/en/topic/higher-education), [World Bank education data](https://databank.worldbank.org/source/education-statistics-%5E-all-indicators), and country-level official higher-education agencies. Use the source’s definition (internationally mobile students, tertiary enrollment, or addressable applicants) and vintage. No audience estimate is embedded in this repository.

## Current dashboard boundary

The administrator dashboard reads actual database counts for users, recent sessions, onboarding completions, applications, published catalogue rows, Copilot usage events, CRM lead stages, subscription plan rows, recorded transaction rows and pilot feedback. It labels known event-instrumentation gaps. A successful payment row would still not prove settlement. Search-term engagement, comparison usage, milestone completion, cohort retention, gross margin and conversion rates are not currently recorded as complete analytics events.
