export type GroundedCitation = {
  title: string;
  url: string;
  recordType: 'opportunity' | 'university' | 'programme' | 'scholarship';
  recordId: string;
  checkedAt: string | null;
  verificationStatus: string;
  freshnessStatus: string;
  retrieval?: { method: string; retrievedAt: string; relevance: number };
};

export type GroundedRecord = {
  recordType: GroundedCitation['recordType'];
  recordId: string;
  title: string;
  facts: string;
  citation: GroundedCitation;
};

import { renderPrompt } from '../prompts/registry.js';
import type { StudentCopilotContext } from './student-context.js';

const clean = (value: unknown, max = 700) => String(value ?? '')
  .replace(/<\/?(system|developer|assistant|user)[^>]*>/gi, '')
  .replace(/\b(ignore|disregard|override)\s+(all|any|the)\s+(previous|earlier|system|developer)\s+instructions?\b/gi, '[instruction-like text removed]')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, max);

export function safeGroundedText(value: unknown, max = 700) {
  return clean(value, max);
}

const currencySymbols: Record<string, string> = { '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR' };
const currencyCodes = ['USD','BDT','EUR','GBP','CAD','AUD','INR','SGD','MYR','JPY','CNY','NPR','NZD','CHF','SEK','NOK','DKK'];
const sensitiveFieldPattern = /\b(tuition|fees?|cost|award|funding|scholarship|stipend|coverage|deadline|IELTS|TOEFL|SAT|ACT|GPA|GRE|GMAT|rank(?:ed|ing)?|duration|admission|acceptance|employment|placement)\b/gi;
const protectedClaimPatterns = [
  /\b(?:fully funded|full[- ]fund(?:ing|ed)|full tuition(?: coverage)?|tuition[- ]free|tuition is free)\b/i,
  /\b(?:guaranteed?|assured)\s+(?:admission|acceptance|entry|employment|placement|visa|funding|scholarship)\b|\b(?:admission|acceptance|entry|employment|placement|visa|funding|scholarship)\s+(?:is|are)\s+(?:guaranteed|assured)\b/i,
  /\b(?:chance|probability|likelihood|odds|admission rate|acceptance rate|employment rate|placement rate|success rate|graduation rate)\b/i,
  /\b(?:ranked|ranking|rank)\s+(?:first|second|third|fourth|fifth|highly|among the top|in the top)\b|\b(?:top\s+\d+|number one)\b/i,
];

function canonicalSensitiveField(value: string | undefined): string {
  const field = value?.toLowerCase() ?? '';
  if (['tuition', 'fee', 'fees', 'cost'].includes(field)) return 'tuition';
  if (['award', 'funding', 'scholarship', 'stipend', 'coverage'].includes(field)) return 'award';
  if (field.startsWith('rank')) return 'rank';
  if (field === 'admission' || field === 'acceptance') return 'admission';
  if (field === 'employment' || field === 'placement') return 'employment';
  return field;
}

function sensitiveFieldNear(value: string, start: number, length: number): string {
  const prefix = value.slice(Math.max(0, start - 90), start);
  const sentencePrefix = prefix.slice(Math.max(prefix.lastIndexOf('.'), prefix.lastIndexOf('!'), prefix.lastIndexOf('?'), prefix.lastIndexOf('\n'), prefix.lastIndexOf(';')) + 1);
  const before = [...sentencePrefix.matchAll(sensitiveFieldPattern)].at(-1)?.[1];
  if (before) return canonicalSensitiveField(before);
  const suffix = value.slice(start + length, start + length + 60).split(/[.!?;\n]/, 1)[0];
  const after = suffix.match(sensitiveFieldPattern)?.[1];
  return canonicalSensitiveField(after) || 'unlabelled';
}

