# Phase 2G catalogue data quality report

## Actual candidate tranche

`catalogue/research/phase2g-tranche-001/universities.csv` contains 30 candidates from the UGC Bangladesh public-university directory.

| Check | Result |
|---|---:|
| Rows | 30 |
| Unique normalized institution names | 30 |
| Unique listed website URLs | 30 |
| Country codes | BD only |
| Blank city / region / description | 30 / 30 / 30 |
| Programs / requirements / scholarships | 0 / 0 / 0 |
| Imported into deployment or published | No / No |

The blank fields are intentional: the inspected UGC directory listing supports university identity/category and a listed homepage; it does not support a program, tuition amount, campus location or scholarship. Source attribution is carried on every row. UGC’s listing page is official, but `source_type=official` is provenance, not a completed record or field verification. The importer will stage it as `in_review` and `unverified`.

## Conflicts and limitations

- The [UGC public-university directory](https://www.ugc.gov.bd/universities/public-universities) displayed 61 entries when reviewed, while the [UGC homepage](https://ugc.gov.bd/) summary displayed 59 public universities. That mismatch means the list must not be described as a complete/current national census. Every candidate requires institution-level status and legal-name review.
- The UGC page did not display an open-data reuse license in the material reviewed. The source register advises against automated collection/republication until usage terms are confirmed.
- The CSV has no supported intake year, program relationship, tuition, deadline or eligibility facts. No values were inferred to increase coverage.
- The U.S., Canada, UK, Australia, Germany and France have verified source leads in the register, but no records from those countries were imported in this tranche. Their source pages have distinct coverage, update and reuse limitations.
- No live configured application database was read to produce catalogue totals. The admin quality dashboard calculates those counts dynamically from the connected database; the fresh disposable integration database contains only test fixtures during runs.

## Quality workflow

The existing CSV importer performs required-field, URL, ISO country/currency, date and foreign-key checks; compares normalized candidate names/relationships against existing records; records duplicate and invalid row states; supports dry-run review; and stages successful rows as unpublished/unverified. A separate admin evidence/review decision is needed to publish. The updated integration suite dry-ran all 30 candidate rows with 30 valid, zero duplicate and zero invalid on a clean disposable database. That result proves schema/format compatibility, not correctness of every current external page.

## Admin live dashboard

The administrator page now queries and displays total/published/awaiting/rejected university, program and scholarship counts; portal, requirements and source totals; records requiring re-verification; duplicate/skipped import rows; records with past deadlines; country coverage; source classification/freshness coverage; and latest source/field verification times. These metrics are database queries, not sample/demo constants. Empty database categories display zero or an explicit empty state.
