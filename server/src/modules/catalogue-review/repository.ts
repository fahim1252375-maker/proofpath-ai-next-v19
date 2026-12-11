import { sql } from 'drizzle-orm';
import { db } from '../../../db/index.js';
import { query } from '../../lib.js';
import type { DecisionRecord, DecisionRepository, ReferenceType } from './ledger.js';

const conflict = (message: string) => Object.assign(new Error(message), { status: 409, code: 'REVIEW_DECISION_CONFLICT' });

export const databaseDecisionRepository: DecisionRepository = {
  async latest(referenceType, referenceId) {
    const rows = await query<DecisionRecord>`SELECT id AS decision_id,reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,created_at,supersedes_decision_id,audit_metadata FROM reviewer_decision_ledger WHERE reference_type=${referenceType} AND reference_id=${referenceId} ORDER BY created_at DESC,id DESC LIMIT 1`;
    return rows[0] ?? null;
  },
  async find(decisionId) {
    const rows = await query<DecisionRecord>`SELECT id AS decision_id,reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,created_at,supersedes_decision_id,audit_metadata FROM reviewer_decision_ledger WHERE id=${decisionId}`;
    return rows[0] ?? null;
  },
  async list(referenceType: ReferenceType, referenceId: string) {
    return query<DecisionRecord>`SELECT id AS decision_id,reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,created_at,supersedes_decision_id,audit_metadata FROM reviewer_decision_ledger WHERE reference_type=${referenceType} AND reference_id=${referenceId} ORDER BY created_at ASC,id ASC`;
  },
  async append(input) {
    return db.transaction(async (tx) => {
      const lockKey = `${input.reference_type}:${input.reference_id}`;
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey},0))`);
      const latestResult = await tx.execute(sql`SELECT id AS decision_id FROM reviewer_decision_ledger WHERE reference_type=${input.reference_type} AND reference_id=${input.reference_id} ORDER BY created_at DESC,id DESC LIMIT 1`);
      const latestId = latestResult.rows[0]?.decision_id ? String(latestResult.rows[0].decision_id) : null;
      if (!input.supersedes_decision_id && latestId) throw conflict('A decision already exists; submit a superseding decision to correct it.');
      if (input.supersedes_decision_id && latestId !== input.supersedes_decision_id) throw conflict('Decision history changed; refresh before submitting a correction.');
      const inserted = await tx.execute(sql`INSERT INTO reviewer_decision_ledger(reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,supersedes_decision_id,audit_metadata) VALUES(${input.reference_type},${input.reference_id},${input.entity_id},${input.reviewer_id},${input.decision_type},${input.rationale},${input.evidence_sha256},${input.supersedes_decision_id},${JSON.stringify(input.audit_metadata)}::jsonb) RETURNING id AS decision_id,reference_type,reference_id,entity_id,reviewer_id,decision_type,rationale,evidence_sha256,created_at,supersedes_decision_id,audit_metadata`);
      const decision = inserted.rows[0] as DecisionRecord | undefined;
      if (!decision) throw new Error('Decision append returned no row.');
      const auditMetadata = {
        ...input.audit_metadata,
        referenceType: input.reference_type,
        referenceId: input.reference_id,
        entityId: input.entity_id,
        decisionType: input.decision_type,
        evidenceSha256: input.evidence_sha256,
        supersedesDecisionId: input.supersedes_decision_id,
      };
      await tx.execute(sql`INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES(${input.reviewer_id},'catalogue.reviewer_decision','reviewer_decision',${decision.decision_id},${JSON.stringify(auditMetadata)}::jsonb)`);
      return decision;
    });
  },
};
