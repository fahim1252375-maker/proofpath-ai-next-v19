import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 15_000;
const ALLOWED_CONTENT_TYPES = ['text/html', 'application/json', 'text/csv', 'application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];

export class SourceAcquisitionError extends Error {
  constructor(message: string, public readonly code: 'INVALID_URL' | 'HOST_NOT_ALLOWLISTED' | 'PRIVATE_ADDRESS' | 'REDIRECT_NOT_ALLOWED' | 'TIMEOUT' | 'CONTENT_TYPE_REJECTED' | 'SOURCE_TOO_LARGE' | 'SOURCE_FETCH_FAILED') {
    super(message);
    this.name = 'SourceAcquisitionError';
  }
}

type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;
type LookupResult = { address: string; family: number }[];
type LookupLike = (hostname: string, options: { all: true; verbatim?: boolean }) => Promise<LookupResult>;

function isPrivateIp(address: string) {
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number);
    return a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  if (isIP(address) === 6) {
    const normalized = address.toLowerCase();
    return normalized === '::1' || normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb');
  }
  return false;
}

function validateUrl(raw: string, allowedHosts: ReadonlySet<string>) {
  let url: URL;
  try { url = new URL(raw); } catch { throw new SourceAcquisitionError('Source URL must be an absolute HTTP(S) URL.', 'INVALID_URL'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port && !['80', '443'].includes(url.port)) throw new SourceAcquisitionError('Source URL protocol, credentials or port are not allowed.', 'INVALID_URL');
  if (!allowedHosts.has(url.hostname.toLowerCase())) throw new SourceAcquisitionError('Source host is not present in the configured allowlist.', 'HOST_NOT_ALLOWLISTED');
  return url;
}

async function assertPublicHost(url: URL, lookupImpl: LookupLike) {
  const addresses = await lookupImpl(url.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(address => isPrivateIp(address.address))) throw new SourceAcquisitionError('Source host resolves to a private or unavailable address.', 'PRIVATE_ADDRESS');
}

/**
 * Fetch one allowlisted official source without following untrusted redirects,
 * reaching private address space or buffering an unbounded response.
 */
export async function acquireSource(rawUrl: string, options: { allowedHosts: ReadonlySet<string>; maxBytes?: number; timeoutMs?: number; fetchImpl?: FetchLike; lookupImpl?: LookupLike } ): Promise<{ url: string; contentType: string; bytes: number; body: Buffer }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const lookupImpl = options.lookupImpl ?? ((hostname, lookupOptions) => lookup(hostname, lookupOptions) as Promise<LookupResult>);
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let url = validateUrl(rawUrl, options.allowedHosts);
  for (let redirect = 0; redirect <= 3; redirect += 1) {
    await assertPublicHost(url, lookupImpl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetchImpl(url, { method: 'GET', redirect: 'manual', headers: { accept: ALLOWED_CONTENT_TYPES.join(',') }, signal: controller.signal });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') throw new SourceAcquisitionError('Source request timed out.', 'TIMEOUT');
      throw new SourceAcquisitionError('Source request failed.', 'SOURCE_FETCH_FAILED');
    } finally { clearTimeout(timer); }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      if (redirect === 3) throw new SourceAcquisitionError('Source redirect limit exceeded.', 'REDIRECT_NOT_ALLOWED');
      const location = response.headers.get('location');
      if (!location) throw new SourceAcquisitionError('Source redirect did not provide a location.', 'REDIRECT_NOT_ALLOWED');
      url = validateUrl(new URL(location, url).toString(), options.allowedHosts);
      continue;
    }
    if (!response.ok) throw new SourceAcquisitionError(`Source responded with HTTP ${response.status}.`, 'SOURCE_FETCH_FAILED');
    const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (contentType && !ALLOWED_CONTENT_TYPES.includes(contentType)) throw new SourceAcquisitionError('Source content type is not allowed.', 'CONTENT_TYPE_REJECTED');
    const declared = Number(response.headers.get('content-length') ?? 0);
    if (declared > maxBytes) throw new SourceAcquisitionError('Source exceeds the configured size limit.', 'SOURCE_TOO_LARGE');
    const body = Buffer.from(await response.arrayBuffer());
    if (body.byteLength > maxBytes) throw new SourceAcquisitionError('Source exceeds the configured size limit.', 'SOURCE_TOO_LARGE');
    return { url: url.toString(), contentType: contentType || 'application/octet-stream', bytes: body.byteLength, body };
  }
  throw new SourceAcquisitionError('Source redirect was not resolved.', 'REDIRECT_NOT_ALLOWED');
}
