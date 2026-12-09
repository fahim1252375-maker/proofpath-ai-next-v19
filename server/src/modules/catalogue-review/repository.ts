import { query } from '../../lib.js';
import type { DecisionRecord, DecisionRepository, ReferenceType } from './ledger.js';

export const databaseDecisionRepository: DecisionRepository = {
  async latest(referenceType, referenceId) {
    const rows = await query<DecisionRecord>`SELECT id AS decision_id,reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,created_at,supersedes_decision_id,audit_metadata FROM reviewer_decision_ledger WHERE reference_type=${referenceType} AND reference_id=${referenceId} ORDER BY created_at DESC LIMIT 1`;
    return rows[0] ?? null;
  },
  async find(decisionId) {
    const rows = await query<DecisionRecord>`SELECT id AS decision_id,reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,created_at,supersedes_decision_id,audit_metadata FROM reviewer_decision_ledger WHERE id=${decisionId}`;
    return rows[0] ?? null;
  },
  async list(referenceType: ReferenceType, referenceId: string) {
    return query<DecisionRecord>`SELECT id AS decision_id,reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,created_at,supersedes_decision_id,audit_metadata FROM reviewer_decision_ledger WHERE reference_type=${referenceType} AND reference_id=${referenceId} ORDER BY created_at ASC`;
  },
  async append(input) {
    const rows = await query<DecisionRecord>`INSERT INTO reviewer_decision_ledger(reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,supersedes_decision_id,audit_metadata) VALUES(${input.reference_type},${input.reference_id},${input.entity_id},${input.reviewer_id},${input.decision_type},${input.rationale},${input.evidence_sha256},${input.supersedes_decision_id},${JSON.stringify(input.audit_metadata)}::jsonb) RETURNING id AS decision_id,reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,created_at,supersedes_decision_id,audit_metadata`;
    const decision = rows[0];
    await query`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${input.reviewer_id},'catalogue.reviewer_decision','reviewer_decision',${decision.decision_id},${JSON.stringify({ referenceType: input.reference_type, referenceId: input.reference_id, entityId: input.entity_id, decisionType: input.decision_type, evidenceSha256: input.evidence_sha256, supersedesDecisionId: input.supersedes_decision_id, ...input.audit_metadata })}::jsonb)`;
    return decision;
  },
};
