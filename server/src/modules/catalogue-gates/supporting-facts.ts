import { createHash } from 'node:crypto';
import type { CatalogueType } from './fields.js';
import type { EvidenceState, CycleState } from './evaluator.js';

export type FactKind = 'rule' | 'track' | 'cycle';
export type Fact = { id: string; source_id: string | null; [key: string]: any };
export type SupportingFacts = { rules: Fact[]; tracks: Fact[]; cycles: Fact[] };
export type Queryable = { query: (text: string, values?: any[]) => Promise<{ rows: any[]; rowCount: number | null }> };
function dateOnly(value:unknown):string {
  return value instanceof Date ? value.toISOString().slice(0,10) : String(value??'').slice(0,10);
}

export async function loadSupportingFacts(db: Queryable, type: CatalogueType, id: string): Promise<SupportingFacts> {
  if (type === 'universities') return {rules:[],tracks:[],cycles:[]};
  const ruleWhere = type === 'programs' ? 'r.program_id=$1' : 't.scholarship_id=$1';
  const rules = await db.query(`SELECT r.*,coalesce(r.education_source_id,r.scholarship_source_id) AS source_id,
    coalesce((SELECT json_agg(json_build_object('country_code',c.country_code,'treatment',c.treatment) ORDER BY c.country_code)
      FROM catalogue_eligibility_countries c WHERE c.rule_id=r.id),'[]'::json) AS countries
    FROM catalogue_eligibility_rules r LEFT JOIN scholarship_tracks t ON t.id=r.scholarship_track_id
    WHERE ${ruleWhere} ORDER BY r.created_at,r.id`,[id]);
  if (type === 'programs') return {rules:rules.rows,tracks:[],cycles:[]};
  const tracks = await db.query('SELECT * FROM scholarship_tracks WHERE scholarship_id=$1 ORDER BY created_at,id',[id]);
  const cycles = await db.query('SELECT c.* FROM scholarship_cycles c JOIN scholarship_tracks t ON t.id=c.track_id WHERE t.scholarship_id=$1 ORDER BY c.entry_year DESC NULLS LAST,c.id',[id]);
  return {rules:rules.rows,tracks:tracks.rows,cycles:cycles.rows};
}

// Hash only the facts a reviewer actually saw; status and timestamps change
// when a decision is recorded and must not change the fingerprint.
export function supportingFactHash(kind: FactKind, fact: Fact): string {
  const keys = kind === 'rule'
    ? ['program_id','scholarship_track_id','rule_type','operator','value_state','value_json','value_text','source_id','academic_year','countries']
    : kind === 'track'
      ? ['scholarship_id','track_name','degree_level','provider_category','award_basis','destination_scope','description','source_id']
      : ['track_id','cycle_code','academic_year','entry_year','cycle_status','application_opens_at','application_opens_date','application_closes_at','application_closes_date','deadline_timezone','local_deadline_text','deadline_state','deadline_precision','application_url','source_id'];
  return createHash('sha256').update(JSON.stringify(Object.fromEntries(keys.map(key => [key,fact[key] ?? null])))).digest('hex');
}

export function factIsReviewed(kind: FactKind, fact: Fact, ledger: any[], validSources: Set<string>, reviews: Map<string,any>): boolean {
  const sourceId = String(fact.source_id ?? '');
  const review = reviews.get(sourceId);
  const decision = ledger.find(row => row.reference_type === 'claim' && row.decision_type === 'APPROVE_CLAIM'
    && row.audit_metadata?.supportingKind === kind && row.audit_metadata?.supportingId === fact.id);
  return Boolean(validSources.has(sourceId) && review && decision
    && decision.audit_metadata.sourceId === sourceId
    && decision.audit_metadata.sourceReviewId === review.review_id
    && decision.evidence_sha256 === review.snapshot_sha256
    && decision.audit_metadata.factHash === supportingFactHash(kind,fact)
    && (kind === 'track' ? fact.source_checked_at : fact.verification_status === 'officially_verified'));
}

export function supportingGateState(type: CatalogueType, facts: SupportingFacts, record: Record<string,any>, reviewed: (kind:FactKind,fact:Fact)=>boolean): {bangladeshEvidence:EvidenceState;cycleStatus:CycleState} {
  if (type === 'universities') return {bangladeshEvidence:'not_applicable',cycleStatus:'not_applicable'};
  const countryRules = facts.rules.filter(rule => rule.rule_type === 'citizenship');
  const allRulesReviewed = facts.rules.length > 0 && facts.rules.every(rule => rule.value_state === 'known' && reviewed('rule',rule));
  function countryState(rules: Fact[]): EvidenceState {
    if (!rules.length) return 'unknown';
    const states = rules.map(rule => {
      const countries: Array<{country_code:string;treatment:string}> = Array.isArray(rule.countries) ? rule.countries : [];
      if (rule.operator === 'not_required') return 'not_applicable';
      const bd = countries.find(country => country.country_code.trim() === 'BD');
      if (rule.operator === 'one_of' || rule.operator === 'equals') return bd?.treatment === 'included' ? 'supported' : 'conflict';
      if (rule.operator === 'none_of') return bd?.treatment === 'excluded' ? 'conflict' : countries.length ? 'supported' : 'unknown';
      return 'unknown';
    });
    if (states.includes('conflict')) return 'conflict';
    if (states.includes('unknown')) return 'unknown';
    return states.includes('supported') ? 'supported' : 'not_applicable';
  }
  if (type === 'programs') return {bangladeshEvidence:allRulesReviewed ? countryState(countryRules) : 'unknown',cycleStatus:'not_applicable'};
  const tracksReviewed = facts.tracks.length > 0 && facts.tracks.every(track => reviewed('track',track));
  const trackStates = facts.tracks.map(track => countryState(countryRules.filter(rule => rule.scholarship_track_id === track.id)));
  const bangladeshEvidence: EvidenceState = !allRulesReviewed || !tracksReviewed || trackStates.includes('unknown') ? 'unknown'
    : trackStates.includes('conflict') ? 'conflict' : trackStates.includes('supported') ? 'supported' : 'not_applicable';
  const activeCycles = facts.cycles.filter(cycle => reviewed('cycle',cycle)
    && ['open','upcoming'].includes(cycle.cycle_status)
    && Number(cycle.entry_year) === Number(record.entry_year)
    && cycle.application_url === record.application_url
    && dateOnly(cycle.application_closes_date) === dateOnly(record.deadline)
    && cycle.deadline_state === 'published'
    && dateOnly(cycle.application_closes_date) >= new Date().toISOString().slice(0,10));
  const completeCycles = tracksReviewed && facts.tracks.every(track => activeCycles.some(cycle => cycle.track_id === track.id));
  const cycleStatus: CycleState = !completeCycles ? 'unknown' : activeCycles.some(cycle => cycle.cycle_status === 'open') ? 'open'
    : activeCycles.some(cycle => cycle.cycle_status === 'upcoming') ? 'upcoming' : 'closed';
  return {bangladeshEvidence,cycleStatus};
}
