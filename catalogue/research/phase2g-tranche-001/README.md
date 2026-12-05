# Phase 2G tranche 001 — Bangladesh university leads

- 30 rows, sourced from the [UGC public-university directory](https://www.ugc.gov.bd/universities/public-universities), checked 2026-12-04.
- `universities.csv` uses the existing `universities` import template exactly.
- The UGC listing supports the university names, public category and listed homepage only. City, region, descriptions, programs, admissions requirements, tuition and scholarships are blank/absent because the reviewed directory page does not substantiate those facts.
- `source_type=official` records who owns the cited directory. It does **not** mean the imported record has passed administrator verification. The importer stages all imported records as `in_review` and `unverified`, outside public discovery.
- Verify each institution homepage, current legal name/status and location before approving. Confirm data reuse terms before automated collection or wide republication; no explicit open-data license was found on the source page during this research.
- This is a Bangladesh institution lead tranche, not global coverage. Program and scholarship targets were not filled with unsupported entries.
