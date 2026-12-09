import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import type { NextFunction, Request, Response } from 'express';

type WritableChunk = string | Uint8Array;
type WriteCallback = (error?: Error) => void;

function asBuffer(chunk: WritableChunk | null | undefined, encoding?: BufferEncoding): Buffer {
  if (chunk === null || chunk === undefined) return Buffer.alloc(0);
  return Buffer.isBuffer(chunk) ? chunk : typeof chunk === 'string' ? Buffer.from(chunk, encoding) : Buffer.from(chunk);
}
function accepts(req: Request, encoding: string): boolean {
  return (req.get('accept-encoding') ?? '').split(',').some(value => {
    const [name, ...parameters] = value.trim().toLowerCase().split(';').map(part => part.trim());
    if (name !== encoding && name !== '*') return false;
    const quality = parameters.find(parameter => parameter.startsWith('q='));
    return !quality || Number(quality.slice(2)) > 0;
  });
}

function contentTypeCanCompress(contentType: string): boolean {
  return /^(text\/|application\/(javascript|json|manifest|xml|wasm)|image\/svg\+xml)/i.test(contentType);
}

/**
 * Small dependency-free response compressor. SSE and streaming Copilot responses
 * are intentionally excluded so their timing and flush semantics remain intact.
 */
export function responseCompression(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'HEAD' || req.path.includes('/stream') || req.get('accept')?.includes('text/event-stream')) { next(); return; }
  const encoding = accepts(req, 'br') ? 'br' : accepts(req, 'gzip') ? 'gzip' : null;
  if (!encoding) { next(); return; }

  const originalWrite = res.write.bind(res) as unknown as (chunk: WritableChunk, encoding?: BufferEncoding, callback?: WriteCallback) => boolean;
  const originalEnd = res.end.bind(res) as unknown as (chunk?: WritableChunk, encoding?: BufferEncoding, callback?: WriteCallback) => Response;
  const chunks: Buffer[] = [];
  let ended = false;
  const restore = () => {
    res.write = originalWrite as typeof res.write;
    res.end = originalEnd as typeof res.end;
  };
  res.write = ((chunk: WritableChunk, encodingOrCallback?: BufferEncoding | WriteCallback, callback?: WriteCallback) => {
    if (ended) return false;
    chunks.push(asBuffer(chunk, typeof encodingOrCallback === 'string' ? encodingOrCallback : undefined));
    if (typeof encodingOrCallback === 'function') encodingOrCallback();
    else callback?.();
    return true;
  }) as typeof res.write;
  res.end = ((chunk?: WritableChunk, encodingOrCallback?: BufferEncoding | WriteCallback, callback?: WriteCallback) => {
    if (ended) return res;
    ended = true;
    if (chunk !== undefined && typeof encodingOrCallback !== 'function') chunks.push(asBuffer(chunk, encodingOrCallback));
    const contentType = String(res.getHeader('Content-Type') ?? '');
    const cacheControl = String(res.getHeader('Cache-Control') ?? '');
    const body = Buffer.concat(chunks);
    const shouldCompress = res.statusCode !== 204 && res.statusCode !== 304 && body.length >= 512 && contentTypeCanCompress(contentType) && !res.getHeader('Content-Encoding') && !cacheControl.includes('no-transform');
    const encoded = shouldCompress
      ? encoding === 'br'
        ? brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } })
        : gzipSync(body, { level: 6 })
      : body;
    if (shouldCompress) {
      res.setHeader('Content-Encoding', encoding);
      res.vary('Accept-Encoding');
    }
    res.setHeader('Content-Length', encoded.byteLength);
    restore();
    const callbackFn = typeof encodingOrCallback === 'function' ? encodingOrCallback : callback;
    const result = originalEnd(encoded, undefined, callbackFn);
    return result;
  }) as typeof res.end;
  next();
}
