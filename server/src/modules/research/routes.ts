import { Router } from 'express';
import { z } from 'zod';
import { asyncRoute, badRequest, notFound, query, requireUuid } from '../../lib.js';
import { requireAuth, requireCsrf } from '../../auth.js';

const router = Router();
router.use(requireAuth);

const allowedFilterKeys: Record<string, string[]> = {
  opportunities: ['q', 'category', 'country', 'degree', 'subject', 'sort'],
  scholarships: ['q', 'country', 'degree', 'subject', 'sort'],
  universities: ['q', 'country', 'degree', 'type', 'sort'],
  programs: ['q', 'country', 'degree', 'subject', 'sort'],
};
const supportedSorts: Record<string, string[]> = {
  opportunities: ['deadline', 'title', 'newest'],
  scholarships: ['deadline', 'title'],
  universities: ['name', 'programs'],
  programs: ['title'],
};
const searchType = z.enum(['opportunities', 'scholarships', 'universities', 'programs']);
const searchInput = z.object({
  name: z.string().trim().min(2).max(120),
  searchType: searchType.default('opportunities'),
  filters: z.record(z.string(), z.string().trim().max(200)).default({}),
});

function normalizeResearchUrl(raw: string) {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { throw badRequest('Provide a valid HTTP or HTTPS source URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw badRequest('Use an HTTP or HTTPS source URL without embedded credentials.');
  }
  url.hash = '';
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');
  return url.toString();
}

function normalizeTags(tags: string[]) {
  const seen = new Set<string>();
  return tags.map(tag => tag.trim()).filter(tag => {
    const key = tag.toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeSearch(input: z.infer<typeof searchInput>) {
  const permitted = new Set(allowedFilterKeys[input.searchType]);
  const filters: Record<string, string> = {};
  for (const [key, raw] of Object.entries(input.filters)) {
    if (!permitted.has(key)) throw badRequest(`The ${key} filter is not supported for ${input.searchType}.`);
    const value = raw.trim();
    if (value) filters[key] = key === 'country' ? value.toUpperCase() : value;
  }
  const sort = filters.sort ?? supportedSorts[input.searchType][0];
  if (!supportedSorts[input.searchType].includes(sort)) throw badRequest('Choose a supported sort order for this directory.');
  filters.sort = sort;
  return { name: input.name, searchType: input.searchType, filters };
}

function searchColumns(filters: Record<string, string>) {
  return {
    queryText: filters.q ?? '',
    category: filters.category ?? '',
    countryCode: filters.country || null,
    degreeLevel: filters.degree ?? '',
    subject: filters.subject ?? '',
    sortOrder: filters.sort ?? 'deadline',
  };
}

function searchConflict(error: unknown) {
  let current: unknown = error;
  while (current && typeof current === 'object') {
    if ('code' in current && (current as {code:string}).code === '23505') return true;
    current = 'cause' in current ? (current as {cause?:unknown}).cause : undefined;
  }
  return false;
}

router.get('/items', asyncRoute(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 160) : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const tag = typeof req.query.tag === 'string' ? req.query.tag.trim().slice(0, 40) : '';
  const validStatuses = ['to_read', 'reviewing', 'reviewed', 'archived'];
  if (status && !validStatuses.includes(status)) throw badRequest('Choose a valid research status.');
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const pageSize = Math.max(1, Math.min(50, Math.floor(Number(req.query.pageSize) || 20)));
  const offset = (page - 1) * pageSize;
  const [items, count, tags] = await Promise.all([
    query`SELECT id,title,url,organization,source_type,status,notes,tags,added_at,updated_at FROM research_items WHERE user_id=${req.user!.id} AND (${status}='' OR status=${status}) AND (${tag}='' OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(tags) AS item_tag WHERE lower(item_tag)=lower(${tag}))) AND (${q}='' OR title ILIKE ${`%${q}%`} OR coalesce(organization,'') ILIKE ${`%${q}%`} OR url ILIKE ${`%${q}%`} OR notes ILIKE ${`%${q}%`}) ORDER BY updated_at DESC,id DESC LIMIT ${pageSize} OFFSET ${offset}`,
    query`SELECT count(*)::int AS total FROM research_items WHERE user_id=${req.user!.id} AND (${status}='' OR status=${status}) AND (${tag}='' OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(tags) AS item_tag WHERE lower(item_tag)=lower(${tag}))) AND (${q}='' OR title ILIKE ${`%${q}%`} OR coalesce(organization,'') ILIKE ${`%${q}%`} OR url ILIKE ${`%${q}%`} OR notes ILIKE ${`%${q}%`})`,
    query`SELECT DISTINCT tag_row.value AS tag FROM research_items r CROSS JOIN LATERAL jsonb_array_elements_text(r.tags) AS tag_row(value) WHERE r.user_id=${req.user!.id} ORDER BY tag_row.value`,
  ]);
  const total = Number(count[0]?.total ?? 0);
  res.json({ items, tags: tags.map((row: any) => row.tag), page, pageSize, total, totalPages: Math.ceil(total / pageSize) });
}));

router.post('/items', requireCsrf, asyncRoute(async (req, res) => {
  const p = z.object({
    title: z.string().trim().min(2).max(240), url: z.string().trim().url().max(2048),
    organization: z.string().trim().max(180).nullable().optional(),
    sourceType: z.enum(['official', 'secondary', 'other']).default('other'),
    status: z.enum(['to_read', 'reviewing', 'reviewed', 'archived']).default('to_read'),
    notes: z.string().trim().max(4000).default(''),
    tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  }).safeParse(req.body);
  if (!p.success) throw badRequest('Complete the title and provide valid source details.');
  const url = normalizeResearchUrl(p.data.url);
  try {
    const rows = await query`INSERT INTO research_items(user_id,title,url,organization,source_type,status,notes,tags) VALUES(${req.user!.id},${p.data.title},${url},${p.data.organization??null},${p.data.sourceType},${p.data.status},${p.data.notes},${JSON.stringify(normalizeTags(p.data.tags))}::jsonb) RETURNING id,title,url,organization,source_type,status,notes,tags,added_at,updated_at`;
    res.status(201).json({ item: rows[0] });
  } catch (error) {
    if (searchConflict(error)) throw Object.assign(new Error('That source is already in your Research Library.'), { status: 409 });
    throw error;
  }
}));

router.patch('/items/:id', requireCsrf, asyncRoute(async (req, res) => {
  const id = requireUuid(req.params.id);
  const p = z.object({
    title: z.string().trim().min(2).max(240).optional(), url: z.string().trim().url().max(2048).optional(),
    organization: z.string().trim().max(180).nullable().optional(),
    sourceType: z.enum(['official', 'secondary', 'other']).optional(),
    status: z.enum(['to_read', 'reviewing', 'reviewed', 'archived']).optional(),
    notes: z.string().trim().max(4000).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  }).strict().safeParse(req.body);
  if (!p.success || !Object.keys(p.data ?? {}).length) throw badRequest('Provide valid research item changes.');
  const url = p.data.url === undefined ? null : normalizeResearchUrl(p.data.url);
  try {
    const rows = await query`UPDATE research_items SET title=coalesce(${p.data.title??null},title),url=coalesce(${url},url),organization=CASE WHEN ${p.data.organization===undefined} THEN organization ELSE ${p.data.organization??null} END,source_type=coalesce(${p.data.sourceType??null},source_type),status=coalesce(${p.data.status??null},status),notes=coalesce(${p.data.notes??null},notes),tags=CASE WHEN ${p.data.tags===undefined} THEN tags ELSE ${JSON.stringify(normalizeTags(p.data.tags??[]))}::jsonb END,updated_at=now() WHERE id=${id} AND user_id=${req.user!.id} RETURNING id,title,url,organization,source_type,status,notes,tags,added_at,updated_at`;
    if (!rows.length) throw notFound('Research item not found');
    res.json({ item: rows[0] });
  } catch (error) {
    if (searchConflict(error)) throw Object.assign(new Error('That source is already in your Research Library.'), { status: 409 });
    throw error;
  }
}));

router.delete('/items/:id', requireCsrf, asyncRoute(async (req, res) => {
  const id = requireUuid(req.params.id);
  const rows = await query`DELETE FROM research_items WHERE id=${id} AND user_id=${req.user!.id} RETURNING id`;
  if (!rows.length) throw notFound('Research item not found');
  res.status(204).end();
}));

router.get('/saved-searches', asyncRoute(async (req, res) => {
  const rows = await query`SELECT id,name,query_text,category,country_code,degree_level,subject,search_type,sort_order,search_config,created_at FROM saved_searches WHERE user_id=${req.user!.id} ORDER BY created_at DESC`;
  res.json({ searches: rows });
}));

router.post('/saved-searches', requireCsrf, asyncRoute(async (req, res) => {
  const p = searchInput.safeParse({
    name: req.body?.name,
    searchType: req.body?.searchType ?? 'opportunities',
    filters: req.body?.filters ?? {
      q: req.body?.queryText ?? '', category: req.body?.category ?? '', country: req.body?.countryCode ?? '',
      degree: req.body?.degreeLevel ?? '', subject: req.body?.subject ?? '', sort: req.body?.sortOrder ?? 'deadline',
    },
  });
  if (!p.success) throw badRequest('Provide a name and supported discovery filters.');
  const normalized = normalizeSearch(p.data);
  const columns = searchColumns(normalized.filters);
  const duplicate = await query`SELECT id FROM saved_searches WHERE user_id=${req.user!.id} AND search_type=${normalized.searchType} AND search_config=${JSON.stringify(normalized.filters)}::jsonb LIMIT 1`;
  if (duplicate.length) throw Object.assign(new Error('You already saved these filters. Open or edit that search instead.'), { status: 409 });
  const sameName = await query`SELECT id FROM saved_searches WHERE user_id=${req.user!.id} AND lower(name)=lower(${normalized.name}) LIMIT 1`;
  if (sameName.length) throw Object.assign(new Error('You already have a saved search with this name.'), { status: 409 });
  try {
    const rows = await query`INSERT INTO saved_searches(user_id,name,query_text,category,country_code,degree_level,subject,search_type,sort_order,search_config) VALUES(${req.user!.id},${normalized.name},${columns.queryText},${columns.category},${columns.countryCode},${columns.degreeLevel},${columns.subject},${normalized.searchType},${columns.sortOrder},${JSON.stringify(normalized.filters)}::jsonb) RETURNING id,name,query_text,category,country_code,degree_level,subject,search_type,sort_order,search_config,created_at`;
    res.status(201).json({ search: rows[0] });
  } catch (error) {
    if (searchConflict(error)) throw Object.assign(new Error('A saved search with this name or configuration already exists.'), { status: 409 });
    throw error;
  }
}));

router.patch('/saved-searches/:id', requireCsrf, asyncRoute(async (req, res) => {
  const id = requireUuid(req.params.id);
  const currentRows = await query`SELECT * FROM saved_searches WHERE id=${id} AND user_id=${req.user!.id}`;
  if (!currentRows.length) throw notFound('Saved search not found');
  const current: any = currentRows[0];
  const previousFilters = Object.keys(current.search_config ?? {}).length ? current.search_config : {
    q: current.query_text, category: current.category, country: current.country_code ?? '',
    degree: current.degree_level, subject: current.subject, sort: current.sort_order,
  };
  const p = searchInput.safeParse({
    name: req.body?.name ?? current.name,
    searchType: req.body?.searchType ?? current.search_type,
    filters: req.body?.filters ?? previousFilters,
  });
  if (!p.success) throw badRequest('Provide a name and supported discovery filters.');
  const normalized = normalizeSearch(p.data);
  const columns = searchColumns(normalized.filters);
  const duplicate = await query`SELECT id FROM saved_searches WHERE user_id=${req.user!.id} AND id<>${id} AND search_type=${normalized.searchType} AND search_config=${JSON.stringify(normalized.filters)}::jsonb LIMIT 1`;
  if (duplicate.length) throw Object.assign(new Error('Another saved search already uses these filters.'), { status: 409 });
  const sameName = await query`SELECT id FROM saved_searches WHERE user_id=${req.user!.id} AND id<>${id} AND lower(name)=lower(${normalized.name}) LIMIT 1`;
  if (sameName.length) throw Object.assign(new Error('You already have a saved search with this name.'), { status: 409 });
  const rows = await query`UPDATE saved_searches SET name=${normalized.name},query_text=${columns.queryText},category=${columns.category},country_code=${columns.countryCode},degree_level=${columns.degreeLevel},subject=${columns.subject},search_type=${normalized.searchType},sort_order=${columns.sortOrder},search_config=${JSON.stringify(normalized.filters)}::jsonb WHERE id=${id} AND user_id=${req.user!.id} RETURNING id,name,query_text,category,country_code,degree_level,subject,search_type,sort_order,search_config,created_at`;
  res.json({ search: rows[0] });
}));

router.delete('/saved-searches/:id', requireCsrf, asyncRoute(async (req, res) => {
  const id = requireUuid(req.params.id);
  const rows = await query`DELETE FROM saved_searches WHERE id=${id} AND user_id=${req.user!.id} RETURNING id`;
  if (!rows.length) throw notFound('Saved search not found');
  res.status(204).end();
}));

export default router;
