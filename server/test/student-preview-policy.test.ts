import { describe, expect, it } from 'vitest';
import { isStudentPreviewAllowed, sanitizeCandidate } from '../src/modules/research-review/student-preview.js';

describe('student research preview access and field policy', () => {
  it('requires a student role and an explicit normalized email allowlist', () => {
    expect(isStudentPreviewAllowed('student', 'Student@Test.Example', 'admin@test.example, student@test.example')).toBe(true);
    expect(isStudentPreviewAllowed('admin', 'student@test.example', 'student@test.example')).toBe(false);
    expect(isStudentPreviewAllowed('student', 'other@test.example', 'student@test.example')).toBe(false);
    expect(isStudentPreviewAllowed('student', 'student@test.example', '')).toBe(false);
  });

  it('returns candidate facts while excluding internal identifiers and private review metadata', () => {
    const university = {
      stableKey: 'private-stable-key',
      canonicalId: 'aalto-university',
      recordType: 'university' as const,
      displayName: 'Aalto University',
      countryCode: 'FI',
      parentId: '',
      sources: [{ source_id: 'source-1', canonical_url: 'https://www.aalto.fi/en', page_title: 'Official site', publisher: 'Aalto University', sha256: 'private-hash' }],
      fieldEvidence: [{ field_key: 'city', supporting_claim: 'Helsinki', source_id: 'source-1', reviewer_note: 'private note' }],
    };
    const programme = {
      stableKey: 'private-programme-key',
      canonicalId: 'aalto-computer-engineering',
      recordType: 'programme' as const,
      displayName: 'Computer Engineering',
      countryCode: '',
      parentId: 'aalto-university',
      sources: [{ source_id: 'source-2', canonical_url: 'http://insecure.example/programme', page_title: 'Insecure source', publisher: 'Example' }],
      fieldEvidence: [
        { field_key: 'degree_level', supporting_claim: 'Bachelor', source_id: 'source-2' },
        { field_key: 'reviewer_decision', supporting_claim: 'approved', source_id: 'source-2' },
      ],
    };
    const safe = sanitizeCandidate(programme, 0, new Map([[university.canonicalId, university]]));
    expect(safe.previewId).toBe('programme-001');
    expect(safe.countryCode).toBe('FI');
    expect(safe.countryBasis).toBe('derived-from-candidate-university');
    expect(safe.parentName).toBe('Aalto University');
    expect(safe.facts).toEqual([{ label: 'Degree level', value: 'Bachelor', sourceUrl: null }]);
    expect(safe.sources).toEqual([]);
    const serialized = JSON.stringify(safe);
    for (const privateValue of ['private-stable-key', 'private-programme-key', 'private-hash', 'private note', 'reviewer_decision', 'source-2']) {
      expect(serialized).not.toContain(privateValue);
    }
    expect(safe.status).toBe('review-required');
  });
});
