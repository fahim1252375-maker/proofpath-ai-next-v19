export type DuplicateIssueReference = {
  canonical_entity_id?: string | null;
  candidate_id?: string | null;
  reviewer_decision?: string | null;
};

const resolvedDecisions = new Set(['CONFIRM_DUPLICATE', 'REJECT_DUPLICATE', 'resolved']);

/** Only duplicate issues that name this exact record may block its lifecycle gate. */
export function recordDuplicateIssuesResolved(issues: DuplicateIssueReference[], recordId: string, recordLabel: string): boolean {
  return issues
    .filter(issue => [issue.canonical_entity_id, issue.candidate_id].some(reference => reference === recordId || reference === recordLabel))
    .every(issue => resolvedDecisions.has(issue.reviewer_decision ?? ''));
}
