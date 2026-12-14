export type EmailProviderState = { configured: boolean; provider: string; message: string; missing?: string[] };
export type EmailDelivery = EmailProviderState & { status: 'sent' | 'not_configured' | 'failed'; messageId?: string; errorCode?: string };
type EmailMessage = { to: string; subject: string; text: string; html?: string };
type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

function firstNonEmpty(...values: Array<string | undefined>) {
  for (const value of values) {
    const normalized = value?.trim();
    if (normalized) return normalized;
  }
  return '';
}

function providerKey(env: NodeJS.ProcessEnv, provider: string) {
  return firstNonEmpty(env.EMAIL_API_KEY, provider === 'brevo' ? env.BREVO_API_KEY : provider === 'resend' ? env.RESEND_API_KEY : undefined);
}

function parseSender(value: string) {
  const match = value.match(/^(.*?)\s*<([^>]+)>$/);
  return match ? { name: match[1].trim(), email: match[2].trim() } : { name: '', email: value.trim() };
}

export function emailProviderState(env: NodeJS.ProcessEnv = process.env): EmailProviderState {
  const provider = (env.EMAIL_PROVIDER ?? '').trim().toLowerCase();
  const key = providerKey(env, provider);
  const from = (env.EMAIL_FROM ?? '').trim();
  if (provider === 'mailpit' && from) return { configured: true, provider, message: 'Mailpit local SMTP/API testing is configured; messages remain on the local test host.' };
  if (provider === 'brevo' && key && from) return { configured: true, provider, message: 'Brevo transactional email is configured server-side; sender verification and delivery remain deployment-owned.' };
  if (provider === 'resend' && key && from) return { configured: true, provider, message: 'Resend transactional email is configured server-side; delivery remains deployment-owned.' };
  if (provider && !['brevo', 'resend', 'mailpit', 'unconfigured'].includes(provider)) return { configured: false, provider: 'unconfigured', missing: ['EMAIL_PROVIDER'], message: `Unsupported email provider “${provider}”. Choose resend, brevo or mailpit; delivery remains disabled.` };
  if (provider && provider !== 'unconfigured') {
    const missing: string[] = [];
    if (!key) missing.push(provider === 'brevo' ? 'BREVO_API_KEY' : provider === 'resend' ? 'RESEND_API_KEY or EMAIL_API_KEY' : 'EMAIL_API_KEY');
    if (!from) missing.push('EMAIL_FROM');
    return { configured: false, provider: 'unconfigured', missing, message: `Email provider “${provider}” is declared but ${missing.join(' and ') || 'its configuration'} is missing. Delivery remains disabled.` };
  }
  return { configured: false, provider: 'unconfigured', message: 'Transactional email is not configured in this environment. No verification or recovery token is logged or returned.' };
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function emailTemplate(kind: 'verification' | 'recovery' | 'password_changed' | 'security_alert' | 'reminder', title: string, body: string) {
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body).replace(/\r?\n/g, '<br>');
  const footer = kind === 'reminder' ? 'You received this reminder because email notifications are enabled in your ProofPath preferences.' : 'ProofPath account security notification. If you did not request this, sign in and change your password.';
  const safeFooter = escapeHtml(footer);
  return {
    subject: `ProofPath · ${title}`,
    text: body,
    html: `<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><title>${safeTitle}</title></head><body><div lang="en" dir="ltr" style="font-family:Arial,sans-serif;color:#202922;line-height:1.5"><h1>${safeTitle}</h1><p>${safeBody}</p><p style="color:#53635a;font-size:13px">${safeFooter}</p></div></body></html>`,
    kind,
  };
}

function requestFor(provider: string, message: EmailMessage, from: string, apiKey: string, base: string, replyTo: string | undefined, idempotencyKey?: string) {
  const sender = parseSender(from);
  if (provider === 'brevo') {
    return {
      url: `${base}/smtp/email`,
      headers: { 'api-key': apiKey, 'content-type': 'application/json' },
      body: {
        sender: sender.name ? sender : { email: sender.email },
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
        htmlContent: message.html ?? message.text,
        ...(replyTo ? { replyTo: { email: replyTo } } : {}),
      },
    };
  }
  if (provider === 'resend') {
    return {
      url: `${base}/emails`,
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) },
      body: { from, to: [message.to], subject: message.subject, text: message.text, html: message.html },
    };
  }
  const mailpitSender = parseSender(from);
  return {
    url: `${base}/api/v1/send`,
    headers: { 'content-type': 'application/json' },
    body: { From: mailpitSender.name ? { Name: mailpitSender.name, Email: mailpitSender.email } : { Email: mailpitSender.email }, To: [{ Email: message.to }], Subject: message.subject, Text: message.text, HTML: message.html ?? '' },
  };
}

export async function sendTransactionalEmail(message: EmailMessage, env: NodeJS.ProcessEnv = process.env, fetchImpl: FetchLike = fetch, idempotencyKey?: string): Promise<EmailDelivery> {
  const state = emailProviderState(env);
  if (!state.configured) return { ...state, status: 'not_configured' };
  const defaultBase = state.provider === 'brevo' ? 'https://api.brevo.com/v3' : state.provider === 'mailpit' ? 'http://127.0.0.1:8025' : 'https://api.resend.com';
  const base = (env.EMAIL_BASE_URL ?? defaultBase).replace(/\/$/, '');
  const timeoutMs = Math.max(1000, Math.min(30000, Number(env.EMAIL_TIMEOUT_MS) || 8000));
  const apiKey = providerKey(env, state.provider);
  const from = (env.EMAIL_FROM ?? '').trim();
  const replyTo = (env.EMAIL_REPLY_TO ?? '').trim() || undefined;
  let lastCode = 'EMAIL_PROVIDER_ERROR';
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const request = requestFor(state.provider, message, from, apiKey, base, replyTo, idempotencyKey);
      const response = await fetchImpl(request.url, { method: 'POST', headers: request.headers, body: JSON.stringify(request.body), signal: controller.signal });
      if (response.ok) {
        const data = await response.json().catch(() => ({})) as { id?: string; ID?: string; messageId?: string };
        return { ...state, status: 'sent', messageId: data.messageId ?? data.id ?? data.ID };
      }
      lastCode = response.status === 429 ? 'EMAIL_RATE_LIMITED' : response.status >= 500 ? 'EMAIL_PROVIDER_UNAVAILABLE' : 'EMAIL_PROVIDER_REJECTED';
      if (response.status < 500 && response.status !== 429) break;
      await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)));
    } catch (error) {
      lastCode = error instanceof Error && error.name === 'AbortError' ? 'EMAIL_PROVIDER_TIMEOUT' : 'EMAIL_PROVIDER_NETWORK_ERROR';
    } finally {
      clearTimeout(timer);
    }
  }
  return { ...state, status: 'failed', errorCode: lastCode, message: 'Transactional email delivery failed; no token or message content was logged.' };
}