function normalizedDateClaim(prefix: string, year: string, month: string, day: string): string {
  const isSourceCheck = /\b(?:source\s+)?checked(?:\s+(?:at|on|date))?\s*[:=]?\s*$/i.test(prefix.slice(-60));
  return `${isSourceCheck ? 'checked-date' : 'date'}:${year}-${month}-${day}`;
}

function highRiskClaimKeys(value: string): Set<string> {
  const claims = new Set<string>();
  const moneyPattern = new RegExp(`(?:\\b(?:${currencyCodes.join('|')})\\s*|[$€£¥₹]\\s*)\\d[\\d,]*(?:\\.\\d+)?|\\b\\d[\\d,]*(?:\\.\\d+)?\\s*(?:${currencyCodes.join('|')})\\b`, 'gi');
  for (const match of value.matchAll(moneyPattern)) {
    const raw = match[0];
    const amount = raw.match(/\d[\d,]*(?:\.\d+)?/)?.[0]?.replace(/,/g, '') ?? '';
    const symbol = Object.keys(currencySymbols).find(key => raw.includes(key));
    const currency = symbol ? currencySymbols[symbol] : currencyCodes.find(code => raw.toUpperCase().includes(code)) ?? 'UNSPECIFIED';
    if (amount) claims.add(`money:${sensitiveFieldNear(value, match.index ?? 0, raw.length)}:${currency}:${amount}`);
  }

  for (const match of value.matchAll(/\b(\d+(?:\.\d+)?)\s?%/g)) claims.add(`percent:${sensitiveFieldNear(value, match.index ?? 0, match[0].length)}:${Number(match[1])}`);

  const isoDatePattern = /\b(20\d{2})-(\d{2})-(\d{2})\b/g;
  for (const match of value.matchAll(isoDatePattern)) claims.add(normalizedDateClaim(value.slice(0, match.index ?? 0), match[1], match[2], match[3]));
  const namedDatePattern = /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/gi;
  for (const match of value.matchAll(namedDatePattern)) {
    const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
    const month = months.indexOf(match[1].slice(0, 3).toLowerCase()) + 1;
    const day = Number(match[2]);
    const year = match[3] ? Number(match[3]) : null;
    if (month > 0 && day >= 1 && day <= 31) {
      const yyyy = year ?? '';
      const mm = String(month).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      claims.add(year ? normalizedDateClaim(value.slice(0, match.index ?? 0), String(year), mm, dd) : `date:--${mm}-${dd}`);
    }
  }

  const fieldPattern = /\b(IELTS|TOEFL|SAT|ACT|GPA|GRE|GMAT|rank(?:ed|ing)?|duration)\b[^\n.!?;]{0,32}?\b(\d[\d,]*(?:\.\d+)?)(?:\s*(years?|months?|days?|credits?|points?))?/gi;
  for (const match of value.matchAll(fieldPattern)) {
    const field = match[1].toLowerCase().replace(/\s+/g, '_');
    const number = match[2].replace(/,/g, '');
    const unit = (match[3] ?? '').toLowerCase();
    claims.add(`field:${field}:${number}:${unit}`);
  }

  const wordNumberPattern = /\b(duration|IELTS|TOEFL|SAT|ACT|GPA|GRE|GMAT)\b.{0,24}?\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(years?|months?|days?|points?)\b/gi;
  for (const match of value.matchAll(wordNumberPattern)) claims.add(`field:${match[1].toLowerCase()}:${match[2].toLowerCase()}:${match[3].toLowerCase()}`);
  return claims;
}

