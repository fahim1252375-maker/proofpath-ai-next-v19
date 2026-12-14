export type ApplicationSummaryOffer = {
  tuitionAmount?: number | null;
  tuitionCurrency?: string | null;
  livingCostAmount?: number | null;
  livingCostCurrency?: string | null;
  scholarshipAmount?: number | null;
  scholarshipCurrency?: string | null;
  depositAmount?: number | null;
  depositCurrency?: string | null;
  comparisonPeriod?: string | null;
  acceptanceDeadline?: string | null;
  conditions?: string | null;
  decisionNotes?: string | null;
  sourceTitle?: string | null;
  sourceUrl?: string | null;
  checkedAt?: string | null;
};

export type ApplicationSummary = {
  application: {
    opportunity_title: string;
    organization_name: string | null;
    status: string;
    country_code: string | null;
    programme_name: string | null;
    intake: string | null;
    application_deadline: string | null;
    opportunity_deadline: string | null;
    portal_url: string | null;
    notes: string;
    updated_at: string;
    deposit_status?: string | null;
    deposit_due_date?: string | null;
    deposit_paid_at?: string | null;
    deposit_notes?: string | null;
    deposit_evidence_title?: string | null;
    deposit_evidence_url?: string | null;
    offer_details?: ApplicationSummaryOffer | null;
  };
  tasks: Array<{ title: string; due_at: string | null; completed_at: string | null }>;
  documents: Array<{ file_name: string; required: boolean; submitted: boolean }>;
  events: Array<{
    event_type: string;
    from_status: string | null;
    to_status: string | null;
    notes: string;
    created_at: string;
    metadata?: {
      submitted_at?: string;
      evidence_source_title?: string;
      evidence_source_url?: string;
      independently_verified?: boolean;
    };
  }>;
};

function csvCell(value: unknown): string {
  const raw = String(value ?? '');
  const spreadsheetSafe = /^[\u0000-\u0020]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${spreadsheetSafe.replaceAll('"', '""')}"`;
}

function dateOnly(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : '';
}

