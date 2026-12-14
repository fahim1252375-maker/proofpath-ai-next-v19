import { ArrowUpRight, Building2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import './atlas-campus-diorama.css';

function Building({ className, label }: { className: string; label: string }) {
  return <div className={`atlas-campus-building ${className}`} aria-hidden="true"><div className="atlas-campus-roof"/><div className="atlas-campus-front"><span/></div><div className="atlas-campus-side"/><span className="atlas-campus-building-label">{label}</span></div>;
}

export function AtlasCampusDiorama() {
  return <section className="atlas-campus-feature" aria-labelledby="atlas-campus-title">
    <div className="atlas-campus-copy"><span className="atlas-public-eyebrow"><Building2 size={13} aria-hidden="true"/> GLOBAL OPPORTUNITIES</span><h2 id="atlas-campus-title">A wider world of <em>academic possibility.</em></h2><p>Explore published university and programme records with their available source context. Destination coverage depends on verified catalogue records.</p><Link to="/universities">Explore the university directory <ArrowUpRight size={15} aria-hidden="true"/></Link></div>
    <figure className="atlas-campus-figure"><div className="atlas-campus-stage" aria-hidden="true"><div className="atlas-campus-halo"/><div className="atlas-campus-floor"><i/><i/><i/><i/><i/></div><div className="atlas-campus-path"/><Building className="campus-building-library" label=""/><Building className="campus-building-hall" label=""/><Building className="campus-building-studio" label=""/><Building className="campus-building-tower" label=""/><div className="atlas-campus-light campus-light-one"/><div className="atlas-campus-light campus-light-two"/><div className="atlas-campus-light campus-light-three"/></div><figcaption>Abstract campus architecture · no institution or location represented</figcaption></figure>
  </section>;
}
