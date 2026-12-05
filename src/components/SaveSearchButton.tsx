import { useState } from 'react';
import { BookmarkPlus } from 'lucide-react';
import { api } from '../lib/api';
import { Button } from './ui';

export type DiscoveryType = 'opportunities' | 'scholarships' | 'universities' | 'programs';

export function SaveSearchButton({ searchType, filters }: { searchType: DiscoveryType; filters: Record<string, string> }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function save() {
    const name = window.prompt('Name this saved search:');
    if (name === null) return;
    if (name.trim().length < 2) {
      setMessage('Use at least two characters for the search name.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await api('/research/saved-searches', {
        method: 'POST',
        body: JSON.stringify({ name, searchType, filters }),
      });
      setMessage('Search saved. Automatic alerts are not enabled.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save this search.');
    } finally {
      setBusy(false);
    }
  }

  return <span className="save-search-control">
    <Button type="button" variant="secondary" disabled={busy} onClick={() => void save()}>
      <BookmarkPlus size={14}/>{busy ? 'Saving…' : 'Save search'}
    </Button>
    {message && <span className="inline-notice" role="status">{message}</span>}
  </span>;
}
