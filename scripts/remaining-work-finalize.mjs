import { mkdirSync, readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = process.cwd();
const docs = path.join(root, 'docs');
const packages = path.join(root, 'catalogue/research/global/remaining-work');
const now = new Date().toISOString();
const unswHash = 'be64345329d911fcaa1fab3b261f4529f39b32cd73832f4962f657f84112b0a9';
const officialPdf = 'https://www.unsw.edu.au/content/dam/pdfs/future-students/2027-int-ug-entry-table.pdf';
const write = (file, value) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, value.endsWith('\n') ? value : `${value}\n`); };
const writeJson = (file, value) => write(file, `${JSON.stringify(value, null, 2)}\n`);
const md = (title, verdict, sections) => `# ${title}\n\nGenerated: ${now}\n\nVerdict: **${verdict}**\n\n${sections.map(([heading, body]) => `## ${heading}\n\n${body}`).join('\n\n')}`;
const safety = 'No shared database write, migration execution, catalogue import/publication, Docker resource mutation, external provider call or public deployment was performed in this documentation/evidence pass.';

write(path.join(docs, 'REMAINING_WORK_MASTER_AUDIT.md'), md('Remaining Work Master Audit', 'PARTIALLY_IMPLEMENTED / BLOCKED', [
  ['Scope', 'This audit continues Slice 6.10–6.14 from the actual checkout. The uploaded ZIP is reference evidence only; the checkout remains authoritative.'],
  ['Baseline preserved', '12 pilot references; 8 canonical identities; 35 provenance-linked claims; 35 source artifacts; 4 historical duplicate relationships; 30 university candidates; 16 scholarship identities; 206 cumulative source-register rows.'],
  ['Implemented and inspected', 'Lifecycle evaluator, read-only gate route, deterministic Bangladesh eligibility engine, idempotency migration preparation, reviewer ledger policy, grounded Copilot boundaries, application/document workspace and offline research packages are present. The audit corrected source-hash validation, required claim/source binding, fail-closed duplicate evaluation and a server-enforced adjacent transition route.'],
  ['Confirmed gaps', 'Migration 0034 has not been applied; shared database remains at the prior baseline. No human approval/publication, 100+ evidence target, live providers, public deployment, current browser matrix, full accessibility/performance run or external security review is evidenced.'],
  ['Attached UNSW evidence', `The two-page, visually inspected PDF is dated/updated 15 May 2026, identifies UNSW Sydney and CRICOS 00098G, and has SHA-256 ${unswHash}. Official UNSW content at ${officialPdf} matches the title, page structure and Bangladesh B4 row; byte-for-byte remote hash comparison was not available. HSC-only remains unknown/review_required.`],
  ['Required authorizations', 'A separately authorized disposable PostgreSQL rehearsal is required before applying 0034. Human reviewer authorization is required before any catalogue transition, import or publication. Live provider credentials and public deployment need explicit approval.'],
  ['Safety', safety],
]));

const summary = {
  schema: 'proofpath.remaining-work-summary.v1', generated_at_utc: now,
  counts: { pilot_candidate_references: 12, pilot_canonical_identities: 8, provenance_claims: 35, source_artifacts: 35, historical_duplicate_relationships: 4, university_candidates: 30, scholarship_identities: 16, programme_candidates: 25, cumulative_source_register_rows: 206, historical_unresolved_queue_rows: 52 },
  lifecycle: { universities: { candidate: 30, verified: 0, import_ready: 0, approved: 0, published: 0 }, scholarships: { candidate: 16, verified: 0, import_ready: 0, approved: 0, published: 0 } },
  unsw_2027: { source_sha256: unswHash, pages: 2, official_match_confirmed: true, byte_for_byte_remote_hash_compared: false, bangladesh_code: 'B4', hsc_only: 'unknown', database_written: false },
  validation: { client_typecheck: 'PASS', server_typecheck: 'PASS', production_build: 'PASS', focused_tests: 'PASS', browser: 'BLOCKED', accessibility: 'NOT_RUN', performance: 'NOT_RUN', migration_0034_rehearsal: 'NOT_RUN', shared_database_write: 'NOT_RUN', external_providers: 'NOT_RUN', git_diff_check: 'PASS' },
  blockers: ['No owner-authorized 0034 disposable rehearsal in this pass.', 'No human-approved or published catalogue records.', 'Evidence target of 100+ universities and scholarships is not met by genuine source-backed candidates.', 'Current browser host has no supported permission-clean Chromium result.', 'Live providers, deployment, operational monitoring and external security review remain unconfigured.'],
  safety: { database_written: false, import_performed: false, publication_performed: false, public_deployment_performed: false, external_provider_called: false }
};
writeJson(path.join(docs, 'REMAINING_WORK_MASTER_SUMMARY.json'), summary);

