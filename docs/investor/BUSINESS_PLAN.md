# ProofPath AI — business plan

**Planning document · 12 December 2026 · all commercial figures are hypotheses, not offers or forecasts**

## Executive summary

ProofPath AI is an evidence-led education discovery and planning product for students comparing institutions, academic programmes, scholarships and application steps. Its product distinction is the combination of source-linked catalogue information, visible uncertainty, a human-controlled research workflow and a persistent student planning workspace. The initial operating hypothesis is to serve Bangladesh-origin students and counsellors, then expand only after the data coverage and support model work reliably.

The product is not yet commercially validated. There is no verified customer, paid subscriber, revenue, conversion, retention, partnership or institutional contract in the evidence inspected. Pricing and checkout are not approved. The connected public catalogue was empty in the inspected database. The original 44-file research handoff is present and its archive manifest verifies, but the 71 staged records remain private and unresolved; they are not a ready-made catalogue.

## Customer problem and product

Students often need to coordinate institution discovery, programme requirements, scholarship eligibility, official deadlines and application preparation across separate sources. A discovery tool can reduce the coordination burden, but wrong or stale facts can cause serious harm. ProofPath therefore treats the official source, access date, supported claim and limits as part of the student-facing record. Unknown eligibility and conflicts remain unknown until verified by a person.

The existing product includes:

- Public and authenticated university, programme and scholarship catalogue routes.
- Student planning workspace, saved searches, compare tools, applications, deadlines, tests, budget, CV and document workflows.
- A persisted sixteen-stage Pathfinder.
- PostgreSQL full-text retrieval and grounded assistant architecture.
- A private, append-only research review ledger and separate import/publication gates.
- Administrator CRM foundations and a free student account plan.

These are source capabilities, not proof of live service or business outcomes. The original 44-file handoff ZIP is integrity-verified in the repository; 71 staged candidates remain review-required. No record is considered verified by this business plan.

## Customer and buyer hypotheses

| Segment | Need hypothesis | Possible value metric | Evidence needed |
| --- | --- | --- | --- |
| Student applicants and families | Search and compare credible options, keep evidence and next steps together | Time to shortlist, evidence coverage, completed planning tasks | Interviews, usability tasks and longitudinal pilot with consent |
| Independent counsellors/agencies | Organize student cases and see evidence freshness | Case preparation time, source completeness, follow-up quality | Workflow observation, data-protection review, willingness-to-pay tests |
| Universities and pathway offices | Provide accurate program information and understand prospective student questions | Completeness and freshness, qualified inquiries | Buyer interviews, procurement/security requirements and pilot agreement |

No institution or agency has been represented as a customer or partner. Initial onboarding should focus on students while institution/agency pilots remain discovery conversations.

## Market evidence and limits

The UNESCO Institute for Statistics (UIS) Data Browser is the primary source for internationally comparable education indicators, with downloadable underlying data. Its mobility definition concerns students physically crossing an international border for study. A secondary data view based on UIS reports 92,312 Bangladeshi tertiary students enrolled abroad in 2024; this is an enrollment stock, not annual applicants, prospective customers or a revenue market. Validate the indicator directly through the UIS downloadable extract before using it in fundraising materials.

IIE Open Doors 2026 reports 1,146,163 international students in U.S. higher education in 2025/26, including 22,534 from Bangladesh; it also reports a 17.7% decline in new international enrollment versus 2024/25. This is one destination’s enrolled student stock and signals market volatility, not ProofPath demand.

No global TAM/SAM/SOM estimate is asserted. A future bottom-up serviceable market should be based on a dated country-by-destination cohort, the percentage reachable through validated channels, realistic free-to-paid conversion, actual pricing tests and retained usage.

## Business model hypotheses

Potential revenue paths are a permanently useful free student plan, an optional paid student planning tier, counsellor/agency workspaces, and institution-sponsored information or workflow tools. All paid plans are proposals only. The repository has no live checkout, merchant integration or paid-entitlement enforcement. No pricing is approved by this document. The financial model is explicitly scenario analysis, not a price list.

## Trust and operating model

The critical operating asset is not a large record count; it is reliable, current, field-level evidence and safe workflow. Each public claim should have a permitted source, source URL, access date, integrity hash, supported claim and limitations. Human reviewers resolve ambiguity. A record passes through private review, approval, import and publication as separate audited steps. AI may help retrieve or summarize published information but must not create institutional facts, admission requirements or scholarship criteria.

Private student documents require purpose limitation, access controls, retention controls and explicit consent before any external processing. Unpublished candidates, reviewer notes and other students’ data stay outside student retrieval and MCP tools.

## Principal risks and mitigations

- **Stale or inaccurate advice:** field-level evidence, freshness, unknown states, reviewer control and visible source links.
- **Insufficient catalogue coverage:** publish only verified records; prioritize a small coherent destination/subject scope.
- **Regulatory and visa volatility:** link official policy sources and avoid predictions or guarantees.
- **Low willingness to pay:** test a free core and optional pricing only after measurable value is demonstrated.
- **Provider cost and privacy:** model quotas, keep credentials server-side, and use live providers only after account, terms and data processing review.
- **Payment and regulatory complexity:** choose a merchant only after entity eligibility, written fees, tax, settlement and refund terms are reviewed.
- **Marketplace trust/reputation:** no fake testimonials, rankings, endorsements, customer counts or success-rate claims.

## Near-term execution priorities

1. Resolve historical mapping discrepancies and complete human review of a narrowly scoped subset of candidates.
2. Deploy only after owner approval of pending migrations and prove staging behavior.
3. Run consented student usability research and document actual findings.
4. Validate email, AI and discovery providers without sending unnecessary personal data.
5. Test willingness to pay and institutional workflow before implementing paid plans.

## Sources

- [UIS Data Browser](https://databrowser.uis.unesco.org/) and [UIS data downloads](https://databrowser.uis.unesco.org/resources/bulk) — official source and downloadable indicator context.
- [UIS FAQ on internationally mobile students](https://uis.unesco.org/sites/default/files/documents/education-statistics-faq-en.pdf) — definition and mobility data notes.
- [Bangladesh students abroad, UIS-indicator view](https://de3plab.org/data-insight-students-abroad) — secondary presentation of UIS data; validate the specific extract before external use.
- [IIE Open Doors 2026 Fast Facts](https://opendoorsdata.org/wp-content/uploads/2026/11/OD26_Fast-Facts.pdf) — U.S. international enrollment and country-of-origin counts.
- [IIE Open Doors enrollment trends](https://opendoorsdata.org/data/international-students/enrollment-trends/) — current series and data-release context.
