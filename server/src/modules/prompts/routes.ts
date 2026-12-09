import { Router } from 'express';
import { promptInventoryForPublic } from './registry.js';

const router = Router();

/** Public, sanitized architecture metadata for judges; never returns secrets or private records. */
router.get('/', (_req, res) => {
  const prompts = promptInventoryForPublic();
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.json({ schema: 'proofpath.prompt-library.v1', prompts, counts: prompts.reduce<Record<string, number>>((counts, prompt) => { counts[prompt.status] = (counts[prompt.status] ?? 0) + 1; return counts; }, {}) });
});

export default router;
