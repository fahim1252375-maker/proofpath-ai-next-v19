import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app = createApp();
const stamp = Date.now();
const titlePrefix = `PP_TEST pagination ${stamp}`;
const opportunityIds: string[] = [];

beforeAll(async () => {
  await pool.query('SELECT 1');
  for (let index = 1; index <= 23; index += 1) {
    const title = `${titlePrefix} ${String(index).padStart(2, '0')}`;
    const inserted = await pool.query(
      "INSERT INTO opportunities(title,summary,category,country_code,degree_level,subject,status,verification_status,deadline,published_at) VALUES($1,'Synthetic pagination fixture','Scholarships','GB','Bachelor','Engineering','published','reviewed',current_date+30,now()) RETURNING id",
      [title],
    );
    const id = String(inserted.rows[0].id);
    opportunityIds.push(id);
    if (index === 1) {
      await pool.query("INSERT INTO opportunity_sources(opportunity_id,url,title,source_type,checked_at) VALUES($1,'https://example.invalid/synthetic-pagination-source','Synthetic local source','official',now())", [id]);
    }
  }
  const hidden = await pool.query(
    "INSERT INTO opportunities(title,summary,category,country_code,degree_level,subject,status,verification_status) VALUES($1,'Synthetic hidden fixture','Scholarships','GB','Bachelor','Engineering','draft','unverified') RETURNING id",
    [`${titlePrefix} hidden`],
  );
  opportunityIds.push(String(hidden.rows[0].id));
});

afterAll(async () => {
  if (opportunityIds.length) await pool.query('DELETE FROM opportunities WHERE id=ANY($1::uuid[])', [opportunityIds]);
  await closeDatabase();
});

describe('opportunity explorer pagination', () => {
  it('returns stable pages and total counts after applying published-record filters', async () => {
    const query = new URLSearchParams({ q: titlePrefix, category: 'Scholarships', country: 'GB', degree: 'Bachelor', subject: 'Engineering', sort: 'title' });
    const firstPage = await request(app).get(`/api/opportunities?${query}&page=1`);
    expect(firstPage.status, JSON.stringify(firstPage.body)).toBe(200);
    expect(firstPage.body.pagination).toEqual({ page: 1, pageSize: 20, total: 23, pages: 2 });
    expect(firstPage.body.opportunities).toHaveLength(20);
    expect(firstPage.body.opportunities[0].title).toBe(`${titlePrefix} 01`);
    expect(firstPage.body.opportunities[0].source_checked_at).toBeTruthy();

    const secondPage = await request(app).get(`/api/opportunities?${query}&page=2`);
    expect(secondPage.status, JSON.stringify(secondPage.body)).toBe(200);
    expect(secondPage.body.pagination).toMatchObject({ page: 2, total: 23, pages: 2 });
    expect(secondPage.body.opportunities).toHaveLength(3);
    const firstIds = new Set<string>(firstPage.body.opportunities.map((row: { id: string }) => row.id));
    expect(secondPage.body.opportunities.every((row: { id: string }) => !firstIds.has(row.id))).toBe(true);

    const beyondEnd = await request(app).get(`/api/opportunities?${query}&page=3`);
    expect(beyondEnd.body.pagination).toMatchObject({ page: 3, total: 23, pages: 2 });
    expect(beyondEnd.body.opportunities).toEqual([]);
  });
});
