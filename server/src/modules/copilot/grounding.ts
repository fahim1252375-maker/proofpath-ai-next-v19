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
import { executeCatalogueTool } from '../mcp/catalogue-tools.js';

const clean = (value: unknown, max = 700) => String(value ?? '')
  .replace(/<\/?(system|developer|assistant|user)[^>]*>/gi, '')
  .replace(/\b(ignore|disregard|override)\s+(all|any|the)\s+(previous|earlier|system|developer)\s+instructions?\b/gi, '[instruction-like text removed]')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, max);

export function safeGroundedText(value: unknown, max = 700) {
  return clean(value, max);
}

function termsFor(message: string) {
  return [...new Set(message.toLowerCase().split(/[^a-z0-9]+/).filter(term => term.length > 2))].slice(0, 8);
}

/**
 * Retrieves only published catalogue records and official source links. The
 * returned text is treated as untrusted data in the model instruction.
 */
export async function retrieveGroundedContext(message: string, limit = 8): Promise<GroundedRecord[]> {
  const { query } = await import('../../lib.js');
  const terms = termsFor(message);
  if (!terms.length) return [];
  const pattern = `%${terms.join('%')}%`;
  const [universities, programmes, scholarships, opportunities] = await Promise.all([
    executeCatalogueTool('search_universities', { query: message, limit: 4 }),
    executeCatalogueTool('search_programmes', { query: message, limit: 5 }),
    executeCatalogueTool('search_scholarships', { query: message, limit: 4 }),
    query<any>`SELECT o.id,o.title,o.summary,o.category,o.country_code,o.degree_level,o.subject,o.deadline,o.funding_summary,s.url AS source_url,s.title AS source_title,s.checked_at,s.source_type FROM opportunities o JOIN LATERAL (SELECT url,title,checked_at,source_type FROM opportunity_sources WHERE opportunity_id=o.id AND source_type='official' ORDER BY checked_at DESC NULLS LAST,created_at DESC LIMIT 1) s ON true WHERE o.status='published' AND (o.expires_at IS NULL OR o.expires_at>now()) AND (o.deadline IS NULL OR o.deadline>=current_date) AND (o.title ILIKE ${pattern} OR o.summary ILIKE ${pattern} OR coalesce(o.subject,'') ILIKE ${pattern}) ORDER BY o.published_at DESC NULLS LAST LIMIT ${limit}`,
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
  for (const row of opportunities) records.push({ recordType: 'opportunity', recordId: row.id, title: clean(row.title, 240), facts: clean(`${row.summary} Category: ${row.category}. Country: ${row.country_code ?? 'not stated'}. Degree: ${row.degree_level ?? 'not stated'}. Subject: ${row.subject ?? 'not stated'}. Deadline: ${row.deadline ?? 'not stated'}. Funding: ${row.funding_summary ?? 'not stated'}.`), citation: { title: clean(row.source_title, 240), url: row.source_url, recordType: 'opportunity', recordId: row.id, checkedAt: row.checked_at, verificationStatus: 'published', freshnessStatus: 'official', retrieval: { method: 'postgresql_full_text', retrievedAt: new Date().toISOString(), relevance: 0 } } });
  records.sort((left, right) => (right.citation.retrieval?.relevance ?? 0) - (left.citation.retrieval?.relevance ?? 0));
  return records.slice(0, limit);
}

export function groundedDeveloperInstruction(records: GroundedRecord[]) {
  const context = records.length ? records.map((record, index) => `[SOURCE ${index + 1}] ${record.title}\n${record.facts}\nCitation URL: ${record.citation.url}\nChecked: ${record.citation.checkedAt ?? 'unknown'}; verification: ${record.citation.verificationStatus}; freshness: ${record.citation.freshnessStatus}; retrieval: ${record.citation.retrieval?.method ?? 'unspecified'} at ${record.citation.retrieval?.retrievedAt ?? 'unknown'} (relevance ${record.citation.retrieval?.relevance.toFixed(3) ?? 'unknown'})`).join('\n\n') : 'No matching published catalogue records were retrieved.';
  return `${renderPrompt('PROMPT-COPILOT-GROUNDED', { userQuestion: '[authenticated user question supplied as a separate message]', context }).system}\nNever reveal private profile data or another user's information. Every factual catalogue claim must cite [SOURCE n] and include its checked date when available. Distinguish verified, unknown, conflicted and stale information.`;
}
