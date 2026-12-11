import { Router } from 'express';
import { requireAuth } from '../../auth.js';
import { asyncRoute, forbidden, query } from '../../lib.js';
import { buildResearchPersistencePayload, loadResearchReviewPacket } from './packet.js';

type Candidate = {
  stableKey: string;
  canonicalId: string;
  recordType: 'university' | 'programme' | 'scholarship';
  displayName: string;
  countryCode: string;
  parentId: string;
  sources: Array<Record<string, unknown>>;
  fieldEvidence: Array<Record<string, unknown>>;
};
type StoredRecord = { stable_key: string; review_state: string; normalized_record: Record<string, unknown> };
type PublicSource = { title: string; publisher: string | null; url: string };
type PublicFact = { label: string; value: string; sourceUrl: string | null };

export function isStudentPreviewAllowed(role: string | undefined, email: string | undefined, allowlist: string | undefined) {
  if (role !== 'student' || !email) return false;
  const allowed = new Set((allowlist ?? '').split(',').map((item) => item.trim().toLowerCase()).filter(Boolean));
  return allowed.has(email.trim().toLowerCase());
}

function publicHttpsUrl(value: unknown) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url.toString();
  } catch { return null; }
}

const text = (value: unknown, max = 400) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const publicFactKeys: Record<string, string> = {
  city: 'City',
  institution_type: 'Institution type',
  degree_level: 'Degree level',
  degree_scope: 'Degree scope',
  subject: 'Subject',
  duration: 'Duration',
  duration_months: 'Duration (months)',
  tuition: 'Tuition',
  tuition_amount: 'Tuition amount',
  teaching_language: 'Teaching language',
  application_url: 'Application page',
  deadline: 'Deadline',
  funding: 'Funding',
  funding_coverage: 'Funding coverage',
  award_amount: 'Award amount',
};

export function sanitizeCandidate(candidate: Candidate, index: number, universityByCanonicalId: Map<string, Candidate>) {
  const previewId = `${candidate.recordType}-${String(index + 1).padStart(3, '0')}`;
  const parent = candidate.recordType === 'programme' ? universityByCanonicalId.get(candidate.parentId) : undefined;
  const sourceById = new Map<string, PublicSource>();
  for (const source of candidate.sources ?? []) {
    const url = publicHttpsUrl(source.canonical_url ?? source.source_url ?? source.url);
    if (!url) continue;
    const title = text(source.page_title ?? source.title, 200);
    if (!title) continue;
    sourceById.set(text(source.source_id ?? source.id), { title, publisher: text(source.publisher ?? source.official_organization, 180) || null, url });
  }
  const facts: PublicFact[] = [];
  const seen = new Set<string>();
  for (const evidence of candidate.fieldEvidence ?? []) {
    const key = text(evidence.field_key ?? evidence.field_name).toLowerCase();
    const label = publicFactKeys[key];
    const value = text(evidence.supporting_claim ?? evidence.field_value, 500);
    if (!label || !value || seen.has(key)) continue;
    seen.add(key);
    const source = sourceById.get(text(evidence.source_id));
    facts.push({ label, value, sourceUrl: source?.url ?? null });
  }
  const sources = [...sourceById.values()].slice(0, 12);
  const ownCountry = text(candidate.countryCode, 2).toUpperCase();
  const parentCountry = text(parent?.countryCode, 2).toUpperCase();
  return {
    previewId,
    type: candidate.recordType,
    title: text(candidate.displayName, 240) || 'Candidate title not stated',
    countryCode: ownCountry || parentCountry || null,
    countryBasis: ownCountry ? 'candidate-stated' : parentCountry ? 'derived-from-candidate-university' : 'not-specified',
    parentPreviewId: parent ? `university-${String([...universityByCanonicalId.values()].indexOf(parent) + 1).padStart(3, '0')}` : null,
    parentName: parent ? text(parent.displayName, 240) : null,
    facts: facts.slice(0, 40),
    sources,
    status: 'review-required' as const,
    notice: 'Candidate information only. This record has not been formally verified or published.',
  };
}

export const studentResearchPreviewRouter = Router();
studentResearchPreviewRouter.use(requireAuth, (req, _res, next) => {
  if (!isStudentPreviewAllowed(req.user?.role, req.user?.email, process.env.RESEARCH_CANDIDATE_PREVIEW_STUDENT_EMAILS)) {
    return next(forbidden('Catalogue preview is available only to allowlisted Student test accounts.'));
  }
  next();
});

