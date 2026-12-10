import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowDownToLine,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileCheck2,
  Filter,
  LockKeyhole,
  Search,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "../auth";
import { api } from "../lib/api";
import { Button, Card, Eyebrow, StatePanel } from "./ui";

type Inventory = {
  persistence_enabled: boolean;
  counts: Record<string, number>;
};
type QueueRow = {
  candidate_id: string;
  entity_id: string;
  record_type: string;
  institution: string;
  programme_or_scholarship: string;
  country_code: string;
  current_cycle: string;
  review_status: string;
  evidence_status: string;
  claim_count: number;
  source_count: number;
  conflict_count: number;
  bangladesh_state: string;
  cycle_state: string;
  missing_evidence: string[];
  import_ready: boolean;
};
type Evidence = {
  claim_id: string;
  candidate_id: string;
  entity_id: string;
  field_name: string;
  claim_value: string;
  source_id: string;
  source_title: string;
  source_url: string;
  retrieval_timestamp_utc: string;
  evidence_excerpt: string;
  evidence_artifact_path: string;
  snapshot_sha256: string;
  verification_status: string;
  conflict_status: string;
};
type Eligibility = {
  candidateId: string;
  assessment_state?: string;
  outcome_reason?: string;
  requirements_remaining?: string;
  documents_needed?: string;
  source_ids?: string;
};
type Scholarship = {
  candidateId: string;
  cycleStatus: string;
  nominationRequirements: string;
  fundingComponents: string;
  closingDate: string;
  missingInformation: string;
  officialInstructions: string;
};
type Duplicate = {
  issue_id: string;
  candidate_id: string;
  historical_entity_ids: string;
  identity_decision: string;
  identity_reason: string;
  unresolved_conflicts: string;
  source_ids: string;
};
type TimelineDecision = {
  decision_id: string;
  reviewer_id: string;
  decision_type: string;
  rationale: string;
  evidence_sha256: string;
  created_at: string;
  supersedes_decision_id: string | null;
};
type Workbench = {
  inventory: Inventory;
  queue: { rows: QueueRow[] };
  evidence: Evidence[];
  eligibility: Eligibility[];
  scholarships: Scholarship[];
  duplicates: Duplicate[];
  decisions: Array<Record<string, string>>;
  validation: { all_pass: boolean };
  persistence: { enabled: boolean; reason: string };
};
type OfflineDecision = {
  draft_id: string;
  reference_type: "claim" | "identity";
  reference_id: string;
  entity_id: string;
  decision:
    | "VERIFIED"
    | "REJECTED"
    | "REQUEST_MORE_EVIDENCE"
    | "DUPLICATE_CONFIRMED"
    | "DISTINCT_IDENTITIES"
    | "INSUFFICIENT_EVIDENCE";
  api_decision:
    | "APPROVE_CLAIM"
    | "REJECT_CLAIM"
    | "REQUEST_MORE_EVIDENCE"
    | "CONFIRM_DUPLICATE"
    | "REJECT_DUPLICATE";
  reviewer_id: string;
  reviewer_name: string;
  source_id: string;
  evidence_sha256: string;
  rationale: string;
  captured_at: string;
  database_written: false;
};

