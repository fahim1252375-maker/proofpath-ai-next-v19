import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

const app = createApp();
const builtIndexExists = existsSync(resolve(process.cwd(), 'dist/index.html'));

describe('production SPA fallback', () => {
  it.skipIf(!builtIndexExists)('serves the built app at the root and nested client routes', async () => {
    for (const route of ['/', '/app/admin/research-review']) {
      const response = await request(app).get(route);
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toMatch(/text\/html/);
      expect(response.text).toContain('<div id=\"root\"></div>');
    }
  });
});
