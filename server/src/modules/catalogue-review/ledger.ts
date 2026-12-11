import { z } from 'zod';

export const decisionTypes = ['APPROVE_CLAIM', 'REJECT_CLAIM', 'REQUEST_MORE_EVIDENCE', 'CONFIRM_DUPLICATE', 'REJECT_DUPLICATE'] as const;
export type DecisionType = typeof decisionTypes[number];
export type ReferenceType = 'claim' | 'duplicate';

export const decisionRequestSchema = z.object({
  referenceType: z.enum(['claim', 'duplicate']),
  referenceId: z.string().trim().min(1).max(180),
  entityId: z.string().trim().min(1).max(240),
  sourceId: z.string().trim().min(1).max(240),
  decisionType: z.enum(decisionTypes),
  rationale: z.string().trim().min(5).max(4000),
  evidenceSha256: z.string().regex(/^[0-9a-f]{64}$/),
  supersedesDecisionId: z.string().uuid().optional(),
  auditMetadata: z.record(z.string(), z.unknown()).default({}),
});
export type DecisionRequest = z.infer<typeof decisionRequestSchema>;

export type DecisionRecord = {
  decision_id: string;
  reference_type: ReferenceType;
  reference_id: string;
  entity_id: string;
  reviewer_id: string;
  decision_type: DecisionType;
  rationale: string;
  evidence_sha256: string;
  created_at: string;
  supersedes_decision_id: string | null;
  audit_metadata: Record<string, unknown>;
};

export type TrustedClaim = { claim_id: string; entity_id: string; source_id?: string; snapshot_sha256: string; conflict_status: string; field_name?: string };
export type TrustedDuplicate = { issue_id: string; canonical_entity_id: string; source_ids: string; unresolved_conflicts: string };
export type TrustedSource = { source_id: string; snapshot_sha256: string };
export type TrustedManifest = { claims: TrustedClaim[]; duplicates: TrustedDuplicate[]; sources: TrustedSource[] };

export interface DecisionRepository {
  latest(referenceType: ReferenceType, referenceId: string): Promise<DecisionRecord | null>;
  find(decisionId: string): Promise<DecisionRecord | null>;
  list(referenceType: ReferenceType, referenceId: string): Promise<DecisionRecord[]>;
  append(input: Omit<DecisionRecord, 'decision_id' | 'created_at'>): Promise<DecisionRecord>;
}

export function decisionLedgerEnabled(env: NodeJS.ProcessEnv = process.env) {
  return env.REVIEW_DECISION_LEDGER_ENABLED === 'true';
}

export function authenticatedAdminId(context: { id?: string; role?: string } | undefined) {
  if (!context?.id) throw Object.assign(new Error('Authentication required.'), { status: 401, code: 'AUTHENTICATION_REQUIRED' });
  if (context.role !== 'admin') throw Object.assign(new Error('Administrator role required.'), { status: 403, code: 'ADMIN_REQUIRED' });
  return context.id;
}

function conflict(message: string, code = 'REVIEW_DECISION_CONFLICT') {
  return Object.assign(new Error(message), { status: 409, code });
}

function badRequest(message: string) {
  return Object.assign(new Error(message), { status: 400, code: 'REVIEW_DECISION_INVALID' });
}

export function verifyTrustedReference(manifest: TrustedManifest, request: DecisionRequest) {
  if (request.referenceType === 'claim') {
    const claim = manifest.claims.find((item) => item.claim_id === request.referenceId);
    if (!claim || claim.entity_id !== request.entityId) throw badRequest('Claim reference or entity does not match the trusted evidence manifest.');
    if (!claim.source_id || claim.source_id !== request.sourceId) throw badRequest('Claim source reference does not match the trusted evidence manifest.');
    if (claim.snapshot_sha256 !== request.evidenceSha256) throw conflict('Evidence hash is stale or does not match the trusted claim snapshot.', 'STALE_EVIDENCE_HASH');
    if (request.decisionType === 'CONFIRM_DUPLICATE' || request.decisionType === 'REJECT_DUPLICATE') throw badRequest('Duplicate decisions require a duplicate relationship reference.');
    if (request.decisionType === 'APPROVE_CLAIM' && claim.conflict_status !== 'none') throw conflict('Conflicting or incomplete claim evidence cannot be approved.');
    return claim;
  }
  const duplicate = manifest.duplicates.find((item) => item.issue_id === request.referenceId);
  if (!duplicate || duplicate.canonical_entity_id !== request.entityId) throw badRequest('Duplicate relationship or entity does not match the trusted evidence manifest.');
  if (request.decisionType !== 'CONFIRM_DUPLICATE' && request.decisionType !== 'REJECT_DUPLICATE' && request.decisionType !== 'REQUEST_MORE_EVIDENCE') throw badRequest('Claim decisions require a claim reference.');
  if (/NUS_CONFLICT_QUARANTINED/i.test(duplicate.unresolved_conflicts) && request.decisionType !== 'REQUEST_MORE_EVIDENCE') throw conflict('The NUS conflict remains quarantined; relationship decisions are blocked until owner review.', 'NUS_CONFLICT_QUARANTINED');
  const sourceIds = duplicate.source_ids.split('|').filter(Boolean);
  if (!sourceIds.includes(request.sourceId)) throw badRequest('Duplicate source reference does not match the trusted evidence manifest.');
  if (!sourceIds.some((sourceId) => manifest.sources.some((source) => source.source_id === sourceId && source.snapshot_sha256 === request.evidenceSha256))) throw conflict('Evidence hash is not current for the duplicate relationship.', 'STALE_EVIDENCE_HASH');
  return duplicate;
}

export async function recordDecision(repository: DecisionRepository, manifest: TrustedManifest, request: DecisionRequest, authenticatedReviewerId: string) {
  if (!authenticatedReviewerId?.trim()) throw Object.assign(new Error('Authenticated reviewer identity is required.'), { status: 401, code: 'REVIEWER_IDENTITY_REQUIRED' });
  verifyTrustedReference(manifest, request);
  const latest = await repository.latest(request.referenceType, request.referenceId);
  if (request.supersedesDecisionId) {
    const previous = await repository.find(request.supersedesDecisionId);
    if (!previous || previous.reference_type !== request.referenceType || previous.reference_id !== request.referenceId) throw conflict('The superseded decision does not belong to this reference.');
    if (latest && latest.decision_id !== previous.decision_id) throw conflict('Decision history changed; refresh before submitting a correction.');
  } else if (latest) {
    throw conflict('A decision already exists; submit a superseding decision to correct it.');
  }
  return repository.append({ reference_type: request.referenceType, reference_id: request.referenceId, entity_id: request.entityId, decision_type: request.decisionType, rationale: request.rationale, evidence_sha256: request.evidenceSha256, audit_metadata: request.auditMetadata, reviewer_id: authenticatedReviewerId, supersedes_decision_id: request.supersedesDecisionId ?? null });
}
