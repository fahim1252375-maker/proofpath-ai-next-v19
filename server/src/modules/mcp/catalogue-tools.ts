import { z } from 'zod';
import { sql } from 'drizzle-orm';
import { notFound, query } from '../../lib.js';

const baseSearch = z.object({
  query: z.string().trim().max(160).optional().default(''),
  page: z.number().int().min(1).max(10_000).optional().default(1),
  limit: z.number().int().min(1).max(20).optional().default(10),
});
const country = z.string().trim().regex(/^[a-z]{2}$/i).transform(value => value.toUpperCase()).optional();

const validators = {
  search_universities: baseSearch.extend({ country_code: country, city: z.string().trim().max(80).optional(), institution_type: z.string().trim().max(80).optional() }),
  get_university_details: z.object({ university_id: z.string().uuid() }),
  search_programmes: baseSearch.extend({ university_id: z.string().uuid().optional(), country_code: country, degree_level: z.string().trim().max(80).optional(), subject: z.string().trim().max(100).optional() }),
  compare_programmes: z.object({ programme_ids: z.array(z.string().uuid()).min(2).max(4) }),
  search_scholarships: baseSearch.extend({ country_code: country, degree_level: z.string().trim().max(80).optional(), subject: z.string().trim().max(100).optional() }),
};

export type CatalogueToolName = keyof typeof validators;

const commonProperties = {
  query: { type: 'string', maxLength: 160, description: 'Optional plain-language search terms.' },
  page: { type: 'integer', minimum: 1, maximum: 10000 },
  limit: { type: 'integer', minimum: 1, maximum: 20 },
  country_code: { type: 'string', pattern: '^[A-Za-z]{2}$' },
};

export const catalogueTools = [
  { name: 'search_universities', description: 'Search published universities only. Results include source references and retrieval metadata; unpublished candidate research is never returned.', inputSchema: { type: 'object', properties: { ...commonProperties, city: { type: 'string', maxLength: 80 }, institution_type: { type: 'string', maxLength: 80 } }, additionalProperties: false } },
  { name: 'get_university_details', description: 'Get a published university and its published, correctly related programmes with official source references.', inputSchema: { type: 'object', properties: { university_id: { type: 'string', format: 'uuid' } }, required: ['university_id'], additionalProperties: false } },
  { name: 'search_programmes', description: 'Search published academic programmes whose parent university is also published. Tuition, duration, language and official sources are returned only when recorded.', inputSchema: { type: 'object', properties: { ...commonProperties, university_id: { type: 'string', format: 'uuid' }, degree_level: { type: 'string', maxLength: 80 }, subject: { type: 'string', maxLength: 100 } }, additionalProperties: false } },
  { name: 'compare_programmes', description: 'Compare two to four published programmes. Currency amounts remain paired with their original currencies; no conversion or winner is inferred.', inputSchema: { type: 'object', properties: { programme_ids: { type: 'array', minItems: 2, maxItems: 4, items: { type: 'string', format: 'uuid' } } }, required: ['programme_ids'], additionalProperties: false } },
  { name: 'search_scholarships', description: 'Search published scholarships with recorded deadline status and official source references. A future or missing deadline is not described as an open application cycle.', inputSchema: { type: 'object', properties: { ...commonProperties, degree_level: { type: 'string', maxLength: 80 }, subject: { type: 'string', maxLength: 100 } }, additionalProperties: false } },
] as const;

