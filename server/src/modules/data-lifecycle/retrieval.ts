export type RetrievalRecord = Record<string, unknown> & { candidate_id?: string; canonical_entity_id?: string };
export type RetrievalQuery = { id: string; query: string; expectedRecordIds: string[]; relevance?: Record<string, number> };
export type RetrievalEvaluationOptions = { limit?: number; sourceSnapshotBytesAvailable?: boolean };

const STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'from', 'this', 'that', 'university', 'programme', 'program', 'question', 'evidence']);
/** A lone generic token (for example “Bangladesh”) is insufficient evidence for a catalogue hit. */
export const MIN_EVIDENCE_SCORE = 10;
const ALIASES: Record<string, string[]> = {
  'ubc': ['british columbia', 'ubc'], 'utoronto': ['toronto scarborough', 'utsc'], 'utoronto-cs': ['toronto scarborough', 'utsc'],
  'unsw-sydney': ['unsw', 'new south wales', 'unsw sydney'], 'unsw-cs': ['unsw', 'new south wales', 'unsw sydney'],
  'tum': ['technical university munich', 'tum'], 'tum-informatics': ['technical university munich', 'tum'],
  'mext-2027-bd': ['mext', 'japanese government scholarship'], 'gks-2027-u': ['gks', 'global korea scholarship'],
  'turkiye-bachelors': ['turkiye scholarships', 'turkey scholarships'], 'stipendium-bd': ['stipendium hungaricum', 'hungaricum'],
};
export function tokenize(value: unknown): string[] { return String(value ?? '').toLocaleLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu)?.filter(token => !STOP_WORDS.has(token)) ?? []; }
function canonicalId(record: RetrievalRecord) { return String(record.candidate_id ?? record.canonical_entity_id ?? ''); }
function fields(record: RetrievalRecord) {
  const id = canonicalId(record);
  return { id: tokenize(id), canonical: tokenize(record.canonical_entity_id), name: tokenize(record.official_name), title: tokenize(record.title), aliases: tokenize((ALIASES[id] ?? []).join(' ')), type: tokenize(record.record_type), country: tokenize(record.country_code), cycle: tokenize(record.current_cycle), eligibility: tokenize(record.bangladesh_eligibility) };
}
function scoreRecord(record: RetrievalRecord, query: string) {
  const queryTokens = tokenize(query); const f = fields(record); const scoreByField = (tokens: string[], weight: number) => queryTokens.filter(token => tokens.includes(token)).length * weight;
  const id = canonicalId(record).toLocaleLowerCase();
  const exact = (queryTokens.includes(id) || (id.includes('-') && queryTokens.join('-').includes(id))) ? 18 : 0;
  const phrase = Object.values(ALIASES[id] ?? []).reduce((sum, alias) => { const aliasTokens = tokenize(alias); return sum + (aliasTokens.length > 0 && aliasTokens.every(token => queryTokens.includes(token)) ? 7 : 0); }, 0);
  const score = scoreByField(f.id, 10) + scoreByField(f.canonical, 8) + scoreByField(f.aliases, 7) + scoreByField(f.name, 6) + scoreByField(f.title, 5) + scoreByField(f.type, 2) + scoreByField(f.country, 2) + scoreByField(f.cycle, 1) + scoreByField(f.eligibility, 1) + exact + phrase;
  return { score, matchedTokens: queryTokens.filter(token => Object.values(f).some(tokens => tokens.includes(token))) };
}
export function retrieveLexicalBaseline(records: RetrievalRecord[], query: string, limit = 5) {
  const queryTokens = tokenize(query);
  return records.map(record => { const tokens = new Set(tokenize([record.candidate_id, record.canonical_entity_id, record.official_name, record.title, record.record_type, record.country_code, record.current_cycle].filter(Boolean).join(' '))); const matched = queryTokens.filter(token => tokens.has(token)); const id = canonicalId(record); const exact = id && query.toLocaleLowerCase().includes(id.toLocaleLowerCase()) ? 3 : 0; return { record, score: matched.length + exact, matchedTokens: matched }; }).filter(item => item.score > 0).sort((a, b) => b.score - a.score || canonicalId(a.record).localeCompare(canonicalId(b.record))).slice(0, limit);
}
export function retrieveLexical(records: RetrievalRecord[], query: string, limit = 5) {
  const ranked = records.map(record => ({ record, ...scoreRecord(record, query) })).filter(item => item.score >= MIN_EVIDENCE_SCORE).sort((a, b) => b.score - a.score || canonicalId(a.record).localeCompare(canonicalId(b.record)));
  const seen = new Set<string>();
  return ranked.filter(item => { const dedupeKey = `${canonicalId(item.record)}|${String(item.record.record_type ?? '')}`; if (seen.has(dedupeKey)) return false; seen.add(dedupeKey); return true; }).slice(0, limit);
}
function ndcg(returned: string[], test: RetrievalQuery, limit: number) { const ideal = test.expectedRecordIds.map(id => test.relevance?.[id] ?? 1).sort((a, b) => b - a).slice(0, limit); const dcg = returned.slice(0, limit).reduce((sum, id, index) => sum + ((test.relevance?.[id] ?? (test.expectedRecordIds.includes(id) ? 1 : 0)) / Math.log2(index + 2)), 0); const idcg = ideal.reduce((sum, grade, index) => sum + grade / Math.log2(index + 2), 0); return idcg ? dcg / idcg : (returned.length === 0 ? 1 : 0); }
export function evaluateRetrieval(records: RetrievalRecord[], queries: RetrievalQuery[], limit = 5, retrieve = retrieveLexical) {
  const started = performance.now();
  const cases = queries.map(test => { const queryStarted = performance.now(); const results = retrieve(records, test.query, limit); const returned = results.map(result => canonicalId(result.record)); const expectedEmpty = test.expectedRecordIds.length === 0; const hits = returned.filter(id => test.expectedRecordIds.includes(id)); const hit = expectedEmpty ? returned.length === 0 : hits.length > 0; const reciprocalRank = hits.length ? 1 / (returned.indexOf(hits[0]) + 1) : (expectedEmpty && returned.length === 0 ? 1 : 0); const citationValid = results.length === 0 || results.every(result => /^https?:\/\//i.test(String(result.record.primary_source_url ?? result.record.source_url ?? ''))); return { ...test, returnedRecordIds: returned, hit, precisionAtK: expectedEmpty ? (returned.length === 0 ? 1 : 0) : hits.length / Math.max(1, returned.length), recallAtK: expectedEmpty ? (returned.length === 0 ? 1 : 0) : hits.length / Math.max(1, test.expectedRecordIds.length), reciprocalRank, ndcgAtK: ndcg(returned, test, limit), citationValid, latencyMs: Number((performance.now() - queryStarted).toFixed(3)) }; });
  const count = cases.length || 1;
  return { schema: 'proofpath.rag.evaluation.v2', mode: retrieve === retrieveLexical ? 'SQL lexical retrieval / improved offline lexical evaluator' : 'SQL lexical retrieval / baseline evaluator', limit, queryCount: cases.length, hitRate: cases.filter(item => item.hit).length / count, meanPrecisionAtK: cases.reduce((sum, item) => sum + item.precisionAtK, 0) / count, meanRecallAtK: cases.reduce((sum, item) => sum + item.recallAtK, 0) / count, mrr: cases.reduce((sum, item) => sum + item.reciprocalRank, 0) / count, meanNdcgAtK: cases.reduce((sum, item) => sum + item.ndcgAtK, 0) / count, citationValidityRate: cases.filter(item => item.citationValid).length / count, meanLatencyMs: cases.reduce((sum, item) => sum + item.latencyMs, 0) / count, durationMs: Number((performance.now() - started).toFixed(3)), cases };
}

function reciprocalRankAtK(returned: string[], expected: string[], limit: number) {
  const rank = returned.slice(0, limit).findIndex(id => expected.includes(id));
  return rank < 0 ? 0 : 1 / (rank + 1);
}
function dcgAtK(returned: string[], test: RetrievalQuery, limit: number) {
  return returned.slice(0, limit).reduce((sum, id, index) => sum + (test.relevance?.[id] ?? (test.expectedRecordIds.includes(id) ? 1 : 0)) / Math.log2(index + 2), 0);
}
function ndcgAtKCorrect(returned: string[], test: RetrievalQuery, limit: number) {
  const ideal = test.expectedRecordIds.map(id => test.relevance?.[id] ?? 1).sort((a, b) => b - a).slice(0, limit);
  const idcg = ideal.reduce((sum, grade, index) => sum + grade / Math.log2(index + 2), 0);
  return idcg === 0 ? 0 : dcgAtK(returned, test, limit) / idcg;
}

/**
 * Methodologically separated offline evaluation. Empty expected IDs are
 * abstention labels and never contribute to answerable retrieval metrics.
 * Precision@k is relevant returned records divided by k (not by the number
 * of records returned), so a short result set is not rewarded as perfect.
 */
export function evaluateSeparatedRetrieval(
  records: RetrievalRecord[],
  queries: RetrievalQuery[],
  retrieve: (records: RetrievalRecord[], query: string, limit?: number) => Array<{ record: RetrievalRecord; score: number; matchedTokens: string[] }> = retrieveLexical,
  options: RetrievalEvaluationOptions = {},
) {
  const limit = options.limit ?? 5;
  const knownIds = new Set(records.map(canonicalId));
  const started = performance.now();
  const cases = queries.map(test => {
    const queryStarted = performance.now();
    const results = retrieve(records, test.query, limit);
    const returned = results.map(result => canonicalId(result.record));
    const answerable = test.expectedRecordIds.length > 0;
    const relevantReturned = returned.filter(id => test.expectedRecordIds.includes(id));
    const citations = results.map(result => {
      const record = result.record;
      const url = String(record.primary_source_url ?? record.source_url ?? '');
      const sha = String(record.primary_snapshot_sha256 ?? record.source_sha256 ?? '');
      return {
        recordId: canonicalId(record),
        idValid: knownIds.has(canonicalId(record)),
        sourceExists: knownIds.has(canonicalId(record)),
        sourceUrlPresent: Boolean(url),
        sha256SyntaxValid: /^[a-f0-9]{64}$/i.test(sha),
        urlAvailability: 'NOT_RUN' as const,
        claimSupport: 'NOT_RUN' as const,
      };
    });
    return {
      id: test.id,
      query: test.query,
      expectedRecordIds: test.expectedRecordIds,
      answerable,
      returnedRecordIds: returned,
      relevantReturnedIds: relevantReturned,
      hitAt5: answerable ? relevantReturned.length > 0 : null,
      precisionAt5: answerable ? relevantReturned.length / limit : null,
      recallAt5: answerable ? relevantReturned.length / Math.max(1, test.expectedRecordIds.length) : null,
      reciprocalRank: answerable ? reciprocalRankAtK(returned, test.expectedRecordIds, limit) : null,
      ndcgAt5: answerable ? ndcgAtKCorrect(returned, test, limit) : null,
      correctAbstention: answerable ? null : returned.length === 0,
      falsePositiveRetrieval: answerable ? null : returned.length > 0,
      unsupportedResult: answerable ? null : returned.length > 0,
      citations,
      latencyMs: Number((performance.now() - queryStarted).toFixed(3)),
    };
  });
  const answerableCases = cases.filter(item => item.answerable);
  const noAnswerCases = cases.filter(item => !item.answerable);
  const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  const allCitations = cases.flatMap(item => item.citations);
  const citationRate = (field: 'idValid' | 'sourceExists' | 'sourceUrlPresent' | 'sha256SyntaxValid') => allCitations.length ? allCitations.filter(citation => citation[field]).length / allCitations.length : null;
  return {
    schema: 'proofpath.rag.separated-evaluation.v1',
    limit,
    queryCount: cases.length,
    answerableQueryCount: answerableCases.length,
    noAnswerQueryCount: noAnswerCases.length,
    answerable: {
      hitRateAt5: average(answerableCases.map(item => item.hitAt5 ? 1 : 0)),
      recallAt5: average(answerableCases.map(item => item.recallAt5 ?? 0)),
      mrr: average(answerableCases.map(item => item.reciprocalRank ?? 0)),
      ndcgAt5: average(answerableCases.map(item => item.ndcgAt5 ?? 0)),
      precisionAt5: average(answerableCases.map(item => item.precisionAt5 ?? 0)),
      meanLatencyMs: average(answerableCases.map(item => item.latencyMs)),
      precisionDefinition: 'mean over answerable queries of relevant returned records divided by k=5; not divided by returned-result count',
    },
    noAnswer: {
      correctAbstentionRate: average(noAnswerCases.map(item => item.correctAbstention ? 1 : 0)),
      falsePositiveRetrievalRate: average(noAnswerCases.map(item => item.falsePositiveRetrieval ? 1 : 0)),
      unsupportedResultRate: average(noAnswerCases.map(item => item.unsupportedResult ? 1 : 0)),
      unsupportedResultDefinition: 'explicit no-answer query that returned at least one record; semantic support is not inferred',
    },
    citations: {
      citationIdValidityRate: citationRate('idValid'),
      sourceExistenceRate: citationRate('sourceExists'),
      sourceUrlPresenceRate: citationRate('sourceUrlPresent'),
      sha256SyntaxValidityRate: citationRate('sha256SyntaxValid'),
      sha256IntegrityRecomputed: options.sourceSnapshotBytesAvailable ? 'NOT_RUN' : 'NOT_RUN',
      urlAvailability: 'NOT_RUN',
      claimToSourceSupport: 'NOT_RUN',
      limitation: 'Only record-ID, URL-presence and SHA-256 syntax checks run offline; source bytes, URL reachability and semantic claim support were not verified.',
    },
    durationMs: Number((performance.now() - started).toFixed(3)),
    cases,
  };
}
