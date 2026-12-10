import { Router } from 'express';
import { requireAdmin, requireAuth } from '../../auth.js';
import { asyncRoute } from '../../lib.js';
import { buildResearchImportPlan, loadResearchReviewPacket } from './packet.js';

const router = Router();
router.use(requireAuth, requireAdmin);

router.get('/packet', asyncRoute(async (_req, res) => {
  res.json(await loadResearchReviewPacket());
}));

router.get('/import-plan', asyncRoute(async (_req, res) => {
  const packet = await loadResearchReviewPacket();
  res.json(buildResearchImportPlan(packet));
}));

export default router;