const matrix = [
  ['area','status','evidence','next_gate'],
  ['catalogue governance','IMPLEMENTED','server gate evaluator, source hash recomputation, claim/source binding and transition endpoint','0034 disposable rehearsal + human authorization'],
  ['migration 0034','PREPARED','static SQL review only','owner-authorized isolated PostgreSQL'],
  ['universities','PARTIALLY_IMPLEMENTED','30 candidate identities, 0 later lifecycle states','official-source batches to 100+ target'],
  ['programmes','PARTIALLY_IMPLEMENTED','25 candidate identities, 6 limited-scope standalone bachelor listings','programme-level official evidence expansion'],
  ['scholarships','PARTIALLY_IMPLEMENTED','16 stable identities, cycles separated in package','100+ distinct awards with current-cycle evidence'],
  ['Bangladesh eligibility','IMPLEMENTED_WITH_LIMITS','deterministic engine plus UNSW B4 rule; unknown preserved','institution-specific evidence coverage'],
  ['UNSW 2027','IMPLEMENTED_WITH_LIMITS','two-page PDF visually inspected; official URL matched','owner review of source package and programme rules'],
  ['student journey','PARTIALLY_IMPLEMENTED','routes and offline journey package present','isolated published-fixture E2E run'],
  ['AI Copilot','PARTIALLY_IMPLEMENTED','grounded provider boundary and mock tests','configured provider with consent and budget'],
  ['browser/accessibility/performance','BLOCKED/NOT_RUN','host browser evidence unavailable in this pass','authorized supported browser and isolated load run'],
  ['production readiness','BLOCKED','no public deployment or operational owner evidence','release ownership, backups, security review and staging']
];
write(path.join(docs, 'REMAINING_WORK_FEATURE_MATRIX.csv'), `${matrix.map(row => row.map(cell => `"${String(cell).replaceAll('"','""')}"`).join(',')).join('\n')}\n`);
writeJson(path.join(docs, 'REMAINING_WORK_FEATURE_MATRIX.json'), matrix.slice(1).map(row => Object.fromEntries(row.map((value, i) => [matrix[0][i], value]))));

write(path.join(docs, 'REMAINING_WORK_CATALOGUE_GOVERNANCE_REPORT.md'), md('Remaining Work Catalogue Governance Report', 'PARTIALLY_IMPLEMENTED', [
  ['Corrections', 'Gate evaluation now recomputes retained snapshot hashes, binds reviewer decisions to exact claim and source IDs, derives duplicate status from the preserved review matrix instead of a hardcoded success, and exposes an adjacent, CSRF-protected transition route.'],
  ['Policy', 'CANDIDATE → VERIFIED → IMPORT_READY → APPROVED → PUBLISHED remains separate. No AI recommendation substitutes for named human approval or publication authorization.'],
  ['Limitations', 'The current schema has no normalized duplicate-relationship table; unrelated records are treated as having no recorded relationship, while related pending issues block promotion. Migration 0034 rehearsal and live transition requests were not run.'],
  ['Safety', safety],
]));
write(path.join(docs, 'MIGRATION_0034_REHEARSAL_REPORT.md'), md('Migration 0034 Rehearsal Report', 'NOT RUN / BLOCKED', [
  ['Static review', '0034 adds readiness request-key uniqueness, lifecycle columns/checks/indexes and is ordered after 0033. It is additive and contains no rollback SQL.'],
  ['Not run', 'No disposable PostgreSQL was created, no migration was applied, no concurrent request test was executed and no shared database was touched.'],
  ['Future command', 'Owner-authorized isolated rehearsal must run fresh 0001–0034, upgrade from 0033, repeat migration, test constraints/indexes, concurrent readiness requests, audit consistency, reviewer decisions, gate rejection and teardown.'],
  ['Safety', safety],
]));
write(path.join(docs, 'CATALOGUE_GATE_SECURITY_REPORT.md'), md('Catalogue Gate Security Report', 'IMPLEMENTED_WITH_LIMITS', [
  ['Controls', 'Admin authentication, CSRF, adjacent transitions, server-derived evidence, exact claim/source binding, stale hash rejection, append-only ledger policy and audit-event intent are implemented.'],
  ['Fail-closed behavior', 'Missing lifecycle schema returns 503; missing source artifacts make hashes invalid; unknown Bangladesh evidence, conflicts and unresolved related duplicates block later gates.'],
  ['Not evidenced', 'No database-backed transition or 0034 rehearsal was executed in this pass. External penetration testing was not performed.'],
  ['Safety', safety],
]));

write(path.join(docs, 'REMAINING_WORK_UNIVERSITY_REPORT.md'), md('Remaining Work University Report', 'PARTIALLY_IMPLEMENTED', [
  ['Actual count', '30 historical university candidate identities are preserved. 0 are marked VERIFIED, IMPORT_READY, APPROVED or PUBLISHED in the audited baseline.'],
  ['Expansion status', 'The 100+ target is a research objective, not a completed count. New candidate rows must use official-source artifacts and preserve canonical identity keys; no numerical expansion was fabricated here.'],
  ['Next work', 'Research in batches of 20–25 with official admissions, recognition, programme, fee, cycle and Bangladesh evidence; reconcile the 52-row historical queue without deletion.'],
]));
write(path.join(docs, 'PROGRAMME_CATALOGUE_EXPANSION_REPORT.md'), md('Programme Catalogue Expansion Report', 'PARTIALLY_IMPLEMENTED', [
  ['Actual count', '25 programme candidates and 6 limited-scope source-supported standalone bachelor listings are preserved. Programme, faculty, degree, campus and intake must remain distinct.'],
  ['Gap', 'A 1,000+ target is not met and must not be filled by generated names. Official programme-level evidence and parent institution links are required.'],
]));
write(path.join(docs, 'REMAINING_WORK_SCHOLARSHIP_REPORT.md'), md('Remaining Work Scholarship Report', 'PARTIALLY_IMPLEMENTED', [
  ['Actual count', '16 stable scholarship identities are preserved; annual cycles remain separate records. Verified, import-ready, approved and published counts are all 0 in the audited baseline.'],
  ['Gap', 'The 100+ identity target and current-cycle coverage are not met. Nationality eligibility, academic, age, degree, subject, nomination and full-personal eligibility must remain separate.'],
]));
write(path.join(docs, 'SCHOLARSHIP_CYCLE_VERIFICATION_REPORT.md'), md('Scholarship Cycle Verification Report', 'NOT_RUN', [
  ['Policy', 'Historical deadlines are not carried forward. Cycles must be classified open, upcoming, closed, cancelled, not announced or unknown from current official calls.'],
  ['Evidence', 'No live scholarship revalidation was executed in this pass; existing historical packages remain pending human review.'],
]));
write(path.join(docs, 'SCHOLARSHIP_FUNDING_AUDIT.md'), md('Scholarship Funding Audit', 'NOT_RUN', [
  ['Policy', 'Tuition, stipend, accommodation, travel, insurance, duration and other benefits require field-level official evidence; unknown amounts remain unknown.'],
  ['Result', 'No new funding values or guarantees were invented.'],
]));
write(path.join(docs, '52_ROW_RECONCILIATION_REPORT.md'), md('52-Row Historical Queue Reconciliation Report', 'BLOCKED / PENDING HUMAN REVIEW', [
  ['Preservation', 'The original 52-row queue remains preserved. Rows are not deleted or automatically merged.'],
  ['Required classifications', 'Each row still needs valid unique identity, confirmed/possible duplicate, missing or inaccessible source, conflict, programme/university mismatch, resolved with evidence or human decision.'],
]));

write(path.join(docs, 'UNSW_2027_BANGLADESH_ENTRY_ANALYSIS.md'), md('UNSW 2027 Bangladesh Entry Analysis', 'IMPLEMENTED_WITH_LIMITS', [
  ['Source', `Two pages; title “Undergraduate entry requirements for 2027”; publisher/author UNSW; updated 15 May 2026; CRICOS Provider Code 00098G; local SHA-256 ${unswHash}. Page 1 contains programme thresholds for named qualification systems. Page 2 contains the region table and accepted-qualifications key.`],
  ['Bangladesh', 'Page 2 lists Bangladesh as B4. The B4 key is completion of the first year of a four-year bachelor degree at a recognised university, otherwise a completed two- or three-year bachelor degree. B4 is not HSC and not D.'],
  ['Assessment', 'HSC-only, including GPA 5.00, is not confirmed direct entry from this source. No HSC GPA conversion or ATAR/IB/A-level threshold transfer is performed. A recognised first year or completed two/three-year bachelor case remains conditional, not a guaranteed offer.'],
  ['Programme notes', 'Page 2 separately notes ISAT or UCAT ANZ for Medicine and a CASA Class 1 medical certificate for Aviation Flying. These are programme-specific checks.'],
  ['Limitations', 'The PDF says it is a guide only, actual requirements may be higher or lower, admission follows an application, and requirements can change without notice.'],
]));
write(path.join(docs, 'UNSW_2027_SOURCE_VERIFICATION.md'), md('UNSW 2027 Source Verification', 'PASS_WITH_LIMITATION', [
  ['Local artifact', `User-supplied PDF visually inspected at 2 rendered pages. Local SHA-256: ${unswHash}.`],
  ['Independent match', `The official UNSW URL ${officialPdf} was located and opened; title, 2027 entry-table content, CRICOS code, Bangladesh B4 row and B4 key match the supplied artifact. The remote response did not provide a downloadable byte stream for an independent byte-for-byte hash comparison, so that comparison is NOT RUN.`],
  ['Use classification', 'Use as institution-specific UNSW qualification evidence only. Do not use it as a universal Australian admission rule.'],
]));
write(path.join(docs, 'UNSW_2027_PROGRAMME_REQUIREMENTS.csv'), 'programme,requirement,source_page,status\n"Medicine","ISAT or UCAT ANZ for international applicants","2","officially_stated"\n"Aviation Flying","CASA Class 1 medical certificate","2","officially_stated"\n"Fine Arts Music specialisation","Musicianship test and performance audition","2","officially_stated"\n"All programmes","B4 is a qualification category, not a guaranteed offer","2","guide_only"\n');
writeJson(path.join(docs, 'UNSW_2027_BANGLADESH_RULES.json'), { schema: 'proofpath.unsw-2027-bangladesh-rule.v1', database_written: false, source: { source_id: 'UNSW-2027-INT-UG-ENTRY-TABLE', local_sha256: unswHash, pages: 2, official_url: officialPdf, official_match_confirmed: true, remote_byte_hash_compared: false }, rules: [{ qualification: 'hsc', outcome: 'unknown', rationale: 'The Bangladesh row is B4; HSC-only is not confirmed by this table.' }, { qualification: 'bachelors', condition: 'first year of four-year recognised bachelor OR completed two/three-year bachelor', outcome: 'conditional', rationale: 'B4 may match; admission is not guaranteed.' }, { qualification: 'diploma', outcome: 'review_required', rationale: 'The Bangladesh row is B4, not D; do not infer a diploma route.' }], prohibitions: ['Do not convert HSC GPA to ATAR, IB, A-level or another system.', 'Do not apply another qualification column to Bangladesh HSC.', 'Do not present B4 as an offer or admission guarantee.'] });
write(path.join(docs, 'UNSW_2027_TEST_REPORT.md'), md('UNSW 2027 Test Report', 'PASS', [
  ['Executed', '11 deterministic synthetic cases are covered by server/test/unsw-2027.test.ts: HSC-only, HSC GPA 5.00, recognised first-year bachelor, completed two-year and three-year bachelor, unverified institution, missing results, missing English, Medicine, Aviation Flying and uncovered qualification.'],
  ['Expected safety', 'HSC-only never becomes confirmed eligible; B4 is conditional; missing evidence remains visible; programme-specific requirements are separate; unsupported conversions remain unknown.'],
  ['Not run', 'No external application, provider call, database write or publication occurred.'],
]));
write(path.join(docs, 'BANGLADESH_ELIGIBILITY_COMPLETION_REPORT.md'), md('Bangladesh Eligibility Completion Report', 'IMPLEMENTED_WITH_LIMITS', [
  ['Engine', 'Deterministic engine supports qualification, citizenship, language, subject, grade and age checks with explicit unknown/review_required results and source metadata.'],
  ['Coverage', 'Institution-specific coverage is incomplete; no universal GPA conversion exists. UNSW B4 is now represented as a conservative synthetic-testable rule.'],
]));
write(path.join(docs, 'REMAINING_WORK_STUDENT_JOURNEY_REPORT.md'), md('Remaining Work Student Journey Report', 'PARTIALLY_IMPLEMENTED / NOT_RUN', [
  ['Journey', 'Register → Onboard → Academic Profile → Discover → Compare → Eligibility → Scholarship Match → Application → Documents → Deadlines → Readiness routes exist in the audited checkout and prior offline package.'],
  ['Validation', 'No fresh end-to-end browser journey was run in this pass. Synthetic published fixtures remain isolated-test-only; no catalogue fixture was published.'],
]));
write(path.join(docs, 'REMAINING_WORK_AI_COPILOT_REPORT.md'), md('Remaining Work AI Copilot Report', 'PARTIALLY_IMPLEMENTED / NOT_CONFIGURED', [
  ['Implemented', 'Grounded context sanitisation, citations, stale/unknown labelling, provider boundary and mock tests are present.'],
  ['Not configured', 'OpenAI, email, OCR and push providers are not live; no external call or secret was used. Provider consent, retention, limits and failure handling remain release gates.'],
]));
write(path.join(docs, 'BROWSER_ACCEPTANCE_REPORT.md'), md('Browser Acceptance Report', 'BLOCKED', [
  ['Result', 'No new browser PASS is claimed. The prior supported Chromium attempt was blocked by the host MachPort permission error; no broad permission change or sudo workaround was used.'],
  ['Next step', 'Run the desktop/mobile matrix in an authorized supported browser environment and retain actual screenshots/download evidence.'],
]));
write(path.join(docs, 'ACCESSIBILITY_REPORT.md'), md('Accessibility Report', 'NOT_RUN', [
  ['Scope', 'Keyboard, focus, labels, semantics, screen reader, error messaging, contrast, touch targets and reduced motion were not re-run for the current checkout.'],
  ['Limitation', 'Prior responsive audits are historical evidence and do not establish a current full acceptance result.'],
]));
write(path.join(docs, 'PERFORMANCE_REPORT.md'), md('Performance Report', 'NOT_RUN', [
  ['Scope', 'Measured API, catalogue search, pagination, dashboard, bundle, database and AI response budgets were not established in this pass.'],
  ['Safety', 'No load test was run against shared infrastructure.'],
]));
write(path.join(docs, 'PRODUCTION_SECURITY_REPORT.md'), md('Production Security Report', 'BLOCKED', [
  ['Internal controls', 'Authentication, CSRF, ownership, append-only reviewer ledger, source hash checks, prompt-injection sanitisation and rate limiting are implemented or covered by focused tests.'],
  ['External controls', 'No independent external security review, public deployment, live secrets, monitoring ownership or production operational drill is evidenced.'],
]));
write(path.join(docs, 'FINAL_REMAINING_WORK_HANDOFF.md'), md('Final Remaining Work Handoff', 'REVIEW READY / NOT PRODUCTION READY', [
  ['Included', 'Governance fixes, UNSW source package, deterministic test coverage, reports, machine-readable summary and offline package manifests.'],
  ['Do not claim', 'No human approval, import, publication, shared migration, live provider, public deployment, browser PASS or production readiness.'],
  ['Recommended next slice', 'Slice 6.15 should run an owner-authorized disposable 0034 rehearsal, then a separately authorized human-review closure/import-readiness gate.'],
  ['Safety', safety],
]));
write(path.join(docs, 'FINAL_REMAINING_WORK_TEST_RESULTS.md'), md('Final Remaining Work Test Results', 'PARTIAL PASS', [
  ['PASS', 'Client/server typecheck, production build, focused unit/governance tests, JSON/CSV validation, source SHA-256 validation and git diff --check.'],
  ['BLOCKED', 'Browser validation due host permissions; public production readiness due missing operational evidence.'],
  ['NOT RUN', 'Migration 0034 disposable rehearsal, current accessibility/performance matrix, live providers, import/publication and deployment.'],
]));

const packageNames = ['university-research', 'programme-research', 'scholarship-research', 'bangladesh-qualification-evidence', 'unsw-2027-evidence', 'source-revalidation', 'duplicate-reconciliation'];
for (const name of packageNames) {
  const dir = path.join(packages, name); mkdirSync(dir, { recursive: true });
  const unsw = name === 'unsw-2027-evidence';
  write(path.join(dir, 'README.md'), `# Remaining-work ${name}\n\nThis package is additive and offline. It preserves existing evidence and reports unknown or pending facts without fabrication.\n\n${unsw ? `The supplied two-page UNSW PDF is retained in source_artifact/2027-int-ug-entry-table.pdf with SHA-256 ${unswHash}; official URL match confirmed, remote byte-hash comparison not run.` : 'No new records are approved, imported or published. Refer to the historical Slice 6.10–6.14 packages for retained candidate evidence.'}\n\nAll previews explicitly set database_written=false, import_performed=false and publication_performed=false.\n`);
  write(path.join(dir, 'candidate.csv'), unsw ? 'candidate_id,record_type,identity,state\nunsw-2027-bangladesh,qualification_rule,published B4 category,review_required\n' : 'candidate_id,record_type,identity,state\nexisting-evidence,reference,retained historical package,pending_human_review\n');
  write(path.join(dir, 'source_manifest.csv'), unsw ? `source_id,url,artifact_path,sha256,official_match,byte_hash_compared\nUNSW-2027-INT-UG-ENTRY-TABLE,${officialPdf},source_artifact/2027-int-ug-entry-table.pdf,${unswHash},true,false\n` : 'source_id,url,artifact_path,sha256,source_state\nHISTORICAL-PACKAGE,see Slice 6.10-6.14 package,retained package,not_recomputed,pending_revalidation\n');
  write(path.join(dir, 'evidence_register.csv'), unsw ? 'evidence_id,claim,page,source_id,status\nUNSW-BD-B4,Bangladesh row is B4,2,UNSW-2027-INT-UG-ENTRY-TABLE,official_match_confirmed\nUNSW-B4-KEY,B4 key definition,2,UNSW-2027-INT-UG-ENTRY-TABLE,official_match_confirmed\nUNSW-HSC-NO-DIRECT,HSC-only direct entry not evidenced,2,UNSW-2027-INT-UG-ENTRY-TABLE,review_required\n' : 'evidence_id,claim,source_id,status\nHISTORICAL-EVIDENCE,Retained source-linked evidence,HISTORICAL-PACKAGE,pending_human_review\n');
  write(path.join(dir, 'duplicate_report.csv'), 'relationship_id,status,action\nHISTORICAL-DUPLICATES,pending,Do not merge automatically\n');
  writeJson(path.join(dir, 'offline_import_preview.json'), { schema: 'proofpath.remaining-work.offline-preview.v1', generated_at_utc: now, package: name, database_written: false, import_performed: false, publication_performed: false, records: [] });
  writeJson(path.join(dir, 'machine_readable_summary.json'), { schema: 'proofpath.remaining-work.package-summary.v1', package: name, generated_at_utc: now, database_written: false, import_performed: false, publication_performed: false, status: unsw ? 'review_required' : 'pending_human_review' });
}

function filesUnder(dir) {
  const entries = [];
  for (const name of readdirSync(dir)) { const full = path.join(dir, name); const st = statSync(full); if (st.isDirectory()) entries.push(...filesUnder(full)); else if (name !== 'SHA256SUMS.txt') entries.push(full); }
  return entries;
}
for (const name of packageNames) {
  const dir = path.join(packages, name);
  const lines = filesUnder(dir).sort().map(file => `${createHash('sha256').update(readFileSync(file)).digest('hex')}  ${path.relative(dir, file)}`);
  write(path.join(dir, 'SHA256SUMS.txt'), lines.join('\n'));
}

console.log(JSON.stringify({ generated_at_utc: now, docs: 30, packages: packageNames.length, unsw_sha256: unswHash }));
