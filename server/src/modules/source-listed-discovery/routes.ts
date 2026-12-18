import { createHash } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../../db/index.js';
import { requireAdmin, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, notFound } from '../../lib.js';

const router = Router();
const adminRouter = Router();
const entityTypes = ['university', 'programme', 'scholarship'] as const;
const hex256 = z.string().regex(/^[a-f0-9]{64}$/);
const recordSchema = z.object({
  recordKey: z.string().trim().min(2).max(240),
  type: z.enum(entityTypes),
  name: z.string().trim().min(2).max(300),
  countryCode: z.string().regex(/^[A-Z]{2}$/).nullable(),
  institutionName: z.string().trim().max(240).nullable(),
  degreeLevel: z.string().trim().max(100).nullable(),
  subject: z.string().trim().max(160).nullable(),
  city: z.string().trim().max(160).nullable(),
  region: z.string().trim().max(160).nullable(),
  sourceUrl: z.string().url().max(2048),
  sourcePublisher: z.string().trim().min(2).max(240),
  sourceRetrievedAt: z.string().date(),
  sourceSha256: hex256,
  relatedUniversityKey: z.string().trim().min(2).max(240).nullable(),
  sourceListed: z.literal(true),
  independentlyVerified: z.literal(false),
}).strict();
const manifestSchema = z.object({
  releaseKey: z.string().regex(/^[a-z0-9][a-z0-9-]{2,100}$/),
  releaseState: z.literal('prepared_pending_owner_approval'),
  preparedAt: z.string().date(),
  sourcePackageDate: z.string().date(),
  contentSha256: hex256,
  counts: z.object({ universities: z.number().int().nonnegative(), programmes: z.number().int().nonnegative(), scholarships: z.number().int().nonnegative(), total: z.number().int().nonnegative() }).strict(),
  labels: z.record(z.string(), z.string()),
  fieldPolicy: z.string().min(10).max(2000),
  selectionPolicy: z.record(z.string(), z.string()),
  exclusions: z.record(z.string(), z.number().int().nonnegative()),
  sourcePublishers: z.array(z.string().min(2)).max(20),
  publication: z.string().min(10).max(1000),
  verifiedCatalogue: z.string().min(10).max(1000),
}).strict();
const importSchema = z.object({ manifestText: z.string().min(2).max(40_000), recordsText: z.string().min(2).max(1_500_000) }).strict();
const publishedStatus = { sourceListed: true, verified: false, statusLabel: 'Source-listed', verificationLabel: 'Not independently verified' } as const;

function conflict(message: string, code: string) {
  return Object.assign(new Error(message), { status: 409, code });
}

function officialSourceUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const allowed = ['ugc.gov.bd', 'ope.ed.gov', 'you.ubc.ca', 'cambridgetrust.org'];
    return url.protocol === 'https:' && !url.username && !url.password
      && allowed.some(domain => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

function sha256(value: string) {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function parseRelease(manifestText: string, recordsText: string) {
  const manifestHash = sha256(manifestText);
  const contentHash = sha256(recordsText);
  let rawManifest: unknown;
  let rawRecords: unknown;
  try {
    rawManifest = JSON.parse(manifestText);
    rawRecords = JSON.parse(recordsText);
  } catch {
    throw badRequest('The release manifest or records JSON is invalid.');
  }
  const manifestResult = manifestSchema.safeParse(rawManifest);
  const recordsResult = z.array(recordSchema).min(1).max(1000).safeParse(rawRecords);
  if (!manifestResult.success || !recordsResult.success) throw badRequest('The package contains unsupported fields or invalid source-listed records.');
  const manifest = manifestResult.data;
  const records = recordsResult.data;
  if (manifest.contentSha256 !== contentHash) throw badRequest('The records SHA-256 does not match the release manifest.');
  if (manifest.counts.total !== records.length
    || manifest.counts.total !== manifest.counts.universities + manifest.counts.programmes + manifest.counts.scholarships) {
    throw badRequest('The release manifest counts do not match the supplied records.');
  }
  const counts = {
    universities: records.filter(record => record.type === 'university').length,
    programmes: records.filter(record => record.type === 'programme').length,
    scholarships: records.filter(record => record.type === 'scholarship').length,
  };
  if (counts.universities !== manifest.counts.universities || counts.programmes !== manifest.counts.programmes || counts.scholarships !== manifest.counts.scholarships) {
    throw badRequest('The per-catalogue record counts do not match the release manifest.');
  }
  const seen = new Set<string>();
  const universityKeys = new Set(records.filter(record => record.type === 'university').map(record => record.recordKey));
  for (const record of records) {
    const identity = `${record.type}:${record.recordKey}`;
    if (seen.has(identity)) throw badRequest('The package contains duplicate record keys.');
    seen.add(identity);
    if (!officialSourceUrl(record.sourceUrl)) throw badRequest(`Record ${record.recordKey} does not have an allowed public official source URL.`);
    if ((record.type === 'programme') !== (record.relatedUniversityKey !== null)) throw badRequest(`Record ${record.recordKey} has an invalid university relationship.`);
    if (record.relatedUniversityKey && !universityKeys.has(record.relatedUniversityKey)) throw badRequest(`Programme ${record.recordKey} references a university outside this release.`);
  }
  return { manifest, manifestHash, records };
}

function publicRecord(row: Record<string, unknown>) {
  return {
    id: row.id,
    recordKey: row.record_key,
    type: row.entity_type,
    name: row.display_name,
    countryCode: row.country_code || null,
    institutionName: row.institution_name,
    degreeLevel: row.degree_level,
    subject: row.subject,
    city: row.city,
    region: row.region,
    sourceUrl: row.source_url,
    sourcePublisher: row.source_publisher,
    sourceRetrievedAt: row.source_retrieved_at,
    sourceSha256: row.source_sha256,
    ...publishedStatus,
  };
}

async function getPublishedRelease() {
  const result = await pool.query(
    `SELECT id,release_key,manifest_sha256,content_sha256,counts,record_count,published_at
     FROM source_listed_discovery_releases WHERE state='published' ORDER BY published_at DESC LIMIT 1`,
  );
  return result.rows[0] ?? null;
}

router.get('/', asyncRoute(async (req, res) => {
  const release = await getPublishedRelease();
  const rawType = typeof req.query.type === 'string' ? req.query.type : '';
  if (rawType && !entityTypes.includes(rawType as typeof entityTypes[number])) throw badRequest('Choose universities, programmes, or scholarships.');
  const type = rawType || null;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
  const country = typeof req.query.country === 'string' && /^[A-Za-z]{2}$/.test(req.query.country) ? req.query.country.toUpperCase() : '';
  const degree = typeof req.query.degree === 'string' ? req.query.degree.trim().slice(0, 100) : '';
  const subject = typeof req.query.subject === 'string' ? req.query.subject.trim().slice(0, 160) : '';
  const institution = typeof req.query.institution === 'string' ? req.query.institution.trim().slice(0, 160) : '';
  const page = Math.max(1, Math.min(10_000, Math.floor(Number(req.query.page) || 1)));
  const pageSize = Math.max(1, Math.min(48, Math.floor(Number(req.query.pageSize) || 24)));
  const sort = ['institution', 'country'].includes(String(req.query.sort)) ? String(req.query.sort) : 'name';
  if (!release) {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ release: null, records: [], pagination: { page, pageSize, total: 0, totalPages: 0 } });
  }
  const values = [release.id, type, q || null, country || null, degree || null, subject || null, institution || null];
  const where = `release_id=$1 AND ($2::text IS NULL OR entity_type=$2)
    AND ($3::text IS NULL OR position(lower($3) in lower(concat_ws(' ',display_name,institution_name,country_code,city,region,degree_level,subject)))>0)
    AND ($4::text IS NULL OR country_code=$4)
    AND ($5::text IS NULL OR position(lower($5) in lower(coalesce(degree_level,'')))>0)
    AND ($6::text IS NULL OR position(lower($6) in lower(coalesce(subject,'')))>0)
    AND ($7::text IS NULL OR position(lower($7) in lower(coalesce(institution_name,display_name)))>0)`;
  const [rows, count] = await Promise.all([
    pool.query(
      `SELECT id,record_key,entity_type,display_name,country_code,institution_name,degree_level,subject,city,region,source_url,source_publisher,source_retrieved_at::text,source_sha256
       FROM source_listed_discovery_records WHERE ${where}
       ORDER BY ${sort === 'institution' ? "lower(coalesce(institution_name,display_name))" : sort === 'country' ? "lower(coalesce(country_code,'')),lower(display_name)" : 'lower(display_name)'},record_key
       LIMIT $8 OFFSET $9`,
      [...values, pageSize, (page - 1) * pageSize],
    ),
    pool.query(`SELECT count(*)::int AS total FROM source_listed_discovery_records WHERE ${where}`, values),
  ]);
  const total = Number(count.rows[0]?.total ?? 0);
  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=30');
  res.json({
    release: { key: release.release_key, sha256: release.content_sha256, counts: release.counts, publishedAt: release.published_at },
    records: rows.rows.map(publicRecord),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });
}));

