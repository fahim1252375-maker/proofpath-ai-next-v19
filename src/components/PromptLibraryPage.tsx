import { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, ChevronRight, Filter, ShieldCheck, Sparkles } from 'lucide-react';
import { promptLibrary, type PublicPrompt } from '../data/promptLibrary';

const statusLabel = (status: PublicPrompt['status']) => status.replaceAll('_', ' ');

function PromptDetail({ prompt }: { prompt: PublicPrompt }) {
  return <aside className="prompt-detail" aria-label="Prompt detail">
    <div className="prompt-detail-top"><span className="prompt-kicker">PROMPT DETAIL</span><span className={`prompt-status prompt-status-${prompt.status.toLowerCase()}`}>{statusLabel(prompt.status)}</span></div>
    <h2>{prompt.name}</h2><p className="prompt-detail-id">{prompt.id} · v{prompt.version}</p><p>{prompt.description}</p>
    <div className="prompt-detail-grid"><div><span>Workflow</span><strong>{prompt.workflow}</strong></div><div><span>Provider/model</span><strong>{prompt.provider}{prompt.model ? ` · ${prompt.model}` : ''}</strong></div><div><span>Output contract</span><strong>{prompt.outputSummary}</strong></div><div><span>Required inputs</span><strong>{prompt.requiredVariables.join(', ')}</strong></div></div>
    <section><h3>Safe excerpt</h3><p className="prompt-excerpt">{prompt.systemExcerpt}</p><code>{prompt.userTemplate}</code></section>
    <section><h3><ShieldCheck size={14}/> Safety and grounding</h3><ul>{[...prompt.safetyRules, ...prompt.groundingRequirements].map(item => <li key={item}>{item}</li>)}</ul></section>
    <section><h3>Repository evidence</h3><ul>{prompt.sourceFiles.map(file => <li key={file}><code>{file}</code></li>)}</ul><p className="prompt-eval-ref">Tests: {prompt.evaluationReferences.join(' · ')}</p></section>
  </aside>;
}

export function PromptLibraryPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [selectedId, setSelectedId] = useState(promptLibrary[0]?.id ?? '');
  const categories = useMemo(() => [...new Set(promptLibrary.map(prompt => prompt.category))].sort(), []);
  const filtered = useMemo(() => promptLibrary.filter(prompt => {
    const haystack = `${prompt.id} ${prompt.name} ${prompt.description} ${prompt.category}`.toLowerCase();
    return (!query.trim() || haystack.includes(query.toLowerCase().trim())) && (category === 'all' || prompt.category === category) && (status === 'all' || prompt.status === status);
  }), [category, query, status]);
  const selected = promptLibrary.find(prompt => prompt.id === selectedId) ?? filtered[0] ?? promptLibrary[0];
  return <main className="page-content prompt-library-page">
    <div className="prompt-library-hero"><div><span className="prompt-kicker">PUBLIC ARCHITECTURE / CLOUDCAMP</span><h1>Prompt Library</h1><p>A transparent index of the prompts and deterministic contracts that shape ProofPath AI. Implemented, partial and proposed work are deliberately separated.</p></div><div className="prompt-library-mark"><Sparkles size={22}/><span>{promptLibrary.filter(prompt => prompt.status === 'IMPLEMENTED').length} implemented</span><small>{promptLibrary.length} registered definitions</small></div></div>
    <div className="prompt-library-notice"><BookOpen size={16}/><span>Safe excerpts only. No keys, private student content, credentials or hidden chain-of-thought are exposed. Proposed prompts are not runtime capabilities.</span></div>
    <div className="prompt-library-toolbar"><label><Filter size={14}/><span className="sr-only">Search prompts</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search prompt IDs, names or workflows" /></label><select aria-label="Filter by category" value={category} onChange={event => setCategory(event.target.value)}><option value="all">All categories</option>{categories.map(item => <option key={item}>{item}</option>)}</select><select aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}><option value="all">All statuses</option><option value="IMPLEMENTED">Implemented</option><option value="PARTIALLY_IMPLEMENTED">Partial</option><option value="PROPOSED">Proposed</option></select></div>
    <div className="prompt-library-layout"><section className="prompt-list" aria-label="Prompt definitions">{filtered.length ? filtered.map(prompt => <button type="button" className={`prompt-list-item ${prompt.id === selected?.id ? 'active' : ''}`} key={prompt.id} onClick={() => setSelectedId(prompt.id)}><span className="prompt-list-icon"><CheckCircle2 size={15}/></span><span className="prompt-list-copy"><strong>{prompt.name}</strong><small>{prompt.id} · {prompt.category}</small><span className={`prompt-status prompt-status-${prompt.status.toLowerCase()}`}>{statusLabel(prompt.status)}</span></span><ChevronRight size={15}/></button>) : <div className="prompt-empty">No prompt matches this filter.</div>}</section>{selected && <PromptDetail prompt={selected}/>}</div>
  </main>;
}
