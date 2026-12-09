import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, CircleAlert, FileText, Route, WalletCards } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Card, Eyebrow, StatePanel } from './ui';

type Milestone = { milestone_key: string | null; title: string; status: 'not_started' | 'in_progress' | 'completed' | 'blocked'; module_path: string };
type Readiness = { status: string; missing: string[]; unverified: string[]; conflicts: string[]; nextSteps: string[] };

export function AtlasDashboardGuidance() {
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void Promise.all([
      api<{ milestones: Milestone[] }>('/pathfinder/milestones'),
      api<{ readiness: Readiness }>('/readiness'),
    ]).then(([journey, preparation]) => {
      setMilestones(journey.milestones);
      setReadiness(preparation.readiness);
    }).catch(requestError => setError(requestError instanceof Error ? requestError.message : 'Could not load the journey snapshot.'));
  }, []);

  const summary = useMemo(() => {
    const completed = milestones.filter(item => item.status === 'completed').length;
    const blocked = milestones.filter(item => item.status === 'blocked').length;
    const active = milestones.find(item => item.status === 'in_progress') ?? milestones.find(item => item.status === 'not_started');
    return { completed, blocked, active };
  }, [milestones]);

  if (error) return <div className="page-content atlas-guidance-wrap"><StatePanel tone="error" title="Journey snapshot unavailable" text="The rest of your dashboard remains available. Open Pathfinder to retry the account-scoped journey view." action={<Link className="button button-secondary" to="/app/pathfinder">Open Pathfinder <ArrowRight size={14}/></Link>}/></div>;
  if (!readiness && !milestones.length) return null;

  return <div className="page-content atlas-guidance-wrap"><div className="atlas-guidance-grid"><Card className="atlas-journey-snapshot"><div className="card-heading"><div><Eyebrow>JOURNEY PULSE</Eyebrow><h2>One clear next step.</h2></div><Route size={18}/></div><div className="atlas-journey-stats"><strong>{summary.completed}<small>/16 stages</small></strong><span>{summary.blocked ? `${summary.blocked} blocked stage${summary.blocked === 1 ? '' : 's'} need review.` : 'No blocked stages recorded.'}</span></div><div className="atlas-progress-track"><i style={{ width: `${Math.min(summary.completed / 16 * 100, 100)}%` }}/></div><div className="atlas-guidance-next"><div><small>NEXT RECOMMENDED ACTION</small><b>{summary.active?.title ?? 'Review your Pathfinder plan'}</b><span>{summary.active ? 'This is the first saved stage that is active or not started.' : 'Save a stage status to make the next action explicit.'}</span></div><Link className="button button-secondary" to={summary.active?.module_path ?? '/app/pathfinder'}>Continue <ArrowRight size={14}/></Link></div></Card><Card><div className="card-heading"><div><Eyebrow>PREPARATION SIGNALS</Eyebrow><h2>Evidence before confidence.</h2></div><CircleAlert size={18}/></div><ul className="atlas-signal-list"><li><FileText size={15}/><span><b>{readiness?.missing.length ?? 0} missing preparation items</b><small>Documents and profile fields stay explicit instead of becoming an admission score.</small></span><Link to="/app/readiness" aria-label="Review preparation readiness"><ArrowRight size={14}/></Link></li><li><WalletCards size={15}/><span><b>Budget assumptions remain yours</b><small>Review sourced and estimated values in Study Budget before relying on totals.</small></span><Link to="/app/budget" aria-label="Open Study Budget"><ArrowRight size={14}/></Link></li><li><Check size={15}/><span><b>{readiness?.unverified.length ?? 0} items need verification</b><small>Unknown and conflicting evidence is surfaced for human review.</small></span><Link to="/app/intelligence" aria-label="Open Verified Intelligence"><ArrowRight size={14}/></Link></li></ul></Card></div></div>;
}
