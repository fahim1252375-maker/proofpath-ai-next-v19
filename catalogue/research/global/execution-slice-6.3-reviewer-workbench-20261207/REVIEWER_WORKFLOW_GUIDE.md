# Slice 6.3 reviewer workflow

This workbench is read-only and uses the actual Slice 6.2 offline artifacts. It does not write PostgreSQL, import records, approve claims, or publish catalogue rows.

## Review sequence

1. Sign in with an authorized administrator and open **Catalogue review**.
2. Filter the candidate queue by institution, programme/scholarship, country, cycle, conflict, or Bangladesh status.
3. Open each claim and its official source; check the excerpt, retrieval timestamp, publication date, artifact path and SHA-256. A URL alone is never verification.
4. Review Bangladesh evidence separately. Keep unsupported equivalence, grade conversion, language and admission outcomes pending.
5. Resolve duplicates explicitly; preserve the historical key and never delete prior evidence.
6. For scholarship rows, verify cycle state, nomination route, eligibility, benefits and deadlines independently. A closed cycle is never a future deadline.
7. Download the decision template. A real future persistence workflow must require reviewer identity, timestamp, rationale and claim/identity reference, preserve prior history, and enforce the policy gates.

## Gate policy

Import-ready requires supported material claims, valid hashes, no unresolved conflicts, a supported or not-applicable Bangladesh assessment, explicit human approval and an open/current cycle. Publication is a separate authorized action. Slice 6.3 intentionally leaves all decisions pending.
