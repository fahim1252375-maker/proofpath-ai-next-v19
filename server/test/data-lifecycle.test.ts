import { execFile as execFileCallback } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { parsePdf, parseXlsx } from '../src/modules/data-lifecycle/formats.js';
import { parseCsv, parseHtml, readInput, runIngestion, validateRecord } from '../src/modules/data-lifecycle/pipeline.js';

const execFile = promisify(execFileCallback);

function syntheticTwoPagePdf() {
  const content = 'BT /F1 12 Tf 40 700 Td (Synthetic ProofPath PDF fixture) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << >> /Contents 7 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    '<< /Length 0 >>\nstream\n\nendstream',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

describe('offline data lifecycle pipeline', () => {
  it('parses quoted CSV values and preserves fields', () => {
    expect(parseCsv('candidate_id,source_url\nabc,"https://example.invalid/a,b"')).toEqual([{ candidate_id: 'abc', source_url: 'https://example.invalid/a,b' }]);
  });

  it('reports malformed identifiers and hashes without writing a database', () => {
    const findings = validateRecord({ candidate_id: 'x', source_url: 'javascript:bad', sha256: 'not-a-hash' }, 'fixture.csv', 2);
    expect(findings.map(finding => finding.code)).toEqual(['INVALID_SOURCE_URL', 'INVALID_SHA256']);
  });

  it('parses a bounded HTML table and decodes Unicode safely', () => {
    const html = '<table><tr><th>candidate_id</th><th>official_name</th></tr><tr><td>bd-1</td><td>ঢাকা &amp; Global</td></tr></table>';
    expect(parseHtml(html)).toEqual([{ candidate_id: 'bd-1', official_name: 'ঢাকা & Global' }]);
  });

  it('reads HTML as an offline input format and preserves database_written=false', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'proofpath-lifecycle-html-'));
    try {
      await writeFile(path.join(root, 'fixture.html'), '<table><tr><th>source_id</th><th>source_url</th></tr><tr><td>source-1</td><td>https://example.invalid/source</td></tr></table>');
      const result = await runIngestion(root, ['fixture.html']);
      expect(result.run.inputs[0].format).toBe('html');
      expect(result.run.metrics.parsedRowCount).toBe(1);
      expect(result.run.databaseWritten).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('runs a real in-memory fixture through parse, normalize, quality and lineage stages', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'proofpath-lifecycle-'));
    try {
      await writeFile(path.join(root, 'fixture.csv'), 'candidate_id,country_code,source_url,snapshot_sha256\nabc,bd,https://example.invalid/source,aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\nabc,BD,https://example.invalid/source,bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n');
      const result = await runIngestion(root, ['fixture.csv']);
      expect(result.run.databaseWritten).toBe(false);
      expect(result.run.metrics.parsedRowCount).toBe(2);
      expect(result.run.metrics.normalizedRowCount).toBe(2);
      expect(result.run.metrics.duplicateFindingCount).toBe(1);
      expect(result.lineage.some(item => item.normalizedValue === 'BD')).toBe(true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('parses a synthetic XLSX workbook with a selected worksheet', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'proofpath-xlsx-fixture-'));
    try {
      await writeFile(path.join(root, '[Content_Types].xml'), '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
      await execFile('/bin/mkdir', ['-p', path.join(root, 'xl', '_rels'), path.join(root, 'xl', 'worksheets')]);
      await writeFile(path.join(root, 'xl', 'workbook.xml'), '<?xml version="1.0"?><workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Candidates" sheetId="1" r:id="rId1"/></sheets></workbook>');
      await writeFile(path.join(root, 'xl', '_rels', 'workbook.xml.rels'), '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="worksheet"/></Relationships>');
      await writeFile(path.join(root, 'xl', 'worksheets', 'sheet1.xml'), '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>candidate_id</t></is></c><c r="B1" t="inlineStr"><is><t>country_code</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>synthetic-1</t></is></c><c r="B2" t="inlineStr"><is><t>BD</t></is></c></row></sheetData></worksheet>');
      const fixture = path.join(root, 'fixture.xlsx');
      await execFile('/usr/bin/zip', ['-q', '-r', fixture, '[Content_Types].xml', 'xl'], { cwd: root });
      const records = await parseXlsx(await readFile(fixture), 'Candidates');
      expect(records).toEqual([{ candidate_id: 'synthetic-1', country_code: 'BD' }]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('extracts page-level text from a self-contained synthetic PDF and flags scanned pages', async () => {
    const pages = await parsePdf(syntheticTwoPagePdf());
    expect(pages.length).toBeGreaterThan(0);
    expect(pages.every(page => page.page_number > 0 && page.page_count === pages.length)).toBe(true);
    expect(pages.some(page => page.page_text.length > 0)).toBe(true);
    expect(pages.some(page => page.scanned_pdf_detected)).toBe(true);
  });

  it('routes XLSX and PDF inputs through the offline failure-safe boundary', async () => {
    const xlsx = await readInput(process.cwd(), 'missing-fixture.xlsx');
    const pdf = await readInput(process.cwd(), 'missing-fixture.pdf');
    expect(xlsx.input).toMatchObject({ format: 'xlsx', status: 'failed' });
    expect(pdf.input).toMatchObject({ format: 'pdf', status: 'failed' });
  });
});
