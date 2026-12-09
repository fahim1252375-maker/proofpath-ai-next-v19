export const lifecycleStates = ['CANDIDATE', 'VERIFIED', 'IMPORT_READY', 'APPROVED', 'PUBLISHED'] as const;
export type LifecycleState = typeof lifecycleStates[number];

export type EvidenceState = 'supported' | 'not_applicable' | 'unknown' | 'conflict';
export type CycleState = 'open' | 'upcoming' | 'closed' | 'unknown' | 'not_applicable';

export type GateInput = {
  currentState?: LifecycleState;
  officialEvidenceCurrent: boolean;
  validSourceHashes: boolean;
  requiredClaimsVerified: boolean;
  namedReviewerDecision: boolean;
  duplicateRelationshipsResolved: boolean;
  materialConflictsResolved: boolean;
  bangladeshEvidence: EvidenceState;
  cycleStatus: CycleState;
  requiredFieldsComplete: boolean;
  humanApproval: boolean;
  publicationAuthorization: boolean;
  finalValidationPassed: boolean;
};

export type GateResult = {
  state: LifecycleState;
  allowed: boolean;
  reasons: string[];
};

export type GateEvaluation = {
  currentState: LifecycleState;
  gates: Record<Exclude<LifecycleState, 'CANDIDATE'>, GateResult>;
  highestAllowedState: LifecycleState;
  promotionBlocked: boolean;
};

const knownEvidence = (state: EvidenceState) => state === 'supported' || state === 'not_applicable';
const currentOrCandidate = (state: LifecycleState | undefined): LifecycleState => state ?? 'CANDIDATE';

function result(state: Exclude<LifecycleState, 'CANDIDATE'>, reasons: string[]): GateResult {
  return { state, allowed: reasons.length === 0, reasons };
}
/**
 * Deterministic catalogue lifecycle policy. This function is deliberately
 * side-effect free so the same evidence snapshot always produces the same
 * answer in the API, offline previews and tests.
 */
export function evaluateCatalogueGates(input: GateInput): GateEvaluation {
  const verifiedReasons: string[] = [];
  if (!input.officialEvidenceCurrent) verifiedReasons.push('Current official-source evidence is missing or stale.');
  if (!input.validSourceHashes) verifiedReasons.push('One or more source SHA-256 hashes are missing or invalid.');
  if (!input.requiredClaimsVerified) verifiedReasons.push('Required claims do not have named reviewer decisions.');
  if (!input.duplicateRelationshipsResolved) verifiedReasons.push('Historical duplicate relationships remain unresolved.');
  if (!input.materialConflictsResolved) verifiedReasons.push('Material identity or evidence conflicts remain unresolved.');

  const importReasons = [...verifiedReasons];
  if (!input.requiredFieldsComplete) importReasons.push('Material import fields are incomplete.');
  if (!knownEvidence(input.bangladeshEvidence)) importReasons.push('Bangladesh eligibility evidence is unknown or conflicting.');
  if (!['open', 'upcoming', 'not_applicable'].includes(input.cycleStatus)) importReasons.push('The opportunity cycle is closed or has no current-cycle evidence.');

  const approvedReasons = [...importReasons];
  if (!input.humanApproval) approvedReasons.push('Separate human approval has not been recorded.');

  const publishedReasons = [...approvedReasons];
  if (!input.publicationAuthorization) publishedReasons.push('Separate publication authorization has not been recorded.');
  if (!input.finalValidationPassed) publishedReasons.push('Final publication validation has not passed.');

  const gates = {
    VERIFIED: result('VERIFIED', verifiedReasons),
    IMPORT_READY: result('IMPORT_READY', importReasons),
    APPROVED: result('APPROVED', approvedReasons),
    PUBLISHED: result('PUBLISHED', publishedReasons),
  } satisfies Record<Exclude<LifecycleState, 'CANDIDATE'>, GateResult>;

  let highestAllowedState: LifecycleState = 'CANDIDATE';
  for (const state of ['VERIFIED', 'IMPORT_READY', 'APPROVED', 'PUBLISHED'] as const) {
    if (gates[state].allowed) highestAllowedState = state;
    else break;
  }
  return {
    currentState: currentOrCandidate(input.currentState),
    gates,
    highestAllowedState,
    promotionBlocked: highestAllowedState !== 'PUBLISHED',
  };
}

export function isValidLifecycleTransition(from: LifecycleState, to: LifecycleState): boolean {
  const fromIndex = lifecycleStates.indexOf(from);
  const toIndex = lifecycleStates.indexOf(to);
  return fromIndex >= 0 && toIndex === fromIndex + 1;
}
