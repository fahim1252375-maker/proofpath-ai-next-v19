import { Router } from 'express';
import { requireAdmin, requireAuth } from '../../auth.js';
import { asyncRoute } from '../../lib.js';
import { buildCompletionSnapshot, type CompletionSummary } from './snapshot.js';
import { offlineSummary } from './summary.js';
import { emailProviderState } from '../auth/email.js';
import { getAiProviderStatus } from '../copilot/provider.js';

const router = Router();
router.use(requireAuth, requireAdmin);
router.get('/', asyncRoute(async (_req, res) => {
  const summary = offlineSummary as CompletionSummary;
  const email = emailProviderState();
  const ai = getAiProviderStatus();
  res.json(buildCompletionSnapshot(summary, {
    email: email.configured,
    ai: ai.configured,
    ocr: Boolean(process.env.OCR_API_KEY),
  }));
}));

export default router;