router.get('/:type/:recordKey', asyncRoute(async (req, res) => {
  const type = String(req.params.type);
  if (!entityTypes.includes(type as typeof entityTypes[number])) throw notFound('Source-listed record not found.');
  const release = await getPublishedRelease();
  if (!release) throw notFound('Source-listed record not found.');
  const result = await pool.query(
    `SELECT r.id,r.record_key,r.entity_type,r.display_name,r.country_code,r.institution_name,r.degree_level,r.subject,r.city,r.region,r.source_url,r.source_publisher,r.source_retrieved_at::text,r.source_sha256,
            parent.record_key AS parent_record_key,parent.display_name AS parent_display_name,parent.country_code AS parent_country_code
     FROM source_listed_discovery_records r
     LEFT JOIN source_listed_discovery_records parent ON parent.release_id=r.release_id AND parent.id=r.related_university_id AND parent.entity_type='university'
     WHERE r.release_id=$1 AND r.entity_type=$2 AND r.record_key=$3`,
    [release.id, type, req.params.recordKey],
  );
  if (!result.rowCount) throw notFound('Source-listed record not found.');
  const row = result.rows[0] as Record<string, unknown>;
  const parent = row.parent_record_key ? {
    recordKey: row.parent_record_key,
    name: row.parent_display_name,
    countryCode: row.parent_country_code,
    type: 'university',
    sourceListed: true,
    verified: false,
  } : null;
  const relatedProgrammes = type === 'university'
    ? await pool.query(
      `SELECT programme.record_key,programme.display_name,programme.degree_level
       FROM source_listed_discovery_records university
       JOIN source_listed_discovery_records programme ON programme.release_id=university.release_id AND programme.related_university_id=university.id AND programme.entity_type='programme'
       WHERE university.release_id=$1 AND university.id=$2 ORDER BY lower(programme.display_name)`,
      [release.id, row.id],
    )
    : null;
  const item = publicRecord(row);
  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=30');
  res.json({ release: { key: release.release_key, sha256: release.content_sha256, publishedAt: release.published_at }, record: item, relatedUniversity: parent, relatedProgrammes: relatedProgrammes?.rows ?? [] });
}));

adminRouter.use(requireAdmin);
adminRouter.get('/releases', asyncRoute(async (_req, res) => {
  const releases = await pool.query(
    `SELECT id,release_key,manifest_sha256,content_sha256,state,counts,record_count,manifest,prepared_at,published_at,published_by
     FROM source_listed_discovery_releases ORDER BY prepared_at DESC LIMIT 20`,
  );
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ releases: releases.rows });
}));

