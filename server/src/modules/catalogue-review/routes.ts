import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { requireAdmin, requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest } from '../../lib.js';
import { databaseDecisionRepository } from './repository.js';
import { authenticatedAdminId, decisionLedgerEnabled, decisionRequestSchema, recordDecision } from './ledger.js';
import { loadTrustedManifest } from './manifest.js';

const router = Router();
router.use(requireAuth, requireAdmin);
const packageRoot = path.resolve(process.cwd(), 'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207');
const decisionLimit = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => req.user?.id ?? 'anonymous', message: { error: { code: 'REVIEW_DECISION_RATE_LIMITED', message: 'Too many reviewer decisions. Please try again shortly.' } } });
const ledgerUnavailable = (code: string, message: string) => Object.assign(new Error(message), { status: 503, code });

async function readJson<T>(name: string): Promise<T> {
  return JSON.parse(await readFile(path.join(packageRoot, name), 'utf8')) as T;
}

router.get('/workbench', asyncRoute(async (_req, res) => {
  const [inventory, queue, evidence, eligibility, scholarships, duplicates, decisions, policy, validation] = await Promise.all([
    readJson('reviewer_workbench_inventory.json'), readJson('reviewer_queue.json'), readJson('evidence_review_matrix.json'),
    readJson('eligibility_review_matrix.json'), readJson('scholarship_review_matrix.json'), readJson('duplicate_review_matrix.json'),
    readJson('reviewer_decision_template.json'), readJson('decision_policy.json'), readJson('validation_results.json')
  ]);
  res.json({
    dataset: {
      id: 'execution-slice-6.3-reviewer-workbench-20261207',
      label: 'Historical Slice 6.3 reviewer workbench',
      candidateCount: Number((inventory as { counts?: { candidates?: number } }).counts?.candidates ?? 12),
      v19Separate: true,
      note: 'This is the older 12-candidate pilot packet. It is not the V19 71-candidate inventory.'
    },
    inventory, queue, evidence, eligibility, scholarships, duplicates, decisions, policy, validation,
    persistence: { enabled: decisionLedgerEnabled(), reason: decisionLedgerEnabled() ? 'Persistent reviewer decisions are enabled only in an authorized environment.' : 'Offline read-only workbench; no reviewer decision is persisted while REVIEW_DECISION_LEDGER_ENABLED is disabled.' }
  });
}));

router.get('/decisions/:referenceType/:referenceId', asyncRoute(async (req, res) => {
  if (!decisionLedgerEnabled()) throw ledgerUnavailable('REVIEW_DECISION_LEDGER_DISABLED', 'Reviewer decision persistence is disabled in this environment.');
  const referenceType = String(req.params.referenceType); const referenceId = String(req.params.referenceId);
  if (referenceType !== 'claim' && referenceType !== 'duplicate') throw badRequest('Reference type must be claim or duplicate.');
  try {
    const decisions = await databaseDecisionRepository.list(referenceType, referenceId);
    res.json({ decisions, persistence: { enabled: true } });
  } catch {
    throw ledgerUnavailable('REVIEW_DECISION_SCHEMA_UNAVAILABLE', 'Reviewer decision storage is unavailable; no decision was recorded.');
  }
}));

router.post('/decisions', requireCsrf, decisionLimit, asyncRoute(async (req, res) => {
  if (!decisionLedgerEnabled()) throw ledgerUnavailable('REVIEW_DECISION_LEDGER_DISABLED', 'Reviewer decision persistence is disabled in this environment.');
  const parsed = decisionRequestSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide a valid decision reference, decision type, rationale, evidence hash and entity.');
  let manifest;
  try { manifest = await loadTrustedManifest(); } catch { throw ledgerUnavailable('REVIEW_DECISION_MANIFEST_UNAVAILABLE', 'Trusted evidence manifest is unavailable; no decision was recorded.'); }
  try {
    const decision = await recordDecision(databaseDecisionRepository, manifest, parsed.data, authenticatedAdminId(req.user));
    res.status(201).json({ decision, persistence: { enabled: true } });
  } catch (error) {
    const candidate = error as { status?: number; code?: string; message?: string };
    if (candidate.status) throw error;
    throw ledgerUnavailable('REVIEW_DECISION_SCHEMA_UNAVAILABLE', 'Reviewer decision storage is unavailable; no decision was recorded.');
  }
}));

export default router;
