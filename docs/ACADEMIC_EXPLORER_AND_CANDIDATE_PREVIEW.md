# Academic Explorer and Candidate Preview

## Published catalogue

The authenticated University and Programme Explorers use the existing published catalogue APIs. Both expose server-side search, filters and stable pagination. University filters include country, city, institution type and available degree. Programme filters include linked university, country, degree, subject, language, duration and tuition.

Programme country is read from its linked university. Tuition filters and comparison display values only when the programme record is officially verified and the selected currency matches. Unknown facts remain unspecified. Scholarship records with past deadlines remain visible as expired; a future or missing deadline is not described as an open application cycle.

Saved universities, saved programmes and academic comparison selections are stored in versioned browser storage scoped to the signed-in account ID. This requires no database migration. Clear browser storage to remove these local selections.

## Candidate preview access

The candidate preview is separate from the published catalogue:

- Student route: /app/preview-catalogue
- API: GET /api/research-review/preview and GET /api/research-review/preview/:previewId
- Access requires an authenticated student role and an exact email match in RESEARCH_CANDIDATE_PREVIEW_STUDENT_EMAILS.
- The variable is a comma-separated allowlist. An empty or unset value disables student preview.
- The endpoint confirms the existing 71-record batch still matches the verified packet and that every candidate remains review_required. It returns an error if that invariant no longer holds.
- The endpoint performs reads only. It does not stage records, record decisions, import catalogue records, or publish records. Responses use Cache-Control: private, no-store.
- The response is a whitelist: display facts, correctly linked candidate parent, bounded HTTPS source references, and the required preview warning. It excludes database IDs, stable keys, raw records, reviewer notes, audit metadata, hashes, quality findings and lineage.
- Candidate comparisons are local to the signed-in account and remain separate from published-record comparisons.

Students who are not explicitly allowlisted continue to receive a forbidden response. Admin research-review and publication routes retain their existing authorization.

## Staging release steps

1. Review and merge the product-completion pull request after checking its CI results.
2. Before any staging deployment, inspect the Render service's auto-deploy setting and deploy the exact reviewed merge commit to staging only after owner approval.
3. In Render's staging environment settings, set RESEARCH_CANDIDATE_PREVIEW_STUDENT_EMAILS to the exact email address of an existing Student test account. Do not add Administrator accounts to this allowlist.
4. Sign in to staging with that Student account and open /app/preview-catalogue. Confirm the visible Student role and preview counts before testing the candidate pages.
5. Remove the allowlist value after the owner finishes preview testing. Unset/empty configuration denies Student access without changing candidate records.

No migration, Neon write, candidate staging, review decision, import or publication is part of these steps. AI remains optional and catalogue browsing does not depend on an AI provider.

## Verification scope and limitations

The automated server suite uses an isolated disposable PostgreSQL database. It does not verify the owner's Render account, real Student session, staging deployment, or shared Neon state. Those require owner-approved staging access after merge.