const label = (value: string) => value.replaceAll("_", " ");
const downloadCsv = (rows: Array<Record<string, string>>, filename: string) => {
  const columns = Object.keys(rows[0] ?? {});
  const csv = [
    columns.join(","),
    ...rows.map((row) =>
      columns
        .map((column) => `"${String(row[column] ?? "").replaceAll('"', '""')}"`)
        .join(","),
    ),
  ].join("\n");
  const url = URL.createObjectURL(
    new Blob([`${csv}\n`], { type: "text/csv;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};
const downloadJson = (value: unknown, filename: string) => {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], {
      type: "application/json;charset=utf-8",
    }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};
function Metric({
  name,
  value,
  tone = "",
}: {
  name: string;
  value: number;
  tone?: string;
}) {
  return (
    <div className={`reviewer-metric ${tone}`}>
      <span>{name}</span>
      <strong>{value}</strong>
    </div>
  );
}

function OfflineDecisionComposer({
  claim,
  reviewerId,
  reviewerName,
  onDraft,
}: {
  claim: Evidence;
  reviewerId: string;
  reviewerName: string;
  onDraft: (draft: OfflineDecision) => void;
}) {
  const [decision, setDecision] = useState<OfflineDecision["decision"]>(
    "REQUEST_MORE_EVIDENCE",
  );
  const [rationale, setRationale] = useState("");
  const [status, setStatus] = useState("");
  const apiDecision: OfflineDecision["api_decision"] =
    decision === "VERIFIED"
      ? "APPROVE_CLAIM"
      : decision === "REJECTED"
        ? "REJECT_CLAIM"
        : decision === "DUPLICATE_CONFIRMED"
          ? "CONFIRM_DUPLICATE"
          : decision === "DISTINCT_IDENTITIES"
            ? "REJECT_DUPLICATE"
            : "REQUEST_MORE_EVIDENCE";
  function saveDraft() {
    if (rationale.trim().length < 5 || !reviewerId) return;
    onDraft({
      draft_id: `draft-${crypto.randomUUID()}`,
      reference_type: "claim",
      reference_id: claim.claim_id,
      entity_id: claim.entity_id,
      decision,
      api_decision: apiDecision,
      reviewer_id: reviewerId,
      reviewer_name: reviewerName || "Authenticated reviewer",
      source_id: claim.source_id,
      evidence_sha256: claim.snapshot_sha256,
      rationale: rationale.trim(),
      captured_at: new Date().toISOString(),
      database_written: false,
    });
    setRationale("");
    setStatus("Offline draft captured; no database write occurred.");
  }
  return (
    <div className="reviewer-decision-composer">
      <div>
        <label>
          <span>Draft decision</span>
          <select
            value={decision}
            onChange={(event) =>
              setDecision(event.target.value as OfflineDecision["decision"])
            }
          >
            <option value="VERIFIED">Verified (maps to approve claim)</option>
            <option value="REJECTED">Rejected (maps to reject claim)</option>
            <option value="REQUEST_MORE_EVIDENCE">Request more evidence</option>
            <option value="INSUFFICIENT_EVIDENCE">Insufficient evidence</option>
          </select>
        </label>
        <label>
          <span>Evidence-based rationale</span>
          <textarea
            value={rationale}
            onChange={(event) => setRationale(event.target.value)}
            minLength={5}
            maxLength={4000}
            placeholder="Explain the source and gap you checked…"
          />
        </label>
      </div>
      <Button
        type="button"
        disabled={rationale.trim().length < 5 || !reviewerId}
        onClick={saveDraft}
      >
        Save offline draft
      </Button>
      {status && (
        <p role="status" className="good">
          {status}
        </p>
      )}
      <small>
        Reviewer identity is{" "}
        {reviewerId ? "derived from the authenticated session" : "unavailable"};
        the display name is not an authentication substitute.
      </small>
    </div>
  );
}

function OfflineIdentityDecisionComposer({
  duplicate,
  sourceId,
  sourceHash,
  reviewerId,
  reviewerName,
  onDraft,
}: {
  duplicate: Duplicate;
  sourceId: string;
  sourceHash: string;
  reviewerId: string;
  reviewerName: string;
  onDraft: (draft: OfflineDecision) => void;
}) {
  const [decision, setDecision] = useState<OfflineDecision["decision"]>(
    "REQUEST_MORE_EVIDENCE",
  );
  const [rationale, setRationale] = useState("");
  const [status, setStatus] = useState("");
  const apiDecision: OfflineDecision["api_decision"] =
    decision === "DUPLICATE_CONFIRMED"
      ? "CONFIRM_DUPLICATE"
      : decision === "DISTINCT_IDENTITIES"
        ? "REJECT_DUPLICATE"
        : "REQUEST_MORE_EVIDENCE";
  function saveDraft() {
    if (rationale.trim().length < 5 || !reviewerId || !sourceHash) return;
    onDraft({
      draft_id: `draft-${crypto.randomUUID()}`,
      reference_type: "identity",
      reference_id: duplicate.issue_id,
      entity_id: duplicate.historical_entity_ids,
      decision,
      api_decision: apiDecision,
      reviewer_id: reviewerId,
      reviewer_name: reviewerName || "Authenticated reviewer",
      source_id: sourceId,
      evidence_sha256: sourceHash,
      rationale: rationale.trim(),
      captured_at: new Date().toISOString(),
      database_written: false,
    });
    setRationale("");
    setStatus("Offline identity draft captured; no database write occurred.");
  }
  return (
    <div className="reviewer-decision-composer">
      <div>
        <label>
          <span>Identity decision</span>
          <select
            value={decision}
            onChange={(event) =>
              setDecision(event.target.value as OfflineDecision["decision"])
            }
          >
            <option value="DUPLICATE_CONFIRMED">Duplicate confirmed</option>
            <option value="DISTINCT_IDENTITIES">Distinct identities</option>
            <option value="REQUEST_MORE_EVIDENCE">Request more evidence</option>
            <option value="INSUFFICIENT_EVIDENCE">Insufficient evidence</option>
          </select>
        </label>
        <label>
          <span>Evidence-based rationale</span>
          <textarea
            value={rationale}
            onChange={(event) => setRationale(event.target.value)}
            minLength={5}
            maxLength={4000}
            placeholder="Explain the identity evidence and unresolved conflict…"
          />
        </label>
      </div>
      <Button
        type="button"
        disabled={rationale.trim().length < 5 || !reviewerId || !sourceHash}
        onClick={saveDraft}
      >
        Save identity draft
      </Button>
      {status && (
        <p role="status" className="good">
          {status}
        </p>
      )}
      <small>
        {sourceHash
          ? `Source ${sourceId} · SHA-256 ${sourceHash}`
          : "A trusted source hash is required before export."}
      </small>
    </div>
  );
}

export function CatalogueReviewPage() {
  const { user } = useAuth();
  const [data, setData] = useState<Workbench | null>(null);
  const [timeline, setTimeline] = useState<TimelineDecision[]>([]);
  const [timelineRefresh, setTimelineRefresh] = useState(0);
  const [drafts, setDrafts] = useState<OfflineDecision[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("all");
  const [selectedId, setSelectedId] = useState("");
  const [panel, setPanel] = useState<
    "evidence" | "eligibility" | "scholarship" | "duplicates"
  >("evidence");
  useEffect(() => {
    let active = true;
    void api<Workbench>("/admin/catalogue-review/workbench")
      .then((response) => {
        if (active) {
          setData(response);
          setSelectedId(response.queue.rows[0]?.candidate_id ?? "");
          setError("");
        }
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load the reviewer workbench.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    const firstClaim = data?.evidence.find(
      (claim) => claim.candidate_id === selectedId,
    );
    if (!data?.persistence.enabled || !firstClaim) {
      setTimeline([]);
      return () => {
        active = false;
      };
    }
    void api<{ decisions: TimelineDecision[] }>(
      `/admin/catalogue-review/decisions/claim/${firstClaim.claim_id}`,
    )
      .then((response) => {
        if (active) setTimeline(response.decisions);
      })
      .catch(() => {
        if (active) setTimeline([]);
      });
    return () => {
      active = false;
    };
  }, [data, selectedId, timelineRefresh]);
  const filtered = useMemo(
    () =>
      (data?.queue.rows ?? []).filter((row) => {
        const haystack =
          `${row.candidate_id} ${row.entity_id} ${row.institution} ${row.programme_or_scholarship} ${row.country_code}`.toLowerCase();
        return (
          (!query || haystack.includes(query.toLowerCase())) &&
          (type === "all" || row.record_type === type) &&
          (status === "all" ||
            (status === "conflict"
              ? row.conflict_count > 0
              : row.review_status === status))
        );
      }),
    [data, query, type, status],
  );
  const selected =
    filtered.find((row) => row.candidate_id === selectedId) ?? filtered[0];
  const claims =
    data?.evidence.filter(
      (claim) => claim.candidate_id === selected?.candidate_id,
    ) ?? [];
  const eligibility = data?.eligibility.find(
    (row) => row.candidateId === selected?.candidate_id,
  );
  const scholarship = data?.scholarships.find(
    (row) => row.candidateId === selected?.candidate_id,
  );
  const duplicate = data?.duplicates.find(
    (row) => row.candidate_id === selected?.candidate_id,
  );
  if (!user)
    return (
      <StatePanel
        title="Administrator sign-in required"
        text="This workbench is available only to authorized reviewers."
      />
    );
  if (loading)
    return (
      <div className="reviewer-workbench page-stack">
        <div className="page-heading"><div><Eyebrow>HUMAN REVIEWER WORKSPACE · HISTORICAL SLICE 6.3</Eyebrow><h1>Evidence review</h1><p className="reviewer-dataset-note">Older 12-candidate pilot workbench. This packet is separate from the V19 71-candidate research review.</p></div></div>
        <StatePanel
          title="Loading evidence queue"
          text="Reading the historical Slice 6.3 review packet…"
        />
      </div>
    );
  if (error)
    return (
      <div className="reviewer-workbench page-stack">
        <div className="page-heading"><div><Eyebrow>HUMAN REVIEWER WORKSPACE · HISTORICAL SLICE 6.3</Eyebrow><h1>Evidence review</h1><p className="reviewer-dataset-note">Older 12-candidate pilot workbench. This packet is separate from the V19 71-candidate research review.</p></div></div>
        <StatePanel title="Reviewer workbench unavailable" text={error} />
      </div>
    );
  if (!data)
    return (
      <div className="reviewer-workbench page-stack">
        <div className="page-heading"><div><Eyebrow>HUMAN REVIEWER WORKSPACE · HISTORICAL SLICE 6.3</Eyebrow><h1>Evidence review</h1><p className="reviewer-dataset-note">Older 12-candidate pilot workbench. This packet is separate from the V19 71-candidate research review.</p></div></div>
        <StatePanel
          title="No review packet"
          text="No offline evidence packet was found."
        />
      </div>
    );
  const { inventory } = data;
  const duplicateSourceId = duplicate?.source_ids.split(",")[0]?.trim() ?? "";
  const duplicateSource = duplicateSourceId
    ? data.evidence.find((claim) => claim.source_id === duplicateSourceId)
    : undefined;
  return (
    <div className="reviewer-workbench page-stack">
      <div className="reviewer-heading">
        <div>
          <Eyebrow>HUMAN REVIEWER WORKSPACE · HISTORICAL SLICE 6.3</Eyebrow>
          <h1>Evidence before catalogue promotion</h1>
          <p>
            Review actual claims, source artifacts, Bangladesh assessments and
            identity conflicts. Phase A captures exportable drafts only.
          </p>
        </div>
        <span className="reviewer-readonly">
          <LockKeyhole size={14} /> READ-ONLY · NO DATABASE WRITE
        </span>
      </div>
      <div className="reviewer-safety" role="status">
        <ShieldAlert size={17} />
        <span>
          <b>Offline decision capture is active.</b>{" "}
          {data.persistence.enabled
            ? "The server ledger is available only after a separately authorized persistence phase."
            : data.persistence.reason}
        </span>
      </div>
      <section className="reviewer-metrics" aria-label="Review overview">
        <Metric name="Candidates" value={inventory.counts.candidates} />
        <Metric
          name="Canonical identities"
          value={inventory.counts.canonical_identities}
        />
        <Metric
          name="Pending reviews"
          value={inventory.counts.pending_reviews}
          tone="warn"
        />
        <Metric
          name="Evidence claims"
          value={inventory.counts.evidence_claims}
        />
        <Metric name="Offline drafts" value={drafts.length} tone="warn" />
        <Metric
          name="Published"
          value={inventory.counts.published}
          tone="muted"
        />
      </section>
      <div className="reviewer-layout">
        <Card className="reviewer-queue">
          <div className="card-heading">
            <div>
              <Eyebrow>REVIEW QUEUE</Eyebrow>
              <h2>Candidate explorer</h2>
            </div>
            <Filter size={17} />
          </div>
          <div className="reviewer-filters">
            <label className="reviewer-search">
              <Search size={14} />
              <span className="sr-only">Search candidates</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search institution, programme or ID"
              />
            </label>
            <label>
              <span className="sr-only">Record type</span>
              <select
                value={type}
                onChange={(event) => setType(event.target.value)}
              >
                <option value="all">All types</option>
                <option value="university">Universities</option>
                <option value="programme">Programmes</option>
                <option value="scholarship">Scholarships</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Review status</span>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="all">All states</option>
                <option value="review_required">Review required</option>
                <option value="conflict">Has conflict</option>
              </select>
            </label>
          </div>
          <p className="reviewer-caption">
            {filtered.length} of {data.queue.rows.length} candidates · no
            automatic approval
          </p>
          <div className="reviewer-queue-list">
            {filtered.length ? (
              filtered.map((row) => (
                <button
                  type="button"
                  key={row.candidate_id}
                  className={`reviewer-queue-row ${selected?.candidate_id === row.candidate_id ? "selected" : ""}`}
                  onClick={() => setSelectedId(row.candidate_id)}
                >
                  <span>
                    <b>{row.programme_or_scholarship}</b>
                    <small>
                      {row.institution} · {row.country_code} ·{" "}
                      {label(row.record_type)}
                    </small>
                  </span>
                  <em>
                    {row.conflict_count
                      ? `${row.conflict_count} conflict${row.conflict_count === 1 ? "" : "s"}`
                      : label(row.review_status)}
                  </em>
                </button>
              ))
            ) : (
              <StatePanel
                title="No matching candidates"
                text="Try a broader search or clear the filters."
              />
            )}
          </div>
        </Card>
        <div className="reviewer-detail">
          {selected ? (
            <>
              <Card className="reviewer-summary">
                <div className="card-heading">
                  <div>
                    <Eyebrow>
                      {label(selected.record_type)} · {selected.candidate_id}
                    </Eyebrow>
                    <h2>{selected.programme_or_scholarship}</h2>
                  </div>
                  <span className="reviewer-pending">
                    <Clock3 size={13} /> {label(selected.review_status)}
                  </span>
                </div>
                <p>
                  {selected.institution} · {selected.country_code} ·{" "}
                  {selected.current_cycle}
                </p>
                <div className="reviewer-badges">
                  <span>{selected.claim_count} claims</span>
                  <span>{selected.source_count} sources</span>
                  <span>{label(selected.bangladesh_state)}</span>
                  <span>{selected.cycle_state}</span>
                  <span>
                    {selected.import_ready
                      ? "Import-ready"
                      : "Not import-ready"}
                  </span>
                </div>
                {selected.missing_evidence.length > 0 && (
                  <p className="reviewer-missing">
                    <ShieldAlert size={13} /> Missing or cycle-sensitive:{" "}
                    {selected.missing_evidence.join(", ")}
                  </p>
                )}
              </Card>
              <Card className="reviewer-evidence">
                <div
                  className="reviewer-tabs"
                  role="tablist"
                  aria-label="Review panels"
                >
                  {(
                    [
                      "evidence",
                      "eligibility",
                      "scholarship",
                      "duplicates",
                    ] as const
                  ).map((tab) => (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={panel === tab}
                      className={panel === tab ? "active" : ""}
                      key={tab}
                      onClick={() => setPanel(tab)}
                    >
                      {tab === "evidence"
                        ? "Evidence"
                        : tab === "eligibility"
                          ? "Bangladesh"
                          : tab === "scholarship"
                            ? "Scholarship"
                            : "Duplicates"}
                    </button>
                  ))}
                </div>
                {panel === "evidence" && (
                  <div className="reviewer-claim-list">
                    {claims.length ? (
                      claims.map((claim) => (
                        <article
                          className="reviewer-claim"
                          key={claim.claim_id}
                        >
                          <div className="reviewer-claim-heading">
                            <div>
                              <b>{claim.field_name}</b>
                              <small>
                                {claim.claim_id} ·{" "}
                                {label(claim.verification_status)}
                              </small>
                            </div>
                            <span
                              className={
                                claim.conflict_status === "none"
                                  ? "good"
                                  : "warn"
                              }
                            >
                              {label(claim.conflict_status)}
                            </span>
                          </div>
                          <p>{claim.claim_value}</p>
                          <blockquote>
                            {claim.evidence_excerpt ||
                              "No excerpt retained; request more evidence."}
                          </blockquote>
                          <dl>
                            <div>
                              <dt>Source</dt>
                              <dd>
                                <a
                                  href={claim.source_url}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  {claim.source_title || claim.source_id}{" "}
                                  <ExternalLink size={11} />
                                </a>
                              </dd>
                            </div>
                            <div>
                              <dt>Retrieved</dt>
                              <dd>
                                {new Date(
                                  claim.retrieval_timestamp_utc,
                                ).toLocaleString()}
                              </dd>
                            </div>
                            <div>
                              <dt>Artifact / SHA-256</dt>
                              <dd className="reviewer-hash">
                                {claim.evidence_artifact_path} ·{" "}
                                {claim.snapshot_sha256}
                              </dd>
                            </div>
                          </dl>
                          <OfflineDecisionComposer
                            claim={claim}
                            reviewerId={user.id}
                            reviewerName={user.display_name ?? user.email}
                            onDraft={(draft) =>
                              setDrafts((current) => [...current, draft])
                            }
                          />
                        </article>
                      ))
                    ) : (
                      <StatePanel
                        title="No claims for this candidate"
                        text="The evidence packet has no material claim rows for this identity."
                      />
                    )}
                    {data.persistence.enabled && (
                      <div className="reviewer-timeline">
                        <h3>Persisted decision history (read-only)</h3>
                        {timeline.length ? (
                          timeline.map((decision) => (
                            <article key={decision.decision_id}>
                              <b>{label(decision.decision_type)}</b>
                              <span>
                                {decision.reviewer_id} ·{" "}
                                {new Date(decision.created_at).toLocaleString()}
                              </span>
                              <p>{decision.rationale}</p>
                              <small>
                                Evidence hash {decision.evidence_sha256}
                                {decision.supersedes_decision_id
                                  ? ` · supersedes ${decision.supersedes_decision_id}`
                                  : ""}
                              </small>
                            </article>
                          ))
                        ) : (
                          <p>
                            No persisted decision history for the selected
                            claim.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
                {panel === "eligibility" && (
                  <ReviewInfo
                    title="Bangladesh eligibility"
                    value={
                      eligibility
                        ? `${label(eligibility.assessment_state ?? "review_required")}: ${eligibility.outcome_reason}`
                        : "No Bangladesh assessment applies to this identity."
                    }
                    details={
                      eligibility
                        ? `Remaining: ${eligibility.requirements_remaining} Documents: ${eligibility.documents_needed} Sources: ${eligibility.source_ids}`
                        : "Do not infer HSC equivalence, grade conversion, language outcome or admission."
                    }
                  />
                )}{" "}
                {panel === "scholarship" && (
                  <ReviewInfo
                    title="Scholarship cycle review"
                    value={
                      scholarship
                        ? `${scholarship.cycleStatus}: ${scholarship.officialInstructions}`
                        : "This candidate is not a scholarship record."
                    }
                    details={
                      scholarship
                        ? `Nomination: ${scholarship.nominationRequirements} Funding: ${scholarship.fundingComponents} Closing: ${scholarship.closingDate} Missing: ${scholarship.missingInformation}`
                        : "Review scholarship-specific cycle evidence separately."
                    }
                  />
                )}{" "}
                {panel === "duplicates" && (
                  <ReviewInfo
                    title="Identity and duplicate review"
                    value={
                      duplicate
                        ? label(duplicate.identity_decision)
                        : "No historical duplicate relationship is recorded for this identity."
                    }
                    details={
                      duplicate
                        ? duplicate.identity_reason
                        : "No duplicate decision is required."
                    }
                  >
                    {duplicate && (
                      <OfflineIdentityDecisionComposer
                        duplicate={duplicate}
                        sourceId={duplicateSourceId}
                        sourceHash={duplicateSource?.snapshot_sha256 ?? ""}
                        reviewerId={user.id}
                        reviewerName={user.display_name ?? user.email}
                        onDraft={(draft) =>
                          setDrafts((current) => [...current, draft])
                        }
                      />
                    )}
                  </ReviewInfo>
                )}{" "}
              </Card>
            </>
          ) : (
            <StatePanel
              title="Select a candidate"
              text="Choose a row from the review queue to inspect its evidence."
            />
          )}
        </div>
      </div>
      <Card className="reviewer-next-step">
        <div>
          <Eyebrow>CONTROLLED HANDOFF</Eyebrow>
          <h2>
            Export named reviewer drafts for a separately authorized gate review
          </h2>
          <p>
            Drafts carry the authenticated reviewer ID, exact source hash,
            rationale and timestamp; they remain local to this browser until
            exported.
          </p>
        </div>
        <div className="reviewer-actions">
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              downloadJson(
                { database_written: false, reviewer_id: user.id, drafts },
                "proofpath-slice-6.9-reviewer-decision-drafts.json",
              )
            }
          >
            <ArrowDownToLine size={15} /> Export drafts ({drafts.length})
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!drafts.length}
            onClick={() => setDrafts([])}
          >
            Clear drafts
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              downloadCsv(
                data.decisions,
                "proofpath-slice-6.9-reviewer-decision-template.csv",
              )
            }
          >
            <ArrowDownToLine size={15} /> Download template
          </Button>
        </div>
        <span className="reviewer-validation">
          <CheckCircle2 size={14} /> Offline policy checks{" "}
          {data.validation.all_pass ? "passed" : "need review"} ·
          database_written=false
        </span>
      </Card>
    </div>
  );
}

function ReviewInfo({
  title,
  value,
  details,
  children,
}: {
  title: string;
  value: string;
  details: string;
  children?: ReactNode;
}) {
  return (
    <div className="reviewer-info">
      <div className="reviewer-info-title">
        <FileCheck2 size={17} />
        <h3>{title}</h3>
      </div>
      <p>{value}</p>
      <small>{details}</small>
      <div className="reviewer-info-note">
        <LockKeyhole size={13} /> Pending human review · no decision saved
      </div>
      {children}
    </div>
  );
}
