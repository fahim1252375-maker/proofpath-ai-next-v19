import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../auth';
import { api } from '../lib/api';
import { Button, Card, Eyebrow, StatePanel } from './ui';
import './admin-audit.css';

type AuditEvent = { id:string; actor_id:string|null; action:string; target_type:string; target_id:string|null; metadata:Record<string,unknown>|string; created_at:string };

export function AdminAuditPage(){
 const {user}=useAuth();const [events,setEvents]=useState<AuditEvent[]>([]),[search,setSearch]=useState(''),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const load=useCallback(async()=>{setLoading(true);setError('');try{const result=await api<{events:AuditEvent[]}>('/admin/audit?limit=100');setEvents(result.events)}catch(err){setError(err instanceof Error?err.message:'Could not load audit history.')}finally{setLoading(false)}},[]);
 useEffect(()=>{if(user?.role==='admin')void load();else setLoading(false)},[user?.role,load]);
 const visible=useMemo(()=>{const term=search.trim().toLowerCase();if(!term)return events;return events.filter(event=>`${event.action} ${event.target_type} ${event.target_id??''} ${event.actor_id??''} ${typeof event.metadata==='string'?event.metadata:JSON.stringify(event.metadata)}`.toLowerCase().includes(term))},[events,search]);
 if(user?.role!=='admin')return <div className="page-content"><StatePanel tone="error" title="Administrator access required" text="Platform audit history is restricted to authorized administrators."/></div>;
 return <div className="page-content admin-audit-page"><div className="page-heading"><div><Eyebrow>PLATFORM ADMINISTRATION</Eyebrow><h1>Audit history</h1><p>Review recent administrative and account activity. Metadata is read-only and scoped to administrators.</p></div><Activity size={24}/></div>
  <Card className="admin-audit-toolbar"><label className="admin-audit-search"><Search size={16}/><input aria-label="Search audit events" value={search} maxLength={120} onChange={event=>setSearch(event.target.value)} placeholder="Filter by action, record or actor"/></label><Button variant="secondary" disabled={loading} onClick={()=>void load()}><RefreshCw size={14}/>{loading?'Refreshing…':'Refresh'}</Button></Card>
  {error&&<StatePanel tone="error" title="Audit history unavailable" text={error}/>}
  {loading?<StatePanel tone="loading" title="Loading audit events" text="Reading the latest platform activity…"/>:visible.length?<div className="admin-audit-list" aria-live="polite">{visible.map(event=><Card className="admin-audit-event" key={event.id}><div className="admin-audit-event-head"><div><strong>{event.action}</strong><span>{event.target_type}{event.target_id?` · ${event.target_id}`:''}</span></div><time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString()}</time></div><small>Actor: {event.actor_id??'System or deleted account'}</small><details><summary>Event metadata</summary><pre>{typeof event.metadata==='string'?event.metadata:JSON.stringify(event.metadata,null,2)}</pre></details></Card>)}</div>:<StatePanel title="No matching audit events" text={events.length?'Try a different search term.':'Platform activity will appear here as it is recorded.'}/>}<p className="admin-audit-footnote">Showing up to the latest 100 events. The audit log is read-only from this page.</p>
 </div>;
}
