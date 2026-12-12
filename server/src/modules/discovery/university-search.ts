export type UniversitySearchHit = {
  title: string;
  url: string;
  snippet: string;
  score: number | null;
};

export type UniversitySearchPlan = {
  subject: string;
  degreeLevel: string;
  countries: string[];
};

export function universitySearchQueries(input: UniversitySearchPlan): string[] {
  const subject = input.subject.trim().replace(/\s+/g, ' ').slice(0, 120);
  const degree = input.degreeLevel.trim().replace(/\s+/g, ' ').slice(0, 80);
  const countries = [...new Set(input.countries.map(value => value.trim().toUpperCase()).filter(value => /^[A-Z]{2}$/.test(value)))].slice(0, 3);
  const degreeText = degree ? `${degree} ` : '';
  const queries = countries.map(country => `${degreeText}${subject} official university programmes and international admissions ${country}`);
  const fallbacks = [
    `${degreeText}${subject} official university admissions and programmes`,
    `${degreeText}${subject} university department official website`,
    `${degreeText}${subject} international student admission official university`,
  ];
  const targetCount = Math.min(6, Math.max(3, countries.length + 3));
  for (const query of fallbacks) {
    if (queries.length >= targetCount) break;
    if (!queries.includes(query)) queries.push(query);
  }
  return queries.slice(0, 6);
}

export function universityDiscoveryEnabled(env: NodeJS.ProcessEnv = process.env) {
  return env.UNIVERSITY_DISCOVERY_ENABLED === 'true' && Boolean(env.TAVILY_API_KEY?.trim());
}

export class UniversitySearchProviderError extends Error {
  constructor(message: string, public readonly code: 'SEARCH_TIMEOUT' | 'SEARCH_RATE_LIMITED' | 'SEARCH_UNAVAILABLE') {
    super(message);
    this.name = 'UniversitySearchProviderError';
  }
}

type TavilyPayload = { results?: Array<{ title?: unknown; url?: unknown; content?: unknown; score?: unknown }> };
type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

function safeResultUrl(value: unknown) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    url.hash = '';
    return url.toString();
  } catch { return null; }
}

export async function searchUniversityLeads(
  query: string,
  options: { apiKey: string; fetchImpl?: FetchLike; timeoutMs?: number },
): Promise<UniversitySearchHit[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8_000);
  let response: Response;
  try {
    response = await (options.fetchImpl ?? fetch)('https://api.tavily.com/search', {
      method: 'POST',
      redirect: 'error',
      headers: { authorization: `Bearer ${options.apiKey}`, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ query, search_depth: 'basic', max_results: 5, include_answer: false, include_raw_content: false, include_images: false, language: 'en' }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw new UniversitySearchProviderError('Live search timed out. Please try again later.', 'SEARCH_TIMEOUT');
    throw new UniversitySearchProviderError('Live search is temporarily unavailable.', 'SEARCH_UNAVAILABLE');
  } finally { clearTimeout(timer); }
  if (response.status === 429) throw new UniversitySearchProviderError('The search provider is temporarily rate limited. Please try again later.', 'SEARCH_RATE_LIMITED');
  if (!response.ok) throw new UniversitySearchProviderError('Live search is temporarily unavailable.', 'SEARCH_UNAVAILABLE');
  let payload: TavilyPayload;
  try { payload = await response.json() as TavilyPayload; }
  catch { throw new UniversitySearchProviderError('The search provider returned an unreadable response.', 'SEARCH_UNAVAILABLE'); }
  return (Array.isArray(payload.results) ? payload.results : []).flatMap(result => {
    const url = safeResultUrl(result.url);
    if (!url) return [];
    return [{
      title: typeof result.title === 'string' ? result.title.trim().slice(0, 240) || new URL(url).hostname : new URL(url).hostname,
      url,
      snippet: typeof result.content === 'string' ? result.content.trim().slice(0, 1200) : '',
      score: typeof result.score === 'number' && Number.isFinite(result.score) ? result.score : null,
    }];
  }).slice(0, 5);
}