adminRouter.get('/releases/:releaseKey/records', asyncRoute(async (req, res) => {
  const releaseResult = await pool.query('SELECT id,release_key,state,manifest_sha256,content_sha256,counts,record_count,manifest FROM source_listed_discovery_releases WHERE release_key=$1', [req.params.releaseKey]);
  if (!releaseResult.rowCount) throw notFound('Source-listed release not found.');
  const release = releaseResult.rows[0];
  const page = Math.max(1, Math.min(10_000, Math.floor(Number(req.query.page) || 1)));
  const pageSize = Math.max(1, Math.min(100, Math.floor(Number(req.query.pageSize) || 50)));
  const type = typeof req.query.type === 'string' && entityTypes.includes(req.query.type as typeof entityTypes[number]) ? req.query.type : null;
  const [records, count] = await Promise.all([
    pool.query(
      `SELECT r.record_key,r.entity_type,r.display_name,r.country_code,r.institution_name,r.degree_level,r.subject,r.city,r.region,r.source_url,r.source_publisher,r.source_retrieved_at::text,r.source_sha256,parent.record_key AS related_university_key
       FROM source_listed_discovery_records r LEFT JOIN source_listed_discovery_records parent ON parent.release_id=r.release_id AND parent.id=r.related_university_id
       WHERE r.release_id=$1 AND ($2::text IS NULL OR r.entity_type=$2)
       ORDER BY r.entity_type,lower(r.display_name),r.record_key LIMIT $3 OFFSET $4`,
      [release.id, type, pageSize, (page - 1) * pageSize],
    ),
    pool.query('SELECT count(*)::int AS total FROM source_listed_discovery_records WHERE release_id=$1 AND ($2::text IS NULL OR entity_type=$2)', [release.id, type]),
  ]);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ release, records: records.rows.map(row => ({ ...row, sourceListed: true, independentlyVerified: false })), pagination: { page, pageSize, total: Number(count.rows[0]?.total ?? 0), totalPages: Math.ceil(Number(count.rows[0]?.total ?? 0) / pageSize) } });
}));

