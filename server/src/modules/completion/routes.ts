import { Router } from 'express';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { requireAdmin, requireAuth } from '../../auth.js';
import { asyncRoute } from '../../lib.js';
import { buildCompletionSnapshot, type CompletionSummary } from './snapshot.js';
import { emailProviderState } from '../auth/email.js';
import { getAiProviderStatus } from '../copilot/provider.js';

const router = Router();
router.use(requireAuth, requireAdmin);
const summaryPath = path.resolve(process.cwd(), 'docs/SLICE_6_15_MASTER_SUMMARY.json');

router.get('/', asyncRoute(async (_req, res) => {
  const summary = JSON.parse(await readFile(summaryPath, 'utf8')) as CompletionSummary;
  const email = emailProviderState();
  const ai = getAiProviderStatus();
  res.json(buildCompletionSnapshot(summary, {
    email: email.configured,
    ai: ai.configured,
    ocr: Boolean(process.env.OCR_API_KEY),
  }));
}));

export default router;
