import { useEffect, useState } from 'react';
import { Check, Moon, Settings2, Sun } from 'lucide-react';
import { api } from '../lib/api';
import { Button, Card, Eyebrow } from './ui';

type Theme = 'light' | 'dark' | 'system';

export function WorkspaceThemeControl() {
  const [theme, setTheme] = useState<Theme>('system');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    void api<{ preferences: { theme?: string } }>('/profiles/preferences').then(({ preferences }) => {
      const next = preferences.theme === 'light' || preferences.theme === 'dark' ? preferences.theme : 'system';
      setTheme(next);
      document.documentElement.dataset.theme = next;
    }).catch(error => setNotice(error instanceof Error ? error.message : 'Could not load theme preference.')).finally(() => setLoading(false));
  }, []);

  async function save() {
    setBusy(true);
    setNotice('');
    try {
      await api('/profiles/preferences', { method: 'PUT', body: JSON.stringify({ theme }) });
      document.documentElement.dataset.theme = theme;
      setNotice('Theme preference saved.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not save theme preference.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="page-content atlas-theme-preferences"><Card><div className="card-heading"><div><Eyebrow>ATLAS APPEARANCE</Eyebrow><h2>Make the workspace feel like yours.</h2></div><Settings2 size={19}/></div>{loading ? <p className="empty-inline">Loading your appearance preference…</p> : <><p className="empty-inline">Choose a light, dark or system theme. The selection is saved to your private account and does not change the underlying data or permissions.</p><div className="atlas-theme-options" role="radiogroup" aria-label="Workspace theme"><label className={theme === 'light' ? 'is-selected' : ''}><input type="radio" name="workspace-theme" value="light" checked={theme === 'light'} onChange={() => setTheme('light')}/><Sun size={16}/><span><b>Light</b><small>Warm ivory and navy</small></span></label><label className={theme === 'dark' ? 'is-selected' : ''}><input type="radio" name="workspace-theme" value="dark" checked={theme === 'dark'} onChange={() => setTheme('dark')}/><Moon size={16}/><span><b>Dark</b><small>Low-light navy canvas</small></span></label><label className={theme === 'system' ? 'is-selected' : ''}><input type="radio" name="workspace-theme" value="system" checked={theme === 'system'} onChange={() => setTheme('system')}/><Settings2 size={16}/><span><b>System</b><small>Follow device preference</small></span></label></div><Button onClick={() => void save()} disabled={busy}>{busy ? 'Saving…' : 'Save appearance'} <Check size={14}/></Button></>}{notice && <p className="inline-notice" role="status">{notice}</p>}</Card></div>;
}