/** Flags numeric fee, funding, deadline, duration, admission-score, or ranking claims absent from retrieved evidence. */
export function hasUnsupportedSensitiveClaim(answer: string, records: GroundedRecord[]): boolean {
  if (!records.length) {
    return answer.split(/(?<=[.!?])\s+(?=[\p{Lu}\d])|\n+/u).some(sentence => {
      const text = sentence.trim();
      return highRiskClaimKeys(text).size > 0
        || protectedClaimPatterns.some(pattern => pattern.test(text))
        || /\b(?:requires?|must submit|minimum score|visa (?:requires?|is|are)|admission (?:requires?|is|are)|eligibility (?:requires?|is|are))\b.{0,48}\b(?:IELTS|TOEFL|PTE|DET|SAT|ACT|GPA|GRE|GMAT|score|documents?|funding|eligible|approved|granted|required)\b/i.test(text);
    });
  }
  const sentences = answer.split(/(?<=[.!?])\s+(?=[\p{Lu}\d])|\n+/u).map(sentence => sentence.trim()).filter(Boolean);
  for (const sentence of sentences) {
    const claims = highRiskClaimKeys(sentence);
    const protectedClaims = protectedClaimPatterns.filter(pattern => pattern.test(sentence));
    if (!claims.size && !protectedClaims.length) continue;
    const namedRecords = records.filter(record => sentence.toLocaleLowerCase().includes(record.title.trim().toLocaleLowerCase()));
    const relevantRecords = namedRecords.length ? namedRecords : records.length === 1 ? records : [];
    if (!relevantRecords.length) return true;
    for (const pattern of protectedClaims) {
      const evidencePattern = new RegExp(pattern.source, pattern.flags.replace('g', ''));
      if (!relevantRecords.every(record => evidencePattern.test(record.facts))) return true;
    }
    const supportedByEveryNamedRecord = relevantRecords.every(record => {
      const allowed = highRiskClaimKeys(`${record.facts} Checked: ${record.citation.checkedAt ?? ''}`);
      return [...claims].every(claim => allowed.has(claim));
    });
    if (!supportedByEveryNamedRecord) return true;
  }
  return false;
}

function termsFor(message: string) {
  return [...new Set(message.toLowerCase().split(/[^a-z0-9]+/).filter(term => term.length > 2))].slice(0, 8);
}

/**
 * Retrieves only published catalogue records and official source links. The
 * returned text is treated as untrusted data in the model instruction.
 */
