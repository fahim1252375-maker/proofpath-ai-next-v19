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
  const links = [['Product', '/product'], ['Pathways', '#audiences'], ['How it works', '/how-it-works'], ['Students', '/for-students'], ['Agencies', '/for-consultants'], ['Partners', '/for-universities'], ['Pricing', '/pricing'], ['Roadmap', '/roadmap'], ['Catalogue', '/universities'], ['Benchmark', '/benchmark'], ['Trust', '/trust']];
  return <header className="atlas-public-header"><AtlasBrand/><nav className={`atlas-public-nav ${open ? 'is-open' : ''}`} aria-label="Public navigation">{links.map(([label, href]) => href.startsWith('#') ? location.pathname === '/' ? <a key={label} href={href} onClick={() => setOpen(false)}>{label}</a> : <Link key={label} to={`/${href}`} onClick={() => setOpen(false)}>{label}</Link> : <Link key={label} to={href} onClick={() => setOpen(false)}>{label}</Link>)}</nav><div className="atlas-public-actions"><Link className="atlas-public-signin" to="/login">Sign in</Link><Link className="atlas-public-cta atlas-public-cta-small" to="/register">Start your path <ArrowUpRight size={14}/></Link><button type="button" className="atlas-public-menu" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? <X size={19}/> : <Menu size={19}/>}</button></div></header>;
}

export function AtlasPublicFooter() {
  return <footer className="atlas-public-footer"><div><AtlasBrand/><p>Research with context. Plan with care.</p></div><div className="atlas-footer-links"><div><small>EXPLORE</small><Link to="/product">Product</Link><Link to="/how-it-works">How it works</Link><Link to="/for-students">For students</Link><Link to="/universities">Catalogue</Link><Link to="/scholarships">Scholarships</Link><Link to="/benchmark">Product benchmark</Link></div><div><small>PARTNERS</small><Link to="/for-universities">Universities</Link><Link to="/for-consultants">Consultants</Link><Link to="/pricing">Plans</Link><Link to="/roadmap">Product readiness</Link><Link to="/book-demo">Book a demo</Link><Link to="/about">About ProofPath</Link></div><div><small>TRUST & HELP</small><Link to="/trust">Trust and security</Link><Link to="/ai-architecture">AI architecture</Link><Link to="/faq">FAQ</Link><Link to="/privacy">Privacy notice</Link><Link to="/resources">Official resources</Link><Link to="/contact">Contact</Link></div></div><div className="atlas-footer-bottom"><span>© 2026 ProofPath AI · Atlas foundation</span><span>No admission or funding guarantees.</span></div></footer>;
}
