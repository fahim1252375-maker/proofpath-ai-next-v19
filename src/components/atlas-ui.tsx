import { useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { Check, ChevronRight, CircleAlert, Clock3, Info, X } from 'lucide-react';

export type AtlasButtonVariant = 'primary' | 'secondary' | 'quiet' | 'ghost';

export function AtlasButton({ children, variant = 'primary', icon, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: AtlasButtonVariant; icon?: ReactNode }) {
  return <button className={`atlas-button atlas-button-${variant} ${className}`.trim()} {...props}><span>{children}</span>{icon}</button>;
}

export function AtlasCard({ children, className = '', eyebrow, title, action }: { children?: ReactNode; className?: string; eyebrow?: ReactNode; title?: ReactNode; action?: ReactNode }) {
  return <section className={`atlas-card ${className}`.trim()}>{(eyebrow || title || action) && <header className="atlas-card-header"><div>{eyebrow && <div className="atlas-eyebrow">{eyebrow}</div>}{title && <h2>{title}</h2>}</div>{action}</header>}{children}</section>;
}

export function AtlasField({ label, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return <label className="atlas-field"><span>{label}</span><input {...props} />{hint && <small>{hint}</small>}</label>;
}

export type AtlasEvidenceTone = 'verified' | 'pending' | 'review' | 'neutral';
export function AtlasEvidence({ tone = 'neutral', children }: { tone?: AtlasEvidenceTone; children: ReactNode }) {
  const Icon = tone === 'verified' ? Check : tone === 'pending' ? Clock3 : tone === 'review' ? CircleAlert : Info;
  return <span className={`atlas-evidence atlas-evidence-${tone}`}><Icon size={13} aria-hidden="true" />{children}</span>;
}

export function AtlasTable({ columns, rows }: { columns: string[]; rows: Array<{ label: string; cells: ReactNode[] }> }) {
  return <div className="atlas-table-wrap" role="region" aria-label="Evidence comparison" tabIndex={0}><table className="atlas-table"><thead><tr><th scope="col">Record</th>{columns.map(column => <th scope="col" key={column}>{column}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.label}><th scope="row">{row.label}</th>{row.cells.map((cell, index) => <td key={`${row.label}-${index}`}>{cell}</td>)}</tr>)}</tbody></table></div>;
}

export function AtlasToast({ message, onClose }: { message: string; onClose: () => void }) {
  return <div className="atlas-toast" role="status" aria-live="polite"><Check size={16} aria-hidden="true" /><span>{message}</span><button type="button" aria-label="Dismiss notification" onClick={onClose}><X size={15} /></button></div>;
}

export function AtlasDialog({ open, title, children, onClose }: { open: boolean; title: string; children: ReactNode; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);
  if (!open) return null;
  return <div className="atlas-dialog-backdrop" role="presentation" onMouseDown={event => { if (event.currentTarget === event.target) onClose(); }}><section className="atlas-dialog" role="dialog" aria-modal="true" aria-labelledby="atlas-dialog-title"><header><div><div className="atlas-eyebrow">ATLAS PREVIEW</div><h2 id="atlas-dialog-title">A calmer way to compare</h2></div><button ref={closeRef} type="button" className="atlas-icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></header><div className="atlas-dialog-body">{children}</div></section></div>;
}