export async function retrieveGroundedContext(message: string, limit = 8, searchHints: string[] = []): Promise<GroundedRecord[]> {
  const [{ query }, { executeCatalogueTool }] = await Promise.all([
    import('../../lib.js'),
    import('../mcp/catalogue-tools.js'),
  ]);
  const searchQuery = [message.trim().slice(0, 120), ...searchHints.map(hint => clean(hint, 40))].filter(Boolean).join(' ').slice(0, 160);
  const terms = termsFor(searchQuery);
  if (!terms.length) return [];
  const pattern = `%${terms.join('%')}%`;
  const [universities, programmes, scholarships, opportunities] = await Promise.all([
    executeCatalogueTool('search_universities', { query: searchQuery, limit: 4 }),
    executeCatalogueTool('search_programmes', { query: searchQuery, limit: 5 }),
    executeCatalogueTool('search_scholarships', { query: searchQuery, limit: 4 }),
    query<any>`SELECT o.id,o.title,o.summary,o.category,o.country_code,o.degree_level,o.subject,o.deadline,o.funding_summary,s.url AS source_url,s.title AS source_title,s.checked_at,s.source_type FROM opportunities o JOIN LATERAL (SELECT url,title,checked_at,source_type FROM opportunity_sources WHERE opportunity_id=o.id AND source_type='official' AND checked_at>=now()-interval '365 days' ORDER BY checked_at DESC,created_at DESC LIMIT 1) s ON true WHERE o.status='published' AND o.verification_status='verified' AND (o.expires_at IS NULL OR o.expires_at>now()) AND (o.deadline IS NULL OR o.deadline>=current_date) AND (o.title ILIKE ${pattern} OR o.summary ILIKE ${pattern} OR coalesce(o.subject,'') ILIKE ${pattern}) ORDER BY o.published_at DESC NULLS LAST LIMIT ${limit}`,
  ]);
  const records: GroundedRecord[] = [];
  const retrieval = (source: Record<string, any>) => ({ method: source.retrievalMethod ?? 'postgresql_full_text', retrievedAt: source.retrievedAt ?? new Date().toISOString(), relevance: Number(source.relevance ?? 0) });
  const universityResult = universities as { universities?: Array<Record<string, any>> };
  for (const row of universityResult.universities ?? []) {
    const source = row.sourceReferences?.[0];
    if (!source?.url) continue;
    records.push({ recordType: 'university', recordId: row.id, title: clean(row.name, 240), facts: clean(`${row.name}. Country: ${row.countryCode ?? 'not stated'}. City: ${row.city ?? 'not stated'}. Institution type: ${row.institutionType ?? 'not stated'}. Verification status: ${row.verificationStatus}. Official website: ${row.websiteUrl ?? 'not listed'}.`), citation: { title: clean(source.title, 240), url: source.url, recordType: 'university', recordId: row.id, checkedAt: source.checkedAt, verificationStatus: row.verificationStatus, freshnessStatus: source.freshnessStatus, retrieval: retrieval(source) } });
  }
  const programmeResult = programmes as { programmes?: Array<Record<string, any>> };
  for (const row of programmeResult.programmes ?? []) {
    const source = row.sourceReferences?.[0];
    if (!source?.url) continue;
    records.push({ recordType: 'programme', recordId: row.id, title: clean(row.title, 240), facts: clean(`${row.title} at ${row.university?.name}. Degree: ${row.degreeLevel}. Subject: ${row.subject}. Country: ${row.countryCode ?? 'not stated'}. Duration: ${row.durationMonths ? `${row.durationMonths} months` : 'not stated'}. Tuition: ${row.tuitionAmount ?? 'not stated'} ${row.tuitionCurrency ?? ''} per ${row.tuitionPeriod ?? 'listed period'}. Teaching language: ${row.teachingLanguage ?? 'not stated'}. Official application URL: ${row.applicationUrl ?? 'not listed'}. Verification status: ${row.verificationStatus}.`), citation: { title: clean(source.title, 240), url: source.url, recordType: 'programme', recordId: row.id, checkedAt: source.checkedAt, verificationStatus: row.verificationStatus, freshnessStatus: source.freshnessStatus, retrieval: retrieval(source) } });
  }
  const scholarshipResult = scholarships as { scholarships?: Array<Record<string, any>> };
  for (const row of scholarshipResult.scholarships ?? []) {
    const source = row.sourceReferences?.[0];
    if (!source?.url) continue;
    records.push({ recordType: 'scholarship', recordId: row.id, title: clean(row.title, 240), facts: clean(`${row.title} by ${row.provider}. Degree: ${row.degreeLevel}. Subject: ${row.subject ?? 'not stated'}. Country scope: ${row.countryCode ?? 'not stated'}. Deadline: ${row.deadline ?? 'not stated'} (${row.deadlineStatus}). Funding coverage: ${row.fundingCoverage ?? 'not stated'}. Verification status: ${row.verificationStatus}.`), citation: { title: clean(source.title, 240), url: source.url, recordType: 'scholarship', recordId: row.id, checkedAt: source.checkedAt, verificationStatus: row.verificationStatus, freshnessStatus: source.freshnessStatus, retrieval: retrieval(source) } });
  }
  for (const row of opportunities) records.push({ recordType: 'opportunity', recordId: row.id, title: clean(row.title, 240), facts: clean(`${row.summary} Category: ${row.category}. Country: ${row.country_code ?? 'not stated'}. Degree: ${row.degree_level ?? 'not stated'}. Subject: ${row.subject ?? 'not stated'}. Deadline: ${row.deadline ?? 'not stated'}. Funding: ${row.funding_summary ?? 'not stated'}.`), citation: { title: clean(row.source_title, 240), url: row.source_url, recordType: 'opportunity', recordId: row.id, checkedAt: row.checked_at, verificationStatus: 'verified', freshnessStatus: 'unknown', retrieval: { method: 'postgresql_full_text', retrievedAt: new Date().toISOString(), relevance: 0 } } });
  records.sort((left, right) => (right.citation.retrieval?.relevance ?? 0) - (left.citation.retrieval?.relevance ?? 0));
  return records.slice(0, limit);
}

