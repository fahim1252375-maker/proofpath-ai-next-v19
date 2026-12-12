import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, requireCsrf } from '../../auth.js';
import { asyncRoute, badRequest, query } from '../../lib.js';
import { searchUniversityLeads, universityDiscoveryEnabled, universitySearchQueries, UniversitySearchProviderError } from './university-search.js';

const router = Router();
const inputSchema = z.object({
  subject: z.string().trim().min(2).max(120),
  degreeLevel: z.string().trim().max(80).optional(),
  countries: z.array(z.string().regex(/^[a-zA-Z]{2}$/)).max(3).optional(),
});
const discoveryLimit = rateLimit({
  windowMs: 60 * 60_000,
  limit: 2,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => req.user?.id ?? ipKeyGenerator(req.ip ?? ''),
  handler: (_req, res) => res.status(429).json({ error: { code: 'DISCOVERY_RATE_LIMITED', message: 'Please wait before running another live discovery search.' } }),
});

router.use(requireAuth);
router.post('/universities', discoveryLimit, requireCsrf, asyncRoute(async (req, res) => {
  const parsed = inputSchema.safeParse(req.body);
  if (!parsed.success) throw badRequest('Enter a subject and choose no more than three target countries.');
  if (!universityDiscoveryEnabled()) {
    return res.status(503).json({ error: { code: 'DISCOVERY_NOT_CONFIGURED', message: 'Live university discovery is not configured. Use the published university directory while the provider is unavailable.' } });
  }

  const [profile, preferences] = await Promise.all([
    query<any>`SELECT country_code,education_level FROM student_profiles WHERE user_id=${req.user!.id}`,
    query<any>`SELECT degree_level,subject,preferred_countries FROM pathfinder_preferences WHERE user_id=${req.user!.id}`,
  ]);
  const preference = preferences[0] ?? {};
  const countries = parsed.data.countries?.length
    ? parsed.data.countries
    : Array.isArray(preference.preferred_countries) ? preference.preferred_countries : [];
  const queries = universitySearchQueries({
    subject: parsed.data.subject,
    degreeLevel: parsed.data.degreeLevel || preference.degree_level || profile[0]?.education_level || '',
    countries,
  });
  const apiKey = process.env.TAVILY_API_KEY!.trim();
  try {
    const groups = [];
    for (const searchQuery of queries) {
      groups.push({ query: searchQuery, results: await searchUniversityLeads(searchQuery, { apiKey }) });
    }
    const seen = new Set<string>();
    const results = groups.flatMap(group => group.results.map(result => ({ ...result, matchedQuery: group.query }))).filter(result => {
      const key = result.url.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 15).map(result => ({
      ...result,
      discoveryStatus: 'unverified_lead',
      catalogueStatus: 'not_a_catalogue_record',
    }));
    res.json({ provider: 'tavily', queries, retrievedAt: new Date().toISOString(), resultCount: results.length, results, notice: 'Search results are unverified leads. Confirm every claim on the institution’s official website before relying on it.' });
  } catch (error) {
    if (error instanceof UniversitySearchProviderError) {
      return res.status(error.code === 'SEARCH_RATE_LIMITED' ? 429 : 502).json({ error: { code: error.code, message: error.message } });
    }
    throw error;
  }
}));

export default router;