adminRouter.post('/imports', requireCsrf, asyncRoute(async (req, res) => {
  const parsedBody = importSchema.safeParse(req.body);
  if (!parsedBody.success) throw badRequest('Upload the release manifest and records JSON.');
  const { manifest, manifestHash, records } = parseRelease(parsedBody.data.manifestText, parsedBody.data.recordsText);
  const client = await pool.connect();
  let inTransaction = false;
  try {
    await client.query('BEGIN');
    inTransaction = true;
    const releaseInserted = await client.query(
      `INSERT INTO source_listed_discovery_releases(release_key,manifest_sha256,content_sha256,state,manifest,counts,record_count,prepared_by)
       VALUES($1,$2,$3,'prepared',$4::jsonb,$5::jsonb,$6,$7) ON CONFLICT(release_key) DO NOTHING RETURNING id`,
      [manifest.releaseKey, manifestHash, manifest.contentSha256, JSON.stringify(manifest), JSON.stringify(manifest.counts), records.length, req.user!.id],
    );
    const releaseResult = await client.query('SELECT id,manifest_sha256,content_sha256,state,record_count FROM source_listed_discovery_releases WHERE release_key=$1 FOR UPDATE', [manifest.releaseKey]);
    const release = releaseResult.rows[0];
    if (!release || release.manifest_sha256.trim() !== manifestHash || release.content_sha256.trim() !== manifest.contentSha256 || Number(release.record_count) !== records.length) {
      throw conflict('This release key already exists with different content. Use a new immutable release key; existing records were not changed.', 'SOURCE_LISTED_RELEASE_IMMUTABLE');
    }
    if (release.state === 'withdrawn') throw conflict('A withdrawn release cannot be re-imported.', 'SOURCE_LISTED_RELEASE_WITHDRAWN');

    const ordered = [...records].sort((left, right) => (left.type === 'university' ? -1 : right.type === 'university' ? 1 : left.type.localeCompare(right.type)));
    for (const item of ordered) {
      await client.query(
        `INSERT INTO source_listed_discovery_records(release_id,record_key,entity_type,display_name,country_code,institution_name,degree_level,subject,city,region,source_url,source_publisher,source_retrieved_at,source_sha256,related_university_id,source_listed,independently_verified)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,
           CASE WHEN $15::text IS NULL THEN NULL ELSE (SELECT id FROM source_listed_discovery_records WHERE release_id=$1 AND entity_type='university' AND record_key=$15) END,
           true,false)
         ON CONFLICT(release_id,entity_type,record_key) DO NOTHING`,
        [release.id, item.recordKey, item.type, item.name, item.countryCode, item.institutionName, item.degreeLevel, item.subject, item.city, item.region, item.sourceUrl, item.sourcePublisher, item.sourceRetrievedAt, item.sourceSha256, item.relatedUniversityKey],
      );
    }
    const stored = await client.query(
      `SELECT r.record_key,r.entity_type,r.display_name,r.country_code,r.institution_name,r.degree_level,r.subject,r.city,r.region,r.source_url,r.source_publisher,r.source_retrieved_at::text,r.source_sha256,parent.record_key AS related_university_key,r.source_listed,r.independently_verified
       FROM source_listed_discovery_records r LEFT JOIN source_listed_discovery_records parent ON parent.release_id=r.release_id AND parent.id=r.related_university_id
       WHERE r.release_id=$1`,
      [release.id],
    );
    const byKey = new Map(stored.rows.map(row => [`${row.entity_type}:${row.record_key}`, row]));
    if (byKey.size !== records.length) throw conflict('Stored release record counts differ from the manifest; the transaction was rolled back.', 'SOURCE_LISTED_RECORD_COUNT_MISMATCH');
    for (const item of records) {
      const row = byKey.get(`${item.type}:${item.recordKey}`);
      const equal = row
        && row.display_name === item.name
        && (row.country_code ? String(row.country_code).trim() : null) === (item.countryCode ?? null)
        && row.institution_name === item.institutionName
        && row.degree_level === item.degreeLevel
        && row.subject === item.subject
        && row.city === item.city
        && row.region === item.region
        && row.source_url === item.sourceUrl
        && row.source_publisher === item.sourcePublisher
        && String(row.source_retrieved_at).slice(0, 10) === item.sourceRetrievedAt
        && row.source_sha256.trim() === item.sourceSha256
        && row.related_university_key === item.relatedUniversityKey
        && row.source_listed === true
        && row.independently_verified === false;
      if (!equal) throw conflict(`Stored source-listed record ${item.recordKey} differs from this immutable package; the transaction was rolled back.`, 'SOURCE_LISTED_RECORD_IMMUTABLE');
    }
    await client.query('COMMIT');
    inTransaction = false;
    res.status(200).json({ imported: true, created: Boolean(releaseInserted.rowCount), state: release.state, releaseKey: manifest.releaseKey, manifestSha256: manifestHash, counts: manifest.counts, recordCount: records.length, publiclyVisible: release.state === 'published' });
  } catch (error) {
    if (inTransaction) await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

adminRouter.post('/releases/:releaseKey/publish', requireCsrf, asyncRoute(async (req, res) => {
  const parsed = z.object({ manifestSha256: hex256, confirmationText: z.literal('PUBLISH SOURCE-LISTED DISCOVERY') }).strict().safeParse(req.body);
  if (!parsed.success) throw badRequest('Review the exact manifest SHA-256 and enter the source-listed publication confirmation.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const releaseResult = await client.query('SELECT id,manifest_sha256,content_sha256,counts,record_count,state FROM source_listed_discovery_releases WHERE release_key=$1 FOR UPDATE', [req.params.releaseKey]);
    if (!releaseResult.rowCount) throw notFound('Source-listed release not found.');
    const release = releaseResult.rows[0];
    if (release.state !== 'prepared') throw conflict('Only a prepared release can be published.', 'SOURCE_LISTED_RELEASE_NOT_PREPARED');
    if (release.manifest_sha256.trim() !== parsed.data.manifestSha256) throw conflict('The reviewed manifest does not match the prepared release.', 'SOURCE_LISTED_MANIFEST_MISMATCH');
    const validation = await client.query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE entity_type='university')::int AS universities,
              count(*) FILTER (WHERE entity_type='programme')::int AS programmes,
              count(*) FILTER (WHERE entity_type='scholarship')::int AS scholarships,
              count(*) FILTER (WHERE independently_verified)::int AS independently_verified,
              count(*) FILTER (WHERE NOT source_listed)::int AS not_source_listed,
              count(*) FILTER (WHERE entity_type='programme' AND related_university_id IS NULL)::int AS missing_parent
       FROM source_listed_discovery_records WHERE release_id=$1`,
      [release.id],
    );
    const actual = validation.rows[0];
    if (Number(actual.total) !== Number(release.record_count)
      || Number(actual.universities) !== Number(release.counts.universities)
      || Number(actual.programmes) !== Number(release.counts.programmes)
      || Number(actual.scholarships) !== Number(release.counts.scholarships)
      || Number(actual.independently_verified) !== 0
      || Number(actual.not_source_listed) !== 0
      || Number(actual.missing_parent) !== 0) {
      throw conflict('Prepared data failed count, status, or programme relationship checks.', 'SOURCE_LISTED_RELEASE_VALIDATION_FAILED');
    }
    const updated = await client.query(
      `UPDATE source_listed_discovery_releases SET state='published',published_at=now(),published_by=$2 WHERE id=$1 AND state='prepared' RETURNING id,release_key,manifest_sha256,content_sha256,counts,record_count,published_at`,
      [release.id, req.user!.id],
    );
    await client.query(
      `INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'source_listed_discovery.release_published','source_listed_discovery_release',$2,$3::jsonb)`,
      [req.user!.id, release.id, JSON.stringify({ releaseKey: releaseResult.rows[0].release_key, manifestSha256: release.manifest_sha256.trim(), contentSha256: release.content_sha256.trim(), counts: release.counts, recordCount: release.record_count, humanConfirmation: true })],
    );
    await client.query('COMMIT');
    res.json({ published: true, release: updated.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}));

adminRouter.post('/releases/:releaseKey/withdraw', requireCsrf, asyncRoute(async (req, res) => {
  const parsed = z.object({ manifestSha256: hex256, confirmationText: z.literal('WITHDRAW SOURCE-LISTED DISCOVERY') }).strict().safeParse(req.body);
  if (!parsed.success) throw badRequest('Provide the exact release manifest SHA-256 and withdrawal confirmation.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query('SELECT id,manifest_sha256,state FROM source_listed_discovery_releases WHERE release_key=$1 FOR UPDATE', [req.params.releaseKey]);
    if (!result.rowCount) throw notFound('Source-listed release not found.');
    const release = result.rows[0];
    if (release.state !== 'published' || release.manifest_sha256.trim() !== parsed.data.manifestSha256) throw conflict('The published release does not match the supplied manifest.', 'SOURCE_LISTED_RELEASE_MISMATCH');
    await client.query("UPDATE source_listed_discovery_releases SET state='withdrawn',withdrawn_at=now() WHERE id=$1", [release.id]);
    await client.query(
      `INSERT INTO audit_events(actor_id,action,target_type,target_id,metadata) VALUES($1,'source_listed_discovery.release_withdrawn','source_listed_discovery_release',$2,$3::jsonb)`,
      [req.user!.id, release.id, JSON.stringify({ manifestSha256: release.manifest_sha256.trim(), humanConfirmation: true })],
    );
    await client.query('COMMIT');
    res.json({ withdrawn: true, publicVisibility: 'removed' });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}));

export { adminRouter as adminSourceListedDiscoveryRouter };
export default router;
