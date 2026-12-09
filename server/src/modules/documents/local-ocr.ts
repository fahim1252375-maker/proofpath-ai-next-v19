import { execFile as execFileCallback } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFile = promisify(execFileCallback);
const MAX_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/tiff', 'image/webp', 'image/bmp']);

export type LocalOcrResult = { text: string; language: string; confidence: number | null; pages: number; provider: 'tesseract'; confirmed: false; source: 'temporary-file' };
export type LocalOcrErrorCode = 'OCR_INPUT_TOO_LARGE' | 'OCR_UNSUPPORTED_MIME' | 'OCR_ENGINE_UNAVAILABLE' | 'OCR_LANGUAGE_UNAVAILABLE' | 'OCR_PDF_CONVERTER_UNAVAILABLE' | 'OCR_TIMEOUT' | 'OCR_FAILED';

export class LocalOcrError extends Error {
  constructor(message: string, public readonly code: LocalOcrErrorCode) { super(message); this.name = 'LocalOcrError'; }
}

export async function detectLocalOcr(binary = 'tesseract') {
  try {
    const { stdout } = await execFile(binary, ['--version'], { timeout: 3000, maxBuffer: 64 * 1024 });
    return { available: true, binary, version: stdout.split('\n')[0] ?? 'unknown' };
  } catch {
    return { available: false, binary, version: null };
  }
}

async function availableLanguages(binary: string) {
  try {
    const { stdout } = await execFile(binary, ['--list-langs'], { timeout: 3000, maxBuffer: 64 * 1024 });
    return new Set(stdout.split(/\r?\n/).map(value => value.trim()).filter(Boolean));
  } catch {
    return new Set<string>();
  }
}

function parseConfidence(tsv: string) {
  const values = tsv.split(/\r?\n/).slice(1).map(line => line.split('\t')[10]).map(value => Number(value)).filter(value => Number.isFinite(value) && value >= 0);
  return values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length / 100).toFixed(3)) : null;
}

/** Run local Tesseract only; no network, provider or profile write is performed. */
export async function extractLocalOcr(input: Buffer, mimeType: string, language = 'eng', options: { binary?: string; timeoutMs?: number } = {}): Promise<LocalOcrResult> {
  if (input.byteLength > MAX_BYTES) throw new LocalOcrError('OCR input exceeds the 10 MB safety limit.', 'OCR_INPUT_TOO_LARGE');
  const normalizedMime = mimeType.toLowerCase().split(';')[0].trim();
  if (!IMAGE_TYPES.has(normalizedMime) && normalizedMime !== 'application/pdf') throw new LocalOcrError('Only PDF and common image inputs are accepted by local OCR.', 'OCR_UNSUPPORTED_MIME');
  const binary = options.binary ?? 'tesseract';
  const engine = await detectLocalOcr(binary);
  if (!engine.available) throw new LocalOcrError('Tesseract is not installed or not executable in this environment.', 'OCR_ENGINE_UNAVAILABLE');
  const languages = await availableLanguages(binary);
  for (const requested of language.split('+')) if (languages.size && !languages.has(requested)) throw new LocalOcrError(`Tesseract language data is unavailable: ${requested}.`, 'OCR_LANGUAGE_UNAVAILABLE');
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'proofpath-ocr-'));
  try {
    const extension = normalizedMime === 'application/pdf' ? '.pdf' : normalizedMime === 'image/png' ? '.png' : normalizedMime === 'image/tiff' ? '.tiff' : '.jpg';
    const inputPath = path.join(tempRoot, `input${extension}`);
    await writeFile(inputPath, input);
    let imagePath = inputPath;
    if (normalizedMime === 'application/pdf') {
      const prefix = path.join(tempRoot, 'page');
      try { await execFile('pdftoppm', ['-f', '1', '-singlefile', '-png', inputPath, prefix], { timeout: options.timeoutMs ?? 15_000, maxBuffer: 64 * 1024 }); } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === 'ENOENT') throw new LocalOcrError('pdftoppm is required for local PDF OCR.', 'OCR_PDF_CONVERTER_UNAVAILABLE');
        throw new LocalOcrError('The local PDF-to-image conversion failed.', 'OCR_FAILED');
      }
      imagePath = `${prefix}.png`;
    }
    try {
      const { stdout } = await execFile(binary, [imagePath, 'stdout', '-l', language, '--psm', '3', 'tsv'], { timeout: options.timeoutMs ?? 30_000, maxBuffer: 8 * 1024 * 1024 });
      const text = stdout.split(/\r?\n/).slice(1).map(line => line.split('\t')[11] ?? '').filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      return { text, language, confidence: parseConfidence(stdout), pages: 1, provider: 'tesseract', confirmed: false, source: 'temporary-file' };
    } catch (error) {
      if (error && typeof error === 'object' && 'killed' in error && (error as { killed?: boolean }).killed) throw new LocalOcrError('Local OCR timed out.', 'OCR_TIMEOUT');
      throw new LocalOcrError('Local OCR failed; no extracted value was persisted.', 'OCR_FAILED');
    }
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
}