export function buildApplicationSummaryCsv(summary: ApplicationSummary): string {
  const app = summary.application;
  const rows: unknown[][] = [
    ['Section', 'Field', 'Value', 'Status or limitation', 'Reference', 'Notes'],
    ['Summary', 'Institution', app.organization_name, '', '', 'From the saved opportunity record.'],
    ['Summary', 'Opportunity', app.opportunity_title, '', '', 'From the saved published opportunity record.'],
    ['Summary', 'Programme', app.programme_name, '', '', 'Student-entered application detail.'],
    ['Summary', 'Country', app.country_code, '', '', ''],
    ['Summary', 'Application status', app.status.replaceAll('_', ' '), 'Student planning status', '', 'A submitted status is recorded only after student confirmation.'],
    ['Summary', 'Intake', app.intake, 'Student-entered', '', ''],
    ['Summary', 'Application deadline', dateOnly(app.application_deadline), 'Saved application detail', '', ''],
    ['Summary', 'Opportunity deadline', dateOnly(app.opportunity_deadline), 'From the saved opportunity record', '', 'Recheck the linked official source before relying on this date.'],
    ['Summary', 'Application channel', app.portal_url, 'External channel', '', 'ProofPath does not submit an application through this link.'],
    ['Summary', 'Private notes', app.notes, 'Student-entered', '', ''],
    ['Summary', 'Last updated', app.updated_at, '', '', ''],
    ['Summary', 'Export scope', 'Application metadata, checklist status, tasks, events and offer notes', 'Private account export', '', 'Document contents and uploaded files are not included.'],
  ];

  const depositStatusLabels: Record<string, string> = {
    not_recorded: 'Not recorded',
    not_required: 'Not required · student recorded',
    pending: 'Pending',
    student_reported_paid: 'Student reported paid',
    waived: 'Waived · student recorded',
  };
  rows.push(
    ['Deposit', 'Status', depositStatusLabels[app.deposit_status ?? 'not_recorded'] ?? 'Not recorded', 'Student-entered; not independently verified', '', 'ProofPath does not initiate or verify payments.'],
    ['Deposit', 'Due date', dateOnly(app.deposit_due_date), 'Student-entered', '', 'Recheck the offer or institution source.'],
    ['Deposit', 'Student-reported payment date', dateOnly(app.deposit_paid_at), app.deposit_status === 'student_reported_paid' ? 'Student-reported; not independently verified' : '', '', 'A recorded date does not confirm that the institution received funds.'],
    ['Deposit', 'Private notes', app.deposit_notes, 'Student-entered', '', ''],
    ['Deposit', 'Evidence reference', app.deposit_evidence_title, 'Student-provided; not verified', app.deposit_evidence_url, 'Reference only; sensitive URL parameters are removed.'],
  );

  const offer = app.offer_details;
  if (offer) {
    const offerStatus = 'Student-entered; not independently verified';
    rows.push(
      ['Offer', 'Tuition', [offer.tuitionAmount, offer.tuitionCurrency].filter(value => value != null && value !== '').join(' '), offerStatus, '', ''],
      ['Offer', 'Living cost estimate', [offer.livingCostAmount, offer.livingCostCurrency].filter(value => value != null && value !== '').join(' '), offerStatus, '', ''],
      ['Offer', 'Scholarship', [offer.scholarshipAmount, offer.scholarshipCurrency].filter(value => value != null && value !== '').join(' '), offerStatus, '', 'Not a confirmed award.'],
      ['Offer', 'Deposit', [offer.depositAmount, offer.depositCurrency].filter(value => value != null && value !== '').join(' '), offerStatus, '', ''],
      ['Offer', 'Comparison period', offer.comparisonPeriod, offerStatus, '', ''],
      ['Offer', 'Acceptance deadline', dateOnly(offer.acceptanceDeadline), offerStatus, '', ''],
      ['Offer', 'Conditions', offer.conditions, offerStatus, '', ''],
      ['Offer', 'Decision notes', offer.decisionNotes, 'Private student notes', '', ''],
      ['Offer', 'Source', offer.sourceTitle, offerStatus, offer.sourceUrl, offer.checkedAt ? `Student recorded check date: ${dateOnly(offer.checkedAt)}` : 'Check date not recorded.'],
    );
  }

  rows.push(...summary.documents.map(document => [
    'Document checklist', document.file_name, '', document.required ? 'Required' : 'Optional', '', document.submitted ? 'Marked submitted by the student; file contents are excluded.' : 'Not marked submitted; file contents are excluded.',
  ]));
  rows.push(...summary.tasks.map(task => [
    'Task', task.title, dateOnly(task.due_at), task.completed_at ? 'Completed' : 'Open', '', task.completed_at ? `Completed at ${task.completed_at}` : 'Due date is blank when not recorded.',
  ]));
  rows.push(...summary.events.map(event => {
    const submission = event.event_type === 'application.external_submission_recorded';
    const metadata = event.metadata;
    return [
      'Timeline', event.event_type.replaceAll('.', ' ').replaceAll('_', ' '), event.created_at,
      submission ? 'Student-confirmed external submission; not independently verified' : [event.from_status, event.to_status].filter(Boolean).join(' → '),
      submission ? metadata?.evidence_source_url : '',
      submission
        ? [metadata?.submitted_at ? `Submitted ${metadata.submitted_at}` : '', metadata?.evidence_source_title ?? '', 'ProofPath did not submit or verify it.'].filter(Boolean).join(' · ')
        : event.notes,
    ];
  }));

  return `${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

export function applicationSummaryFilename(title: string, date = new Date().toISOString().slice(0, 10)): string {
  const safeTitle = title.normalize('NFKD').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'application';
  return `proofpath-${safeTitle}-summary-${date}.csv`;
}