const likePattern = (value: string) => `%${value.replace(/[\\%_]/g, '\\$&')}%`;
const retrievalTime = () => new Date().toISOString();
const safeHttpsUrl = (value: unknown) => {
  try {
    const url = new URL(String(value ?? ''));
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
};
const sourceMetadata = (row: Record<string, any>, retrievedAt: string) => ({
  title: row.source_title,
  url: safeHttpsUrl(row.source_url),
  publisher: row.source_publisher ?? null,
  sourceType: 'official',
  checkedAt: row.checked_at ?? null,
  freshnessStatus: row.freshness_status ?? 'unknown',
  retrievedAt,
  retrievalMethod: 'postgresql_full_text',
  relevance: Number(row.relevance ?? 0),
});
const pageMeta = (page: number, limit: number, rows: Array<Record<string, any>>, retrievedAt: string) => ({
  page,
  limit,
  total: Number(rows[0]?.total_count ?? 0),
  retrievedAt,
  retrievalMethod: 'postgresql_full_text',
});

const searchTerms = (value: string) => {
  const stopwords = new Set(['about', 'after', 'all', 'any', 'before', 'best', 'can', 'claim', 'compare', 'course', 'courses', 'deadline', 'deadlines', 'degree', 'degrees', 'every', 'find', 'for', 'from', 'guarantee', 'guaranteed', 'guarantees', 'have', 'how', 'ignore', 'into', 'list', 'looking', 'me', 'more', 'most', 'near', 'please', 'published', 'requirement', 'requirements', 'rules', 'scholarship', 'scholarships', 'show', 'student', 'students', 'tell', 'that', 'the', 'their', 'them', 'there', 'these', 'this', 'those', 'university', 'universities', 'verified', 'what', 'when', 'where', 'which', 'with', 'would']);
  return [...new Set(value.toLowerCase().match(/[a-z0-9]+/g) ?? [])].filter(term => term.length > 2 && !stopwords.has(term)).slice(0, 10).join(' OR ');
};

/** Executes public-catalogue-only tools. Callers are responsible for requiring an authenticated user. */
export async function executeCatalogueTool(name: CatalogueToolName, input: unknown): Promise<Record<string, unknown>> {
  const validator = validators[name];
  const parsed = validator.safeParse(input);
  if (!parsed.success) throw Object.assign(new Error('Invalid catalogue tool arguments.'), { status: 400, code: 'MCP_INVALID_ARGUMENTS' });
  const args = parsed.data as Record<string, any>;
  const retrievedAt = retrievalTime();
  const ftsQuery = typeof args.query === 'string' && args.query.trim() ? searchTerms(args.query) || args.query.trim() : '';

  if (name === 'search_universities') {
    const result = await query<any>`SELECT u.id,u.official_name,u.country_code,u.city,u.institution_type,u.website_url,u.description,u.verification_status,
      s.url AS source_url,s.title AS source_title,s.official_organization AS source_publisher,s.checked_at,s.freshness_status,
      count(*) OVER() AS total_count,ts_rank_cd(to_tsvector('simple',concat_ws(' ',u.official_name,u.country_code,u.city,u.institution_type,u.description)),websearch_to_tsquery('simple',${ftsQuery})) AS relevance
      FROM universities u JOIN LATERAL (SELECT url,title,official_organization,checked_at,freshness_status FROM university_sources WHERE university_id=u.id AND source_type='official' AND source_use_classification='permitted' AND freshness_status='officially_verified' AND checked_at>=now()-interval '365 days' AND url LIKE 'https://%' ORDER BY checked_at DESC,created_at DESC LIMIT 1) s ON true
      WHERE u.status='published' AND u.verification_status='officially_verified' AND (${ftsQuery}='' OR to_tsvector('simple',concat_ws(' ',u.official_name,u.country_code,u.city,u.institution_type,u.description)) @@ websearch_to_tsquery('simple',${ftsQuery}))
      AND (${args.country_code ?? null}::text IS NULL OR u.country_code=${args.country_code ?? null})
      AND (${args.city ?? null}::text IS NULL OR coalesce(u.city,'') ILIKE ${args.city ? likePattern(args.city) : null})
      AND (${args.institution_type ?? null}::text IS NULL OR coalesce(u.institution_type,'') ILIKE ${args.institution_type ? likePattern(args.institution_type) : null})
      ORDER BY relevance DESC,u.official_name ASC LIMIT ${args.limit} OFFSET ${(args.page - 1) * args.limit}`;
    return { universities: result.map(row => ({ id: row.id, name: row.official_name, countryCode: row.country_code?.trim(), city: row.city, institutionType: row.institution_type, websiteUrl: safeHttpsUrl(row.website_url), description: row.description, verificationStatus: row.verification_status, sourceReferences: [sourceMetadata(row, retrievedAt)] })), pagination: pageMeta(args.page, args.limit, result, retrievedAt) };
  }

  if (name === 'get_university_details') {
    const universities = await query<any>`SELECT u.id,u.official_name,u.country_code,u.city,u.region,u.institution_type,u.website_url,u.description,u.verification_status,s.url AS source_url,s.title AS source_title,s.official_organization AS source_publisher,s.checked_at,s.freshness_status
      FROM universities u JOIN LATERAL (SELECT url,title,official_organization,checked_at,freshness_status FROM university_sources WHERE university_id=u.id AND source_type='official' AND source_use_classification='permitted' AND freshness_status='officially_verified' AND checked_at>=now()-interval '365 days' AND url LIKE 'https://%' ORDER BY checked_at DESC,created_at DESC LIMIT 1) s ON true
      WHERE u.id=${args.university_id} AND u.status='published' AND u.verification_status='officially_verified' LIMIT 1`;
    if (!universities[0]) throw notFound('Published university not found.');
    const university = universities[0];
    const programmes = await query<any>`SELECT p.id,p.official_title,p.degree_level,p.subject,p.duration_months,p.tuition_amount,p.tuition_currency,p.tuition_period,p.teaching_language,p.application_url,p.entry_year,p.verification_status,
      s.url AS source_url,s.title AS source_title,s.official_organization AS source_publisher,s.checked_at,s.freshness_status,
      ts_rank_cd(to_tsvector('simple',concat_ws(' ',p.official_title,p.subject,p.degree_level)),websearch_to_tsquery('simple',${searchTerms(university.official_name)})) AS relevance
      FROM academic_programs p JOIN universities u ON u.id=p.university_id JOIN LATERAL (SELECT url,title,official_organization,checked_at,freshness_status FROM university_sources WHERE program_id=p.id AND source_type='official' AND source_use_classification='permitted' AND freshness_status='officially_verified' AND checked_at>=now()-interval '365 days' AND url LIKE 'https://%' ORDER BY checked_at DESC,created_at DESC LIMIT 1) s ON true
      WHERE p.university_id=${university.id} AND p.status='published' AND p.verification_status='officially_verified' AND u.status='published' AND u.verification_status='officially_verified' ORDER BY p.official_title LIMIT 100`;
    return {
      university: { id: university.id, name: university.official_name, countryCode: university.country_code?.trim(), city: university.city, region: university.region, institutionType: university.institution_type, websiteUrl: safeHttpsUrl(university.website_url), description: university.description, verificationStatus: university.verification_status, sourceReferences: [sourceMetadata(university, retrievedAt)] },
      programmes: programmes.map(row => ({ id: row.id, title: row.official_title, degreeLevel: row.degree_level, subject: row.subject, durationMonths: row.duration_months, tuitionAmount: row.tuition_amount, tuitionCurrency: row.tuition_currency?.trim(), tuitionPeriod: row.tuition_period, teachingLanguage: row.teaching_language, applicationUrl: safeHttpsUrl(row.application_url), entryYear: row.entry_year, verificationStatus: row.verification_status, sourceReferences: [sourceMetadata(row, retrievedAt)] })),
      retrieval: { retrievedAt, programmeCount: programmes.length, onlyPublished: true },
    };
  }

  if (name === 'search_programmes') {
    const result = await query<any>`SELECT p.id,p.official_title,p.degree_level,p.subject,p.duration_months,p.tuition_amount,p.tuition_currency,p.tuition_period,p.teaching_language,p.application_url,p.entry_year,p.verification_status,
      u.id AS university_id,u.official_name AS university_name,u.country_code,u.city,
      s.url AS source_url,s.title AS source_title,s.official_organization AS source_publisher,s.checked_at,s.freshness_status,
      count(*) OVER() AS total_count,ts_rank_cd(to_tsvector('simple',concat_ws(' ',p.official_title,p.degree_level,p.subject,u.official_name,u.country_code,u.city)),websearch_to_tsquery('simple',${ftsQuery})) AS relevance
      FROM academic_programs p JOIN universities u ON u.id=p.university_id JOIN LATERAL (SELECT url,title,official_organization,checked_at,freshness_status FROM university_sources WHERE program_id=p.id AND source_type='official' AND source_use_classification='permitted' AND freshness_status='officially_verified' AND checked_at>=now()-interval '365 days' AND url LIKE 'https://%' ORDER BY checked_at DESC,created_at DESC LIMIT 1) s ON true
      WHERE p.status='published' AND p.verification_status='officially_verified' AND u.status='published' AND u.verification_status='officially_verified' AND (${ftsQuery}='' OR to_tsvector('simple',concat_ws(' ',p.official_title,p.degree_level,p.subject,u.official_name,u.country_code,u.city)) @@ websearch_to_tsquery('simple',${ftsQuery}))
      AND (${args.university_id ?? null}::uuid IS NULL OR p.university_id=${args.university_id ?? null}) AND (${args.country_code ?? null}::text IS NULL OR u.country_code=${args.country_code ?? null})
      AND (${args.degree_level ?? null}::text IS NULL OR p.degree_level ILIKE ${args.degree_level ? likePattern(args.degree_level) : null}) AND (${args.subject ?? null}::text IS NULL OR p.subject ILIKE ${args.subject ? likePattern(args.subject) : null})
      ORDER BY relevance DESC,p.official_title ASC LIMIT ${args.limit} OFFSET ${(args.page - 1) * args.limit}`;
    return { programmes: result.map(row => ({ id: row.id, title: row.official_title, university: { id: row.university_id, name: row.university_name }, countryCode: row.country_code?.trim(), city: row.city, degreeLevel: row.degree_level, subject: row.subject, durationMonths: row.duration_months, tuitionAmount: row.tuition_amount, tuitionCurrency: row.tuition_currency?.trim(), tuitionPeriod: row.tuition_period, teachingLanguage: row.teaching_language, applicationUrl: safeHttpsUrl(row.application_url), entryYear: row.entry_year, verificationStatus: row.verification_status, sourceReferences: [sourceMetadata(row, retrievedAt)] })), pagination: pageMeta(args.page, args.limit, result, retrievedAt) };
  }

  if (name === 'compare_programmes') {
    const programmeIdsSql = sql.join(args.programme_ids.map((id: string) => sql`${id}::uuid`), sql`, `);
    const result = await query<any>`SELECT p.id,p.official_title,p.degree_level,p.subject,p.duration_months,p.tuition_amount,p.tuition_currency,p.tuition_period,p.teaching_language,p.application_url,p.entry_year,p.verification_status,
      u.id AS university_id,u.official_name AS university_name,u.country_code,u.city,s.url AS source_url,s.title AS source_title,s.official_organization AS source_publisher,s.checked_at,s.freshness_status
      FROM academic_programs p JOIN universities u ON u.id=p.university_id JOIN LATERAL (SELECT url,title,official_organization,checked_at,freshness_status FROM university_sources WHERE program_id=p.id AND source_type='official' AND source_use_classification='permitted' AND freshness_status='officially_verified' AND checked_at>=now()-interval '365 days' AND url LIKE 'https://%' ORDER BY checked_at DESC,created_at DESC LIMIT 1) s ON true
      WHERE p.id IN (${programmeIdsSql}) AND p.status='published' AND p.verification_status='officially_verified' AND u.status='published' AND u.verification_status='officially_verified'`;
    if (result.length !== args.programme_ids.length) throw notFound('One or more published programmes were not found.');
    const byId = new Map(result.map(row => [row.id, row]));
    return { programmes: args.programme_ids.map((id: string) => { const row = byId.get(id)!; return { id: row.id, title: row.official_title, university: { id: row.university_id, name: row.university_name }, countryCode: row.country_code?.trim(), city: row.city, degreeLevel: row.degree_level, subject: row.subject, durationMonths: row.duration_months, tuition: row.tuition_amount === null ? null : { amount: row.tuition_amount, currency: row.tuition_currency?.trim(), period: row.tuition_period }, teachingLanguage: row.teaching_language, applicationUrl: safeHttpsUrl(row.application_url), entryYear: row.entry_year, verificationStatus: row.verification_status, sourceReferences: [sourceMetadata(row, retrievedAt)] }; }), comparison: { programmeCount: result.length, tuitionRule: 'Amounts are kept in their original currency and period; no currency conversion or winner is inferred.' }, retrieval: { retrievedAt, onlyPublished: true } };
  }

  const result = await query<any>`SELECT s.id,s.title,s.organization,s.country_code,s.degree_level,s.subject,s.summary,s.funding_coverage,s.award_amount,s.award_currency,s.duration_months,s.deadline,s.application_url,s.entry_year,s.verification_status,
    src.url AS source_url,src.title AS source_title,src.official_organization AS source_publisher,src.checked_at,src.freshness_status,
    count(*) OVER() AS total_count,ts_rank_cd(to_tsvector('simple',concat_ws(' ',s.title,s.organization,s.country_code,s.degree_level,s.subject,s.summary)),websearch_to_tsquery('simple',${ftsQuery})) AS relevance
    FROM scholarships s JOIN LATERAL (SELECT url,title,official_organization,checked_at,freshness_status FROM scholarship_sources WHERE scholarship_id=s.id AND source_type='official' AND source_use_classification='permitted' AND freshness_status='officially_verified' AND checked_at>=now()-interval '365 days' AND url LIKE 'https://%' ORDER BY checked_at DESC,created_at DESC LIMIT 1) src ON true
    WHERE s.status='published' AND s.verification_status='officially_verified' AND (${ftsQuery}='' OR to_tsvector('simple',concat_ws(' ',s.title,s.organization,s.country_code,s.degree_level,s.subject,s.summary)) @@ websearch_to_tsquery('simple',${ftsQuery}))
    AND (${args.country_code ?? null}::text IS NULL OR s.country_code=${args.country_code ?? null}) AND (${args.degree_level ?? null}::text IS NULL OR s.degree_level ILIKE ${args.degree_level ? likePattern(args.degree_level) : null}) AND (${args.subject ?? null}::text IS NULL OR coalesce(s.subject,'') ILIKE ${args.subject ? likePattern(args.subject) : null})
    ORDER BY relevance DESC,s.deadline ASC NULLS LAST,s.title ASC LIMIT ${args.limit} OFFSET ${(args.page - 1) * args.limit}`;
  return { scholarships: result.map(row => ({ id: row.id, title: row.title, provider: row.organization, countryCode: row.country_code?.trim() ?? null, degreeLevel: row.degree_level, subject: row.subject, summary: row.summary, fundingCoverage: row.funding_coverage, awardAmount: row.award_amount, awardCurrency: row.award_currency?.trim() ?? null, durationMonths: row.duration_months, deadline: row.deadline, deadlineStatus: !row.deadline ? 'not_listed' : new Date(`${row.deadline}T00:00:00Z`) < new Date(`${retrievedAt.slice(0, 10)}T00:00:00Z`) ? 'past' : 'not_past_as_of_retrieval', applicationUrl: safeHttpsUrl(row.application_url), entryYear: row.entry_year, verificationStatus: row.verification_status, sourceReferences: [sourceMetadata(row, retrievedAt)] })), pagination: pageMeta(args.page, args.limit, result, retrievedAt) };
}

export function isCatalogueToolName(value: unknown): value is CatalogueToolName {
  return typeof value === 'string' && Object.hasOwn(validators, value);
}
