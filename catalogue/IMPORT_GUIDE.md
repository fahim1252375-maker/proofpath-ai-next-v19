# Catalogue import and evidence guide

The CSV files in `templates/` are header-only and match the existing administrator import workflow. They contain no sample catalogue records. Importing a row stages it as unpublished and unverified; an administrator must review evidence and explicitly approve publication.

## Templates

- `templates/universities.csv` — universities and their source attribution.
- `templates/programs.csv` — programs attached to a university UUID.
- `templates/requirements.csv` — program requirements attached to a program UUID.
- `templates/scholarships.csv` — scholarship facts and their source attribution.

The application also supplies templates for application portals and additional sources in the admin catalogue import interface.

## Before importing

1. Prefer the institution, awarding organization or government education authority's own page. Use `source_type=official` only when the source is the named organization or an official government portal. Mark other sources `secondary`.
2. Keep the source page title and complete HTTP(S) URL. Do not shorten URLs or remove query parameters that may identify a distinct page.
3. Confirm the source supports each value entered. Record the page checked, the relevant section or document, and any uncertainty in `review_notes`.
4. Use two-letter ISO country codes. Use three-letter ISO 4217 currency codes when a monetary amount is supplied. An amount and currency must be supplied together.
5. Use a calendar date in `YYYY-MM-DD` for scholarship deadlines. Do not copy an old deadline forward to a new cycle.
6. Use a university UUID that already exists for a program, and a program UUID that already exists for requirements. The importer validates references.
7. Dry-run the file, inspect invalid rows and duplicate matches, then stage only the intended rows. Do not treat a successful dry-run as source verification or publication.

## Evidence review checklist

- [ ] Source URL is reachable and uses HTTP or HTTPS.
- [ ] Source is appropriate for the claim and its owner is identified.
- [ ] Official versus secondary source classification is accurate.
- [ ] Name, country, degree, subject and parent relationship match the source.
- [ ] Tuition or award values include the stated currency and period where applicable.
- [ ] Eligibility and requirements retain the source's qualifiers and entry year.
- [ ] Scholarship deadline is for the stated cycle and has not expired.
- [ ] Application URL leads to the relevant official application page when available.
- [ ] Review notes identify missing, conflicting or time-sensitive details.
- [ ] Duplicate matches have been reviewed rather than blindly imported.
- [ ] Record remains unpublished until an administrator records an approval decision.

Approval records the review time and source freshness status. Recheck time-sensitive deadlines and amounts before each cycle; the workflow does not imply that a previously checked external page is still current.


## Phase 2G research tranche

`research/phase2g-tranche-001/universities.csv` is a 30-row UGC Bangladesh public-university lead file matching the universities import template. The directory establishes listed identity/category and homepage only. Its rows are still leads: review the source page and each institutional homepage, correct any changed names/URLs, and record current evidence before an administrator approves publication. Empty location, description, program, tuition, requirements and scholarship values are intentional. `source_type=official` identifies the owner of the cited directory; it does not mark a staged record as verified. See the tranche README and `PHASE2G_DATA_SOURCE_REGISTER.md` for terms and limitations.
