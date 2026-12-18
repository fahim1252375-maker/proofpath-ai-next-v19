import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

describe('offline data lifecycle summary route', () => {
  it('returns aggregate manifest evidence without database writes', async () => {
    process.env.DATABASE_URL ??= 'postgresql://synthetic:synthetic@127.0.0.1:1/synthetic';
    const { default: dataLifecycleRouter } = await import('../src/modules/data-lifecycle/routes.js');
    const app = express();
    app.use('/api/data-lifecycle', dataLifecycleRouter);
    const response = await request(app).get('/api/data-lifecycle/summary');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ schema: 'proofpath.data-lifecycle.summary.v1', database_written: false, import_performed: false, publication_performed: false });
    expect(response.body.metrics.parsedRowCount).toBeGreaterThan(0);
    expect(response.body).not.toHaveProperty('records');
  }, 30_000);
});