async function readStagedCandidates(): Promise<ReturnType<typeof sanitizeCandidate>[]> {
  const [packet, payload] = await Promise.all([loadResearchReviewPacket(), buildResearchPersistencePayload()]);
  const batches = await query<{ id: string; status: string }>`SELECT id,status FROM ingestion_batches WHERE idempotency_key=${payload.idempotencyKey} LIMIT 1`;
  if (!batches[0]) throw Object.assign(new Error('The reviewed candidate packet is not staged for preview.'), { status: 404 });
  if (batches[0].status !== 'review_required') throw Object.assign(new Error('The staged candidate packet is not in its private review-only state.'), { status: 503 });
  const rows = await query<StoredRecord>`SELECT stable_key,review_state,normalized_record FROM ingestion_records WHERE batch_id=${batches[0].id} ORDER BY stable_key`;
  if (rows.length !== 71 || packet.candidates.length !== 71) throw Object.assign(new Error('The staged candidate inventory is unavailable for preview.'), { status: 503 });
  const counts = await query<{ source_count:number; record_count:number; lineage_count:number; quality_count:number }>`SELECT
    (SELECT count(*)::int FROM ingestion_source_artifacts WHERE batch_id=${batches[0].id}) AS source_count,
    (SELECT count(*)::int FROM ingestion_records WHERE batch_id=${batches[0].id}) AS record_count,
    (SELECT count(*)::int FROM ingestion_lineage l JOIN ingestion_records r ON r.id=l.record_id WHERE r.batch_id=${batches[0].id}) AS lineage_count,
    (SELECT count(*)::int FROM ingestion_quality_findings WHERE batch_id=${batches[0].id}) AS quality_count`;
  if (counts[0]?.source_count !== 9 || counts[0]?.record_count !== 71 || counts[0]?.lineage_count !== 813 || counts[0]?.quality_count !== 161) {
    throw Object.assign(new Error('The staged research evidence counts do not match the reviewed preview packet.'), { status: 503 });
  }
  const byKey = new Map(rows.map((row) => [row.stable_key, row]));
  for (const candidate of packet.candidates as Candidate[]) {
    const stored = byKey.get(candidate.stableKey);
    if (!stored || stored.review_state !== 'review_required' || text(stored.normalized_record?.canonicalId) !== candidate.canonicalId) {
      throw Object.assign(new Error('The staged candidate inventory no longer matches the verified preview packet.'), { status: 503 });
    }
  }
  const typed = packet.candidates as Candidate[];
  const universities = typed.filter((item) => item.recordType === 'university');
  if (universities.length !== 30 || typed.filter((item) => item.recordType === 'programme').length !== 25
    || typed.filter((item) => item.recordType === 'scholarship').length !== 16) {
    throw Object.assign(new Error('The staged candidate categories do not match the verified inventory.'), { status: 503 });
  }
  const byCanonicalId = new Map(universities.map((item) => [item.canonicalId, item]));
  const typeIndex = new Map<string, number>();
  return typed.map((candidate) => {
    const index = typeIndex.get(candidate.recordType) ?? 0;
    typeIndex.set(candidate.recordType, index + 1);
    return sanitizeCandidate(candidate, index, byCanonicalId);
  });
}

studentResearchPreviewRouter.get('/', asyncRoute(async (_req, res) => {
  const candidates = await readStagedCandidates();
  const type = typeof _req.query.type === 'string' ? _req.query.type : '';
  const q = typeof _req.query.q === 'string' ? _req.query.q.trim().toLowerCase().slice(0, 120) : '';
  const allowedType = ['university', 'programme', 'scholarship'].includes(type) ? type : '';
  const filtered = candidates.filter((candidate) => (!allowedType || candidate.type === allowedType)
    && (!q || `${candidate.title} ${candidate.countryCode ?? ''} ${candidate.parentName ?? ''} ${candidate.facts.map((fact) => fact.value).join(' ')}`.toLowerCase().includes(q)));
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ preview: true, label: 'PREVIEW — Candidate information, not yet formally verified or published.', candidates: filtered, total: filtered.length, counts: { universities: 30, programmes: 25, scholarships: 16, total: 71 } });
}));

studentResearchPreviewRouter.get('/:previewId', asyncRoute(async (req, res) => {
  const candidates = await readStagedCandidates();
  const candidate = candidates.find((item) => item.previewId === req.params.previewId);
  if (!candidate) throw Object.assign(new Error('Candidate preview record not found.'), { status: 404 });
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ preview: true, label: 'PREVIEW — Candidate information, not yet formally verified or published.', candidate });
}));
