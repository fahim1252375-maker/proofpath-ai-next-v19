export const reviewerDecisionValues = ['approve', 'reject', 'request_more_evidence', 'confirm_duplicate', 'reject_duplicate'] as const;
export type ReviewerDecision = typeof reviewerDecisionValues[number];

export function validateReviewerDecision(input: { decision?: string; reviewerId?: string; timestamp?: string; rationale?: string; reference?: string }) {
  const errors: string[] = [];
  if (!reviewerDecisionValues.includes(input.decision as ReviewerDecision)) errors.push('decision must be one of the allowed reviewer decisions');
  if (!input.reviewerId?.trim()) errors.push('reviewer identity is required');
  if (!input.timestamp || Number.isNaN(Date.parse(input.timestamp))) errors.push('decision timestamp is required');
  if (!input.rationale?.trim()) errors.push('rationale is required');
  if (!input.reference?.trim()) errors.push('claim or identity reference is required');
  return { valid: errors.length === 0, errors };
}

export function canBecomeImportReady(input: { materialClaimsSupported: boolean; validHashes: boolean; unresolvedConflicts: boolean; bangladeshSupported: boolean; reviewerApproved: boolean; currentCycleOpen: boolean }) {
  return input.materialClaimsSupported && input.validHashes && !input.unresolvedConflicts && input.bangladeshSupported && input.reviewerApproved && input.currentCycleOpen;
}

export function canPublish(input: { importReady: boolean; publicationAuthorized: boolean }) {
  return input.importReady && input.publicationAuthorized;
}

export function canVerifyEntity(input: { allRequiredClaimsApproved: boolean; validHashes: boolean; unresolvedDuplicates: boolean; bangladeshSupportedOrNotApplicable: boolean; currentCycleOpen: boolean }) {
  return input.allRequiredClaimsApproved && input.validHashes && !input.unresolvedDuplicates && input.bangladeshSupportedOrNotApplicable && input.currentCycleOpen;
}
