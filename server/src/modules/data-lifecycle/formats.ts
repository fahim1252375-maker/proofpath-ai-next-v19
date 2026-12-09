import { execFile as execFileCallback } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { PDFParse } from 'pdf-parse';

const execFile = promisify(execFileCallback);
export const MAX_IMPORT_BYTES = 25 * 1024 * 1024;
const COMMAND_TIMEOUT_MS = 5_000;

export class DataFormatError extends Error {
  constructor(message: string, public readonly code: string) {
    super(message);
    this.name = 'DataFormatError';
  }
}

function assertSize(buffer: Buffer) {
  if (buffer.byteLength > MAX_IMPORT_BYTES) throw new DataFormatError(`Input exceeds the ${MAX_IMPORT_BYTES / 1024 / 1024} MB safety limit.`, 'INPUT_TOO_LARGE');
}

function decodeXml(value: string) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) => String.fromCodePoint(Number.parseInt(code, 16)));
}

function attribute(tag: string, name: string) {
  return tag.match(new RegExp(`\\b${name}=["']([^"']*)["']`, 'i'))?.[1] ?? '';
}

function columnNumber(cellReference: string) {
  const letters = cellReference.match(/^[A-Z]+/i)?.[0].toUpperCase() ?? '';
  let result = 0;
  for (const letter of letters) result = result * 26 + letter.charCodeAt(0) - 64;
  return Math.max(1, result);
}

function xmlText(xml: string) {
  return decodeXml(xml.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

async function unzipEntry(file: string, entry: string) {
  if (!/^(?:xl|docProps)\/[A-Za-z0-9._/-]+$/.test(entry) || entry.includes('..')) throw new DataFormatError('Unsafe XLSX package entry was requested.', 'UNSAFE_PACKAGE_ENTRY');
  try {
    const result = await execFile('/usr/bin/unzip', ['-p', file, entry], { timeout: COMMAND_TIMEOUT_MS, maxBuffer: 12 * 1024 * 1024 });
    return result.stdout;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not read XLSX package entry.';
    throw new DataFormatError(message, 'XLSX_PACKAGE_READ_FAILED');
  }
}

type XlsxSheet = { name: string; path: string };

async function listSheets(file: string): Promise<XlsxSheet[]> {
  const workbook = await unzipEntry(file, 'xl/workbook.xml');
  const relationships = await unzipEntry(file, 'xl/_rels/workbook.xml.rels').catch(() => '');
  const relationshipMap = new Map<string, string>();
  for (const match of relationships.matchAll(/<Relationship\b([^>]*)\/>/gi)) {
    const tag = match[1];
    const id = attribute(tag, 'Id');
    const target = attribute(tag, 'Target').replace(/^\//, '').replace(/^xl\//, '');
    if (id && target) relationshipMap.set(id, target.startsWith('worksheets/') ? `xl/${target}` : `xl/${target}`);
  }
  const sheets: XlsxSheet[] = [];
  for (const match of workbook.matchAll(/<sheet\b([^>]*)\/?>(?:<\/sheet>)?/gi)) {
    const tag = match[1];
    const name = decodeXml(attribute(tag, 'name')) || `Sheet${sheets.length + 1}`;
    const relationship = relationshipMap.get(attribute(tag, 'r:id')) ?? `xl/worksheets/sheet${sheets.length + 1}.xml`;
    sheets.push({ name, path: relationship });
  }
  return sheets;
}

/**
 * Parse a bounded XLSX package using the platform unzip utility rather than
 * evaluating workbook XML or accepting arbitrary ZIP paths. The first sheet
 * is selected by default; callers can select a named sheet explicitly.
 */
export async function parseXlsx(buffer: Buffer, requestedSheet?: string): Promise<Record<string, unknown>[]> {
  assertSize(buffer);
  if (buffer.subarray(0, 2).toString() !== 'PK') throw new DataFormatError('XLSX input is not a ZIP package.', 'INVALID_XLSX_PACKAGE');
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'proofpath-xlsx-'));
  const file = path.join(tempRoot, 'input.xlsx');
  try {
    await writeFile(file, buffer, { mode: 0o600 });
    const sheets = await listSheets(file);
    if (!sheets.length) throw new DataFormatError('XLSX workbook contains no worksheets.', 'XLSX_NO_SHEETS');
    const sheet = (requestedSheet ? sheets.find(item => item.name === requestedSheet) : sheets[0]);
    if (!sheet) throw new DataFormatError(`XLSX sheet not found: ${requestedSheet}`, 'XLSX_SHEET_NOT_FOUND');
    const sharedStringsXml = await unzipEntry(file, 'xl/sharedStrings.xml').catch(() => '');
    const sharedStrings = [...sharedStringsXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/gi)].map(match => xmlText(match[1]));
    const worksheet = await unzipEntry(file, sheet.path);
    const rows: string[][] = [];
    for (const rowMatch of worksheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/gi)) {
      const row: string[] = [];
      for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>|<c\b([^>]*)\/>/gi)) {
        const tag = cellMatch[1] ?? cellMatch[3] ?? '';
        const body = cellMatch[2] ?? '';
        const index = columnNumber(attribute(tag, 'r')) - 1;
        const type = attribute(tag, 't');
        const inline = body.match(/<is\b[^>]*>([\s\S]*?)<\/is>/i)?.[1];
        const raw = inline !== undefined ? xmlText(inline) : xmlText(body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/i)?.[1] ?? '');
        const value = type === 's' ? (sharedStrings[Number(raw)] ?? '') : type === 'b' ? raw === '1' : raw;
        while (row.length <= index) row.push('');
        row[index] = String(value);
      }
      if (row.some(value => value.trim())) rows.push(row);
    }
    if (rows.length < 2) return [];
    const headers = rows[0].map((header, index) => header.trim() || `column_${index + 1}`);
    return rows.slice(1).map(row => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ''])));
  } finally {
    await rm(tempRoot, { recursive: true, force: true }).catch(() => undefined);
  }
}

export type PdfPageRecord = { page_number: number; page_text: string; page_count: number; scanned_pdf_detected: boolean };

/** Extract text and page-level lineage from a PDF without invoking OCR. */
export async function parsePdf(buffer: Buffer): Promise<PdfPageRecord[]> {
  assertSize(buffer);
  if (buffer.subarray(0, 5).toString() !== '%PDF-') throw new DataFormatError('PDF input does not have a valid PDF header.', 'INVALID_PDF');
  const parser = new PDFParse({ data: buffer, verbosity: 0 });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      parser.getText({}),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new DataFormatError('PDF text extraction timed out.', 'PDF_TIMEOUT')), COMMAND_TIMEOUT_MS); }),
    ]);
    const pages = result.pages ?? [];
    return pages.map(page => ({ page_number: page.num, page_text: page.text.normalize('NFKC').trim(), page_count: pages.length, scanned_pdf_detected: !page.text.trim() }));
  } catch (error) {
    if (error instanceof DataFormatError) throw error;
    throw new DataFormatError(error instanceof Error ? error.message : 'PDF text extraction failed.', 'PDF_EXTRACTION_FAILED');
  } finally {
    if (timer) clearTimeout(timer);
    await parser.destroy().catch(() => undefined);
  }
}
