import { Router } from 'express';
import { requireAdmin, requireAuth } from '../../auth.js';
import { asyncRoute } from '../../lib.js';
import { loadResearchReviewPacket } from './packet.js';

const router = Router();
router.use(requireAuth, requireAdmin);

router.get('/packet', asyncRoute(async (_req, res) => {
  res.json(await loadResearchReviewPacket());
}));

export default router;
