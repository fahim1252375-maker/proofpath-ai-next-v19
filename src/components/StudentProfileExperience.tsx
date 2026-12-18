import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowUpRight, Check, Circle, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Button, Card, Eyebrow, StatePanel } from './ui';
import './student-profile.css';

type Profile = {
  displayName: string;
  countryCode: string;
  nationalityCode: string;
  city: string;
  educationLevel: string;
  institution: string;
  graduationYear: string;
  gpa: string;
  gpaScale: string;
  researchInterests: string;
  careerObjectives: string;
};

type CompletionItem = { key: string; label: string; complete: boolean; nextStep: string };
type Completeness = { completed: number; total: number; percentage: number; items: CompletionItem[]; policy: string };
type Props = { children?: ReactNode };

const emptyProfile: Profile = {
  displayName: '', countryCode: '', nationalityCode: '', city: '', educationLevel: '',
  institution: '', graduationYear: '', gpa: '', gpaScale: '', researchInterests: '', careerObjectives: '',
};

export function StudentProfileExperience({ children }: Props) {
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [completeness, setCompleteness] = useState<Completeness | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      const [savedProfile, status] = await Promise.all([
        api<{ profile: Record<string, unknown> | null }>('/profiles/me'),
        api<{ completeness: Completeness }>('/profiles/completeness'),
      ]);
      const saved = savedProfile.profile ?? {};
      setProfile({
        displayName: String(saved.display_name ?? ''), countryCode: String(saved.country_code ?? ''),
        nationalityCode: String(saved.nationality_code ?? ''), city: String(saved.city ?? ''),
        educationLevel: String(saved.education_level ?? ''), institution: String(saved.institution ?? ''),
        graduationYear: String(saved.graduation_year ?? ''), gpa: String(saved.gpa ?? ''),
        gpaScale: String(saved.gpa_scale ?? ''), researchInterests: String(saved.research_interests ?? ''),
        careerObjectives: String(saved.career_objectives ?? ''),
      });
      setCompleteness(status.completeness);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load your profile.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  function update(key: keyof Profile, value: string) {
    setProfile(current => ({ ...current, [key]: value }));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await api('/profiles/me', {
        method: 'PUT',
        body: JSON.stringify({
          displayName: profile.displayName,
          countryCode: profile.countryCode.trim() || null,
          nationalityCode: profile.nationalityCode.trim() || null,
          city: profile.city.trim() || null,
          educationLevel: profile.educationLevel.trim() || null,
          institution: profile.institution.trim() || null,
          graduationYear: profile.graduationYear === '' ? null : Number(profile.graduationYear),
          gpa: profile.gpa === '' ? null : Number(profile.gpa),
          gpaScale: profile.gpaScale === '' ? null : Number(profile.gpaScale),
          researchInterests: profile.researchInterests,
          careerObjectives: profile.careerObjectives,
        }),
      });
      await load();
      setNotice('Your private profile was saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your profile.');
    } finally {
      setBusy(false);
    }
  }

  function field(key: keyof Profile, label: string, type = 'text', help?: string) {
    return <label className="field" key={key}>
      <span>{label}</span>
      <input
        type={type}
        value={profile[key]}
        onChange={event => update(key, event.target.value)}
        maxLength={type === 'number' ? undefined : key === 'displayName' ? 120 : 180}
      />
      {help && <small>{help}</small>}
    </label>;
  }

  return <>
    <div className="page-content student-profile-page">
      <div className="page-heading">
        <div><Eyebrow>YOUR PROFILE · PERSONAL STUDY CONTEXT</Eyebrow><h1>Student profile</h1><p>Keep your academic background and study direction in one private place. Optional fields can be left blank.</p></div>
      </div>
      {error && <StatePanel tone="error" title="Profile needs attention" text={error} action={<Button variant="secondary" onClick={() => void load()}>Try again</Button>} />}
      {loading ? <StatePanel tone="loading" title="Loading your profile" text="Restoring your private study context…" /> : <>
        <Card className="student-profile-completeness">
          <div className="student-profile-progress-heading"><div><Eyebrow>PROFILE CONTEXT</Eyebrow><h2>{completeness?.percentage ?? 0}% complete</h2><p>{completeness?.completed ?? 0} of {completeness?.total ?? 12} optional planning details added</p></div><Target size={20} aria-hidden="true" /></div>
          <progress aria-label="Optional profile context completeness" max={100} value={completeness?.percentage ?? 0} />
          <p className="student-profile-policy">{completeness?.policy ?? 'This is an optional planning guide, not an eligibility assessment.'}</p>
          {completeness && <ul className="student-profile-checklist">{completeness.items.map(item => <li key={item.key} className={item.complete ? 'is-complete' : ''}>{item.complete ? <Check size={15} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />}<span><b>{item.label}</b>{!item.complete && <small>{item.nextStep}</small>}</span></li>)}</ul>}
          <Link className="inline-link student-profile-pathfinder" to="/app/pathfinder">Edit study preferences in Pathfinder <ArrowUpRight size={13} /></Link>
        </Card>

        <Card>
          <form className="profile-form" onSubmit={event => void save(event)}>
            <div className="student-profile-section-heading"><div><Eyebrow>ABOUT YOU</Eyebrow><h2>Personal and academic background</h2></div></div>
            <div className="form-grid">
              {field('displayName', 'Display name')}
              {field('countryCode', 'Country of residence (2-letter code)', 'text', 'For example, BD or CA.')}
              {field('nationalityCode', 'Nationality (2-letter code)', 'text', 'Optional; leave blank if you prefer.')}
              {field('city', 'City')}
              {field('educationLevel', 'Current or most recent education level')}
              {field('institution', 'Previous or current institution')}
              {field('graduationYear', 'Graduation year', 'number')}
              {field('gpa', 'Academic result')}
              {field('gpaScale', 'Grading scale maximum', 'number', 'Use the scale shown by your institution; no conversion is performed.')}
            </div>
            <div className="student-profile-section-heading"><div><Eyebrow>PERSONAL DIRECTION</Eyebrow><h2>Research and career context</h2><p>These notes are private account data. They are not catalogue evidence, shared with workspace members, or sent to Copilot.</p></div></div>
            <div className="student-profile-long-fields">
              <label className="field"><span>Research interests</span><textarea rows={4} maxLength={2000} value={profile.researchInterests} onChange={event => update('researchInterests', event.target.value)} placeholder="What questions or topics would you like to explore?" /></label>
              <label className="field"><span>Career objectives</span><textarea rows={4} maxLength={2000} value={profile.careerObjectives} onChange={event => update('careerObjectives', event.target.value)} placeholder="What kind of work or impact are you aiming for?" /></label>
            </div>
            {notice && <div className="inline-notice" role="status">{notice}</div>}
            <Button disabled={busy}>{busy ? 'Saving…' : 'Save profile'} <Check size={14} /></Button>
          </form>
        </Card>
      </>}
    </div>
    {children}
  </>;
}
