import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { AlertCircle, ArrowUpRight, Check, Search } from 'lucide-react';

export function Button({ children, variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' }) {
  return <button className={`button button-${variant} ${className}`} {...props}>{children}</button>;
}
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) { return <section className={`card ${className}`}>{children}</section>; }
export function Eyebrow({ children }: { children: ReactNode }) { return <div className="eyebrow">{children}</div>; }
export function Field({ label, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return <label className="field"><span>{label}</span><input {...props} />{hint && <small>{hint}</small>}</label>;
}
export function StatePanel({ title, text, tone = 'empty', action }: { title: string; text: string; tone?: 'empty' | 'error' | 'loading'; action?: ReactNode }) {
  const Icon = tone === 'error' ? AlertCircle : tone === 'loading' ? Search : Check;
  return <div className={`state-panel state-${tone}`} role={tone === 'error' ? 'alert' : 'status'}><span className="state-icon"><Icon size={18} /></span><h2>{title}</h2><p>{text}</p>{action}</div>;
}
export function DataTable({ headers, emptyTitle, emptyText }: { headers: string[]; emptyTitle: string; emptyText: string }) {
  return <div className="table-wrap"><table><thead><tr>{headers.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody><tr><td colSpan={headers.length}><StatePanel title={emptyTitle} text={emptyText} /></td></tr></tbody></table></div>;
}
export function SearchField({ value, onChange, placeholder = 'Search opportunities' }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <label className="search-field"><Search size={16} /><input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></label>;
}
export function ArrowLink({ children }: { children: ReactNode }) { return <span className="arrow-link">{children}<ArrowUpRight size={15} /></span>; }
