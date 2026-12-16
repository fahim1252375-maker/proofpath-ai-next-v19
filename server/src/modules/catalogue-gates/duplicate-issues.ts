import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { CatalogueType } from './fields.js';
import type { Queryable } from './supporting-facts.js';

export type HistoricalDuplicate = {
  issue_id:string; candidate_id:string; canonical_entity_id:string; historical_entity_ids:string;
  identity_reason:string; unresolved_conflicts:string; source_ids:string;
};
const manifestPath=path.resolve(process.cwd(),'catalogue/research/global/execution-slice-6.3-reviewer-workbench-20261207/duplicate_review_matrix.json');
export function duplicateIssueHash(issue:HistoricalDuplicate) {
  return createHash('sha256').update(JSON.stringify(issue)).digest('hex');
}
export async function loadDuplicateIssues(db:Queryable,type:CatalogueType,id:string,label:string) {
  let issues:HistoricalDuplicate[];
  try { issues=JSON.parse(await readFile(manifestPath,'utf8')) as HistoricalDuplicate[]; }
  catch { throw Object.assign(new Error('Historical duplicate manifest is unavailable; publication is blocked.'),{status:503,code:'DUPLICATE_MANIFEST_UNAVAILABLE'}); }
  if(!Array.isArray(issues))throw Object.assign(new Error('Historical duplicate manifest is invalid.'),{status:503,code:'DUPLICATE_MANIFEST_UNAVAILABLE'});
  const column=type==='universities'?'university_id':type==='programs'?'program_id':'scholarship_id';
  const keys=(await db.query(`SELECT external_key FROM catalogue_external_keys WHERE ${column}=$1`,[id])).rows;
  const identities=new Set([id,label,...keys.map(k=>String(k.external_key))].map(v=>v.trim().toLowerCase()));
  const decisions=(await db.query("SELECT DISTINCT ON (reference_id) id,reference_id,decision_type,evidence_sha256,audit_metadata FROM reviewer_decision_ledger WHERE entity_id=$1 AND reference_type='duplicate' ORDER BY reference_id,created_at DESC,id DESC",[id])).rows;
  const linked=new Set(decisions.map(d=>d.audit_metadata?.issueId).filter(Boolean));
  return {all:issues,decisions,linked:issues.filter(issue=>linked.has(issue.issue_id)
    || [issue.candidate_id,issue.canonical_entity_id,...String(issue.historical_entity_ids??'').split('|')]
      .some(value=>value&&identities.has(value.trim().toLowerCase())))};
}
