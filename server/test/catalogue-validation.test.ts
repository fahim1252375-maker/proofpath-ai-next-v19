import { describe, expect, it } from 'vitest';
import { canonicalManifestHash, parseCsv, sha256, validateBundleRow } from '../src/modules/catalogue-operations/bundle-utils.js';
import { isIanaTimeZone, isIsoAlpha2CountryCode, isSupportedCurrencyCode, validDeadlineInstant } from '../src/modules/catalogue-operations/validation.js';

describe('global catalogue validation',()=>{
  it('accepts current ISO country, supported currency and IANA zone values',()=>{
    expect(isIsoAlpha2CountryCode('BD')).toBe(true);
    expect(isIsoAlpha2CountryCode('TW')).toBe(true);
    expect(isIsoAlpha2CountryCode('QZ')).toBe(false);
    expect(isIsoAlpha2CountryCode('UK')).toBe(false);
    expect(isSupportedCurrencyCode('BDT')).toBe(true);
    expect(isSupportedCurrencyCode('ZZZ')).toBe(false);
    expect(isIanaTimeZone('Asia/Dhaka')).toBe(true);
    expect(isIanaTimeZone('Mars/Olympus')).toBe(false);
    expect(validDeadlineInstant('2027-03-01T12:00:00+06:00','Asia/Dhaka')).toBe(true);
    expect(validDeadlineInstant('2027-03-01 12:00','Asia/Dhaka')).toBe(false);
  });

  it('parses quoted commas, escaped quotes and embedded newlines',()=>{
    const result=parseCsv('name,notes\r\n"University, City","A ""quoted""\nnote"\r\n');
    expect(result.error).toBeUndefined();
    expect(result.headers).toEqual(['name','notes']);
    expect(result.rows).toEqual([['University, City','A "quoted"\nnote']]);
  });

  it('rejects unknown currency and inconsistent deadline precision',()=>{
    const funding=validateBundleRow('funding',{cycle_key:'c',component_type:'tuition',coverage_type:'fixed_amount',amount:'1000',currency:'ZZZ',amount_period:'year',source_url:'https://example.org/a',source_title:'Call',source_type:'official'});
    expect(funding).toContain('currency must be a supported ISO 4217 currency code');
    const deadline=validateBundleRow('deadlines',{route_key:'r',deadline_stage:'applicant',deadline_state:'published',deadline_date:'2027-04-01',deadline_at:'2027-04-01T12:00:00Z',deadline_timezone:'Asia/Dhaka',precision:'date',source_url:'https://example.org/a',source_title:'Call',source_type:'official'});
    expect(deadline.some(x=>x.includes('exactly one date value'))).toBe(true);
  });

  it('hashes a manifest over stable metadata and file bytes',()=>{
    const content='external_key,official_name,country_code\nu1,Example University,BD\n';
    const file={name:'bd-universities.csv',type:'institutions' as const,sha256:sha256(content),row_count:1,content};
    expect(sha256(content)).toMatch(/^[a-f0-9]{64}$/);
    expect(canonicalManifestHash({version:1,source_system:'fixture',files:[file]})).toMatch(/^[a-f0-9]{64}$/);
  });
});
