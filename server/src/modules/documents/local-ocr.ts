import { execFile as execFileCallback } from 'node:child_process';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFile = promisify(execFileCallback);
const MAX_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/tiff', 'image/webp', 'image/bmp']);

export type LocalOcrResult = { text: string; language: string; confidence: number | null; pages: number; pdfPageLimit: number | null; provider: 'tesseract'; confirmed: false; source: 'temporary-file' };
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

/** Run local Tesseract only; PDF OCR is limited to the first five pages. */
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
    const extension = normalizedMime === 'application/pdf' ? '.pdf' : normalizedMime === 'image/png' ? '.png' : normalizedMime === 'image/tiff' ? '.tiff' : normalizedMime === 'image/webp' ? '.webp' : normalizedMime === 'image/bmp' ? '.bmp' : '.jpg';
    const inputPath = path.join(tempRoot, `input${extension}`);
    await writeFile(inputPath, input);
    let imagePaths = [inputPath];
    if (normalizedMime === 'application/pdf') {
      const prefix = path.join(tempRoot, 'page');
      try {
        await execFile('pdftoppm', ['-f', '1', '-l', '5', '-png', '-r', '150', inputPath, prefix], { timeout: options.timeoutMs ?? 15_000, maxBuffer: 64 * 1024 });
        imagePaths = (await readdir(tempRoot)).filter(name => /^page-\d+\.png$/.test(name)).sort((a,b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0])).map(name => path.join(tempRoot,name));
        if (!imagePaths.length) throw new Error('No PDF pages were converted.');
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === 'ENOENT') throw new LocalOcrError('pdftoppm is required for local PDF OCR.', 'OCR_PDF_CONVERTER_UNAVAILABLE');
        if (error instanceof LocalOcrError) throw error;
        throw new LocalOcrError('The local PDF-to-image conversion failed.', 'OCR_FAILED');
      }
    }
    try {
      const pageResults = [] as Array<{text:string;confidence:number|null}>;
      for (const imagePath of imagePaths) {
        const { stdout } = await execFile(binary, [imagePath, 'stdout', '-l', language, '--psm', '3', 'tsv'], { timeout: options.timeoutMs ?? 15_000, maxBuffer: 8 * 1024 * 1024 });
        const text = stdout.split(/\r?\n/).slice(1).map(line => line.split('\t')[11] ?? '').filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
        pageResults.push({text,confidence:parseConfidence(stdout)});
      }
      const text = pageResults.map((page,index)=>page.text?`Page ${index+1}: ${page.text}`:'').filter(Boolean).join('\n').slice(0,20_000);
      const confidences = pageResults.map(page=>page.confidence).filter((value):value is number=>value!==null);
      const confidence = confidences.length ? Number((confidences.reduce((sum,value)=>sum+value,0)/confidences.length).toFixed(3)) : null;
      return { text, language, confidence, pages: imagePaths.length, pdfPageLimit: normalizedMime === 'application/pdf' ? 5 : null, provider: 'tesseract', confirmed: false, source: 'temporary-file' };
    } catch (error) {
      if (error && typeof error === 'object' && 'killed' in error && (error as { killed?: boolean }).killed) throw new LocalOcrError('Local OCR timed out.', 'OCR_TIMEOUT');
      throw new LocalOcrError('Local OCR failed; no extracted value was persisted.', 'OCR_FAILED');
    }
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
}
