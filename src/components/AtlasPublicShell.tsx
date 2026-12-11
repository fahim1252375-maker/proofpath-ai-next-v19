import { useEffect, useState } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import './atlas-public.css';

export function AtlasBrand({ compact = false }: { compact?: boolean }) {
  return <Link to="/" className="atlas-public-brand"><span className="atlas-public-mark">P</span><span><strong>PROOFPATH</strong>{!compact && <small>ATLAS · GLOBAL EDUCATION INTELLIGENCE</small>}</span></Link>;
}

export function AtlasPublicHeader() {
  const [open, setOpen] = useState(false); const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const links = [['Journey', '#journey'], ['Platform', '#platform'], ['Search', '/search'], ['Universities', '/universities'], ['Programmes', '/programs'], ['Scholarships', '/scholarships'], ['Resources', '/resources'], ['About', '/about'], ['Trust', '#trust']];
  return <header className="atlas-public-header"><AtlasBrand/><nav className={`atlas-public-nav ${open ? 'is-open' : ''}`} aria-label="Public navigation">{links.map(([label, href]) => href.startsWith('#') ? location.pathname === '/' ? <a key={label} href={href} onClick={() => setOpen(false)}>{label}</a> : <Link key={label} to={`/${href}`} onClick={() => setOpen(false)}>{label}</Link> : <Link key={label} to={href} onClick={() => setOpen(false)}>{label}</Link>)}</nav><div className="atlas-public-actions"><Link className="atlas-public-signin" to="/login">Sign in</Link><Link className="atlas-public-cta atlas-public-cta-small" to="/register">Start your path <ArrowUpRight size={14}/></Link><button type="button" className="atlas-public-menu" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? <X size={19}/> : <Menu size={19}/>}</button></div></header>;
}

export function AtlasPublicFooter() {
  return <footer className="atlas-public-footer"><div><AtlasBrand/><p>Research with context. Plan with care.</p></div><div className="atlas-footer-links"><div><small>DISCOVER</small><Link to="/search">Global search</Link><Link to="/universities">Universities</Link><Link to="/programs">Programmes</Link><Link to="/scholarships">Scholarships</Link><Link to="/about">About ProofPath</Link></div><div><small>ACCOUNT</small><Link to="/login">Sign in</Link><Link to="/register">Create account</Link><Link to="/privacy">Privacy notice</Link></div><div><small>DOCUMENTATION</small><Link to="/resources">Official resources</Link><Link to="/docs">Product docs</Link><Link to="/docs/data">Data lifecycle</Link><Link to="/contact">Contact</Link></div></div><div className="atlas-footer-bottom"><span>© 2026 ProofPath AI · Atlas foundation</span><span>No admission or funding guarantees.</span></div></footer>;
}