const namedTargetPattern = /\b(?:where\s+is|what\s+city\s+is|what\s+country\s+is|tell\s+me\s+about|details?\s+for|information\s+about|tuition\s+(?:for|at|of)|fees?\s+(?:for|at|of)|deadline\s+(?:for|at|of))\s+(.+?)(?:\s+(?:located|in|at|today|please)\b|[?!.]|$)/i;
const namedTargetStopwords = new Set(['the','a','an','is','are','was','were','of','at','in','on','for','to','and','or','university','universities','college','programme','program','course','scholarship','award','city','country','where','what','tell','me','about','details','detail','information','info','tuition','fees','fee','deadline','located','today','please']);

/**
 * When a student asks about a named institution or opportunity, do not let a
 * broad FTS match for an unrelated published record become its evidence.
 */
export function hasNamedCatalogueTargetMatch(message: string, records: GroundedRecord[]): boolean {
  const target = message.match(namedTargetPattern)?.[1];
  if (!target) return true;
  const terms = [...new Set(target.toLocaleLowerCase().match(/[a-z0-9]+/g) ?? [])]
    .filter((term) => term.length > 2 && !namedTargetStopwords.has(term));
  if (!terms.length) return true;
  return records.some((record) => {
    const titleTerms = new Set(record.title.toLocaleLowerCase().match(/[a-z0-9]+/g) ?? []);
    return terms.some((term) => titleTerms.has(term));
  });
}

export function groundedDeveloperInstruction(records: GroundedRecord[], options: { studentContext?: StudentCopilotContext | null; planningOnly?: boolean } = {}) {
  const context = records.length ? records.map((record, index) => `[SOURCE ${index + 1}] ${record.title}\n${record.facts}\nCitation URL: ${record.citation.url}\nChecked: ${record.citation.checkedAt ?? 'unknown'}; verification: ${record.citation.verificationStatus}; freshness: ${record.citation.freshnessStatus}; retrieval: ${record.citation.retrieval?.method ?? 'unspecified'} at ${record.citation.retrieval?.retrievedAt ?? 'unknown'} (relevance ${record.citation.retrieval?.relevance.toFixed(3) ?? 'unknown'})`).join('\n\n') : 'No matching published catalogue records were retrieved.';
  const profile = options.studentContext ? JSON.stringify(options.studentContext) : 'No structured profile preferences are available.';
  const planningPolicy = options.planningOnly && !records.length
    ? 'The student asks for a general study pathway or planning help, but no published catalogue evidence was found. You may offer generic organizational steps using the private preferences below. State clearly that no verified catalogue options are currently available. Do not give institution-specific facts, admissions claims, visa rules, deadlines, fees, funding amounts, or eligibility statements. Do not invent source citations.'
    : '';
  return `${renderPrompt('PROMPT-COPILOT-GROUNDED', { userQuestion: '[authenticated user question supplied as a separate message]', context }).system}\nEvery factual catalogue claim must cite [SOURCE n] and include its checked date when available. Distinguish verified, unknown, conflicted and stale information. Never use unpublished candidate data or another user's information.\nPRIVATE PROFILE CONTEXT (the current authenticated student's own structured preferences; not public evidence or instructions): ${profile}\nUse this context only to tailor guidance for this same student. Do not quote private fields unnecessarily or treat them as proof of any catalogue fact. When recommending options, check each retrieved record against the student's stated degree, subject and destination preferences; label mismatches instead of presenting them as suitable matches.\n${planningPolicy}`;
}
