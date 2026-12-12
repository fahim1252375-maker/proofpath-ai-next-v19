import { useEffect, useState } from 'react';
import { useAuth } from '../auth';
import { api } from '../lib/api';
import { Card, Eyebrow, StatePanel } from './ui';

type Readiness = {
  email: { configurationReady: boolean; provider: string; missing: string[]; verification: string };
  ai: { state: string; provider: string; model: string | null; configuredForInvocation: boolean; verification: string };
  universityDiscovery: { enabled: boolean; providerConfigured: boolean; verification: string };
  payments: { checkoutEnabled: boolean; reason: string };
};

export function AdminIntegrationsReadinessPanel() {
  const { user } = useAuth();
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user?.role !== 'admin') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    let active = true;
    api<Readiness>('/admin/integrations/readiness')
      .then(value => { if (active) setReadiness(value); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Integration status is unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.role]);

  if (user?.role !== 'admin') return null;
  if (loading) return <StatePanel tone="loading" title="Checking integration configuration" text="Reading configuration status only; no provider request is made." />;
  if (error || !readiness) return <StatePanel tone="error" title="Integration status unavailable" text={error || 'The administrator status endpoint returned no data.'} />;

  return <section className="card business-integration-readiness" aria-labelledby="integration-readiness-heading">
    <div className="card-heading"><div><Eyebrow>ADMINISTRATION · CONFIGURATION ONLY</Eyebrow><h2 id="integration-readiness-heading">Connected service readiness</h2></div></div>
    <p>These checks report server configuration, not verified delivery, provider access, quota or live service health. This page does not send email or call an external provider.</p>
    <div className="business-analytics-grid">
      <Card><Eyebrow>TRANSACTIONAL EMAIL</Eyebrow><h3>{readiness.email.configurationReady ? 'Configuration present' : 'Not configured'}</h3><p>Provider: {readiness.email.provider}</p>{readiness.email.missing.length > 0 && <small>Missing setting names: {readiness.email.missing.join(', ')}</small>}<small>No email delivery was attempted.</small></Card>
      <Card><Eyebrow>AI PROVIDER</Eyebrow><h3>{readiness.ai.configuredForInvocation ? 'Configuration present' : 'Not configured'}</h3><p>Provider: {readiness.ai.provider}{readiness.ai.model ? ` · ${readiness.ai.model}` : ''}</p><small>Provider account, quota and live invocation are not tested here.</small></Card>
      <Card><Eyebrow>UNIVERSITY DISCOVERY</Eyebrow><h3>{readiness.universityDiscovery.enabled ? 'Feature enabled' : 'Disabled'}</h3><p>No search was executed.</p></Card>
      <Card><Eyebrow>PAYMENTS</Eyebrow><h3>{readiness.payments.checkoutEnabled ? 'Checkout enabled' : 'Checkout disabled'}</h3><p>{readiness.payments.reason}</p></Card>
    </div>
  </section>;
}
