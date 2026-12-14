import { describe, expect, it } from 'vitest';
import { applicationSummaryFilename, buildApplicationSummaryCsv } from './applicationSummaryExport';

describe('application summary export', () => {
  it('exports application, checklist, tasks, offer limits and submission provenance', () => {
    const csv = buildApplicationSummaryCsv({
      application: {
        opportunity_title: 'Synthetic programme', organization_name: 'Synthetic university', status: 'submitted',
        country_code: 'GB', programme_name: 'Synthetic MSc', intake: '2028', application_deadline: '2027-05-01',
        opportunity_deadline: null, portal_url: 'https://university.example/apply', notes: 'My private note',
        updated_at: '2026-12-13T10:00:00.000Z',
        deposit_status: 'student_reported_paid', deposit_due_date: '2027-05-15', deposit_paid_at: '2027-05-10',
        deposit_notes: 'Keep the confirmation private.', deposit_evidence_title: 'Student receipt reference', deposit_evidence_url: 'https://university.example/deposit',
        offer_details: { tuitionAmount: 12000, tuitionCurrency: 'GBP', decisionNotes: 'Compare travel costs', sourceTitle: 'Student offer notes', sourceUrl: 'https://university.example/offer', checkedAt: '2026-12-12' },
      },
      documents: [{ file_name: 'transcript.pdf', required: true, submitted: false }],
      tasks: [{ title: 'Prepare application', due_at: '2027-04-15', completed_at: null }],
      events: [{
        event_type: 'application.external_submission_recorded', from_status: 'ready_to_apply', to_status: 'submitted',
        notes: 'Student confirmed this external submission.', created_at: '2026-12-13T10:00:00.000Z',
        metadata: { submitted_at: '2026-12-13', evidence_source_title: 'Confirmation page', evidence_source_url: 'https://university.example/receipt', independently_verified: false },
      }],
    });

    expect(csv).toContain('"Summary","Institution","Synthetic university"');
    expect(csv).toContain('"Document checklist","transcript.pdf"');
    expect(csv).toContain('"Task","Prepare application","2027-04-15","Open"');
    expect(csv).toContain('"Offer","Tuition","12000 GBP","Student-entered; not independently verified"');
    expect(csv).toContain('"Deposit","Status","Student reported paid","Student-entered; not independently verified"');
    expect(csv).toContain('"Deposit","Due date","2027-05-15","Student-entered"');
    expect(csv).toContain('"Deposit","Student-reported payment date","2027-05-10","Student-reported; not independently verified"');
    expect(csv).toContain('"Deposit","Evidence reference","Student receipt reference","Student-provided; not verified","https://university.example/deposit"');
    expect(csv).toContain('"Timeline","application external submission recorded"');
    expect(csv).toContain('"Student-confirmed external submission; not independently verified"');
    expect(csv).toContain('"Submitted 2026-12-13 · Confirmation page · ProofPath did not submit or verify it."');
    expect(csv).toContain('"Document contents and uploaded files are not included."');
  });

  it('protects spreadsheet formula prefixes and makes portable filenames', () => {
    const csv = buildApplicationSummaryCsv({
      application: {
        opportunity_title: '=HYPERLINK("https://invalid.test")', organization_name: null, status: 'interested', country_code: null,
        programme_name: null, intake: null, application_deadline: null, opportunity_deadline: null, portal_url: null,
        notes: '+SUM(1,1)', updated_at: '2026-12-13T10:00:00.000Z',
      }, documents: [], tasks: [], events: [],
    });
    expect(csv).toContain("\"'=HYPERLINK(\"\"https://invalid.test\"\")\"");
    expect(csv).toContain("\"'+SUM(1,1)\"");
    expect(applicationSummaryFilename('MSc / Research in Ecology', '2026-12-13')).toBe('proofpath-MSc-Research-in-Ecology-summary-2026-12-13.csv');
  });
});
