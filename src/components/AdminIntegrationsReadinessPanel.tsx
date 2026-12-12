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

type AiUsage = {
  windowDays: number;
  usage: Array<{
    provider: string;
    model: string;
    status: 'completed' | 'cancelled' | 'error';
    requests: number;
    input_tokens: number;
    output_tokens: number;
    neurons_used: string | number;
    estimated_cost_usd: string | number;
  }>;
};

export function AdminIntegrationsReadinessPanel() {
  const { user } = useAuth();
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [usage, setUsage] = useState<AiUsage | null>(null);
  const [usageUnavailable, setUsageUnavailable] = useState(false);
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
    Promise.all([
      api<Readiness>('/admin/integrations/readiness'),
      api<AiUsage>('/admin/copilot/usage').catch(() => null),
    ])
      .then(([value, metrics]) => {
        if (!active) return;
        setReadiness(value);
        setUsage(metrics);
        setUsageUnavailable(metrics === null);
      })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Integration status is unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.role]);

  if (user?.role !== 'admin') return null;
  if (loading) return <StatePanel tone="loading" title="Checking integration configuration" text="Reading configuration status only; no provider request is made." />;
  if (error || !readiness) return <StatePanel tone="error" title="Integration status unavailable" text={error || 'The administrator status endpoint returned no data.'} />;

  const usageRows = usage?.usage ?? [];
  const totalRequests = usageRows.reduce((total, row) => total + Number(row.requests || 0), 0);
  const failedRequests = usageRows.filter(row => row.status === 'error').reduce((total, row) => total + Number(row.requests || 0), 0);
  const inputTokens = usageRows.reduce((total, row) => total + Number(row.input_tokens || 0), 0);
  const outputTokens = usageRows.reduce((total, row) => total + Number(row.output_tokens || 0), 0);
  const neurons = usageRows.reduce((total, row) => total + Number(row.neurons_used || 0), 0);
  const estimatedProviderCost = usageRows.filter(row => row.provider === 'openai').reduce((total, row) => total + Number(row.estimated_cost_usd || 0), 0);

  return <section className="card business-integration-readiness" aria-labelledby="integration-readiness-heading">
    <div className="card-heading"><div><Eyebrow>ADMINISTRATION · CONFIGURATION ONLY</Eyebrow><h2 id="integration-readiness-heading">Connected service readiness</h2></div></div>
    <p>These checks report server configuration, not verified delivery, provider access, quota or live service health. This page does not send email or call an external provider.</p>
    <div className="business-analytics-grid">
      <Card><Eyebrow>TRANSACTIONAL EMAIL</Eyebrow><h3>{readiness.email.configurationReady ? 'Configuration present' : 'Not configured'}</h3><p>Provider: {readiness.email.provider}</p>{readiness.email.missing.length > 0 && <small>Missing setting names: {readiness.email.missing.join(', ')}</small>}<small>No email delivery was attempted.</small></Card>
      <Card><Eyebrow>AI PROVIDER</Eyebrow><h3>{readiness.ai.configuredForInvocation ? 'Configuration present' : 'Not configured'}</h3><p>Provider: {readiness.ai.provider}{readiness.ai.model ? ` · ${readiness.ai.model}` : ''}</p><small>Provider account, quota and live invocation are not tested here.</small></Card>
      <Card><Eyebrow>UNIVERSITY DISCOVERY</Eyebrow><h3>{readiness.universityDiscovery.enabled ? 'Feature enabled' : 'Disabled'}</h3><p>No search was executed.</p></Card>
      <Card><Eyebrow>PAYMENTS</Eyebrow><h3>{readiness.payments.checkoutEnabled ? 'Checkout enabled' : 'Checkout disabled'}</h3><p>{readiness.payments.reason}</p></Card>
    </div>
    <Card className="ai-operations-card">
      <div className="card-heading"><div><Eyebrow>AI OPERATIONS · LAST {usage?.windowDays ?? 30} DAYS</Eyebrow><h3>Recorded provider usage</h3></div></div>
      {usageUnavailable ? <p>Usage metrics are unavailable. The protected usage API or its database migration may not be ready.</p> : usageRows.length === 0 ? <p>No AI requests are recorded in this period.</p> : <>
        <div className="ai-operations-summary" aria-label="Aggregated AI usage totals">
          <div><span>Requests</span><strong>{totalRequests.toLocaleString()}</strong></div>
          <div><span>Errors</span><strong>{failedRequests.toLocaleString()}</strong></div>
          <div><span>Input tokens</span><strong>{inputTokens.toLocaleString()}</strong></div>
          <div><span>Output tokens</span><strong>{outputTokens.toLocaleString()}</strong></div>
          <div><span>Reported neurons</span><strong>{neurons.toLocaleString(undefined, { maximumFractionDigits: 3 })}</strong></div>
          {estimatedProviderCost > 0 && <div><span>OpenAI estimated cost</span><strong>USD {estimatedProviderCost.toFixed(4)}</strong></div>}
        </div>
        <ul className="ai-operations-breakdown">{usageRows.map((row, index) => <li key={`${row.provider}-${row.model}-${row.status}-${index}`}><span>{row.provider} · {row.model} · {row.status}</span><strong>{Number(row.requests).toLocaleString()}</strong></li>)}</ul>
        <small>Aggregated server records only. OpenAI cost is an application estimate; provider billing and account-wide quota are not verified here.</small>
      </>}
    </Card>
  </section>;
}
