import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(new URL('../db/migrations/0035_persistent_ingestion_staging.sql', import.meta.url), 'utf8');

describe('migration 0035 persistent ingestion staging safety review', () => {
  it('creates review-first, idempotent persistence tables', () => {
    expect(migration).toContain('CREATE TABLE IF NOT EXISTS ingestion_batches');
    expect(migration).toContain('idempotency_key text NOT NULL UNIQUE');
    expect(migration).toContain("status text NOT NULL DEFAULT 'review_required'");
    expect(migration).toContain('CREATE TABLE IF NOT EXISTS ingestion_source_artifacts');
    expect(migration).toContain('CREATE TABLE IF NOT EXISTS ingestion_records');
    expect(migration).toContain('CREATE TABLE IF NOT EXISTS ingestion_lineage');
    expect(migration).toContain('CREATE TABLE IF NOT EXISTS ingestion_quality_findings');
  });

  it('contains no destructive database statements or automatic publication', () => {
    expect(migration).not.toMatch(/\bDROP\s+(TABLE|DATABASE|SCHEMA)\b/i);
    expect(migration).not.toMatch(/INSERT\s+INTO\s+(universities|academic_programs|scholarships)\b/i);
    expect(migration).toContain("'published'");
  });
});
