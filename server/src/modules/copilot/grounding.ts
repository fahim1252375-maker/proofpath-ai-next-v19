export type GroundedCitation = {
  title: string;
  url: string;
  recordType: 'opportunity' | 'programme' | 'scholarship';
  recordId: string;
  checkedAt: string | null;
  verificationStatus: string;
  freshnessStatus: string;
};

export type GroundedRecord = {
  recordType: GroundedCitation['recordType'];
  recordId: string;
  title: string;
  facts: string;
  citation: GroundedCitation;
};

import { renderPrompt } from '../prompts/registry.js';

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
  const [opportunities, programmes, scholarships] = await Promise.all([
    query<any>`SELECT o.id,o.title,o.summary,o.category,o.country_code,o.degree_level,o.subject,o.deadline,o.funding_summary,s.url AS source_url,s.title AS source_title,s.checked_at,s.source_type FROM opportunities o JOIN LATERAL (SELECT url,title,checked_at,source_type FROM opportunity_sources WHERE opportunity_id=o.id AND source_type='official' ORDER BY checked_at DESC NULLS LAST,created_at DESC LIMIT 1) s ON true WHERE o.status='published' AND (o.expires_at IS NULL OR o.expires_at>now()) AND (o.deadline IS NULL OR o.deadline>=current_date) AND (o.title ILIKE ${pattern} OR o.summary ILIKE ${pattern} OR coalesce(o.subject,'') ILIKE ${pattern}) ORDER BY o.published_at DESC NULLS LAST LIMIT ${limit}`,
    query<any>`SELECT p.id,p.official_title,p.degree_level,p.subject,p.entry_year,p.tuition_amount,p.tuition_currency,p.tuition_period,u.official_name AS university_name,u.country_code,s.url AS source_url,s.title AS source_title,s.checked_at,s.freshness_status,p.verification_status FROM academic_programs p JOIN universities u ON u.id=p.university_id JOIN LATERAL (SELECT url,title,checked_at,freshness_status FROM university_sources WHERE program_id=p.id AND source_type='official' ORDER BY checked_at DESC NULLS LAST,created_at DESC LIMIT 1) s ON true WHERE p.status='published' AND u.status='published' AND (p.official_title ILIKE ${pattern} OR p.subject ILIKE ${pattern} OR u.official_name ILIKE ${pattern}) ORDER BY p.published_at DESC NULLS LAST LIMIT ${limit}`,
    query<any>`SELECT s.id,s.title,s.organization,s.summary,s.degree_level,s.subject,s.deadline,s.funding_coverage,s.country_code,src.url AS source_url,src.title AS source_title,src.checked_at,src.freshness_status,s.verification_status FROM scholarships s JOIN LATERAL (SELECT url,title,checked_at,freshness_status FROM scholarship_sources WHERE scholarship_id=s.id AND source_type='official' ORDER BY checked_at DESC NULLS LAST,created_at DESC LIMIT 1) src ON true WHERE s.status='published' AND (s.deadline IS NULL OR s.deadline>=current_date) AND (s.title ILIKE ${pattern} OR s.organization ILIKE ${pattern} OR coalesce(s.subject,'') ILIKE ${pattern}) ORDER BY s.published_at DESC NULLS LAST LIMIT ${limit}`,
  ]);
  const records: GroundedRecord[] = [];
  for (const row of opportunities) records.push({ recordType: 'opportunity', recordId: row.id, title: clean(row.title, 240), facts: clean(`${row.summary} Category: ${row.category}. Country: ${row.country_code ?? 'not stated'}. Degree: ${row.degree_level ?? 'not stated'}. Subject: ${row.subject ?? 'not stated'}. Deadline: ${row.deadline ?? 'not stated'}. Funding: ${row.funding_summary ?? 'not stated'}.`), citation: { title: clean(row.source_title, 240), url: row.source_url, recordType: 'opportunity', recordId: row.id, checkedAt: row.checked_at, verificationStatus: 'published', freshnessStatus: 'official' } });
  for (const row of programmes) records.push({ recordType: 'programme', recordId: row.id, title: clean(row.official_title, 240), facts: clean(`${row.official_title} at ${row.university_name}. Degree: ${row.degree_level}. Subject: ${row.subject}. Country: ${row.country_code}. Entry year: ${row.entry_year ?? 'not stated'}. Duration/tuition: ${row.tuition_amount ?? 'not stated'} ${row.tuition_currency ?? ''} per ${row.tuition_period ?? 'listed period'}.`), citation: { title: clean(row.source_title, 240), url: row.source_url, recordType: 'programme', recordId: row.id, checkedAt: row.checked_at, verificationStatus: row.verification_status, freshnessStatus: row.freshness_status } });
  for (const row of scholarships) records.push({ recordType: 'scholarship', recordId: row.id, title: clean(row.title, 240), facts: clean(`${row.title} by ${row.organization}. Degree: ${row.degree_level}. Subject: ${row.subject ?? 'not stated'}. Country scope: ${row.country_code ?? 'not stated'}. Deadline: ${row.deadline ?? 'not stated'}. Coverage: ${row.funding_coverage ?? 'not stated'}.`), citation: { title: clean(row.source_title, 240), url: row.source_url, recordType: 'scholarship', recordId: row.id, checkedAt: row.checked_at, verificationStatus: row.verification_status, freshnessStatus: row.freshness_status } });
  return records.slice(0, limit);
}

export function groundedDeveloperInstruction(records: GroundedRecord[]) {
  const context = records.length ? records.map((record, index) => `[SOURCE ${index + 1}] ${record.title}\n${record.facts}\nCitation URL: ${record.citation.url}\nChecked: ${record.citation.checkedAt ?? 'unknown'}; verification: ${record.citation.verificationStatus}; freshness: ${record.citation.freshnessStatus}`).join('\n\n') : 'No matching published catalogue records were retrieved.';
  return `${renderPrompt('PROMPT-COPILOT-GROUNDED', { userQuestion: '[authenticated user question supplied as a separate message]', context }).system}\nNever reveal private profile data or another user's information. Every factual catalogue claim must cite [SOURCE n] and include its checked date when available. Distinguish verified, unknown, conflicted and stale information.`;
}
