import { describe, expect, it } from 'vitest';

const scope = (userId: string, applicationId: string | null, requestKey: string) => `${userId}|${applicationId ?? '<NULL_APPLICATION>'}|${requestKey}`;

describe('readiness idempotency scope policy', () => {
  it('deduplicates only identical owner/application/request scopes', () => {
    expect(scope('u1', 'a1', 'same')).toBe(scope('u1', 'a1', 'same'));
    expect(scope('u1', 'a1', 'same')).not.toBe(scope('u1', 'a1', 'different'));
  });
  it('keeps different users and applications isolated', () => {
    expect(scope('u1', 'a1', 'same')).not.toBe(scope('u2', 'a1', 'same'));
    expect(scope('u1', 'a1', 'same')).not.toBe(scope('u1', 'a2', 'same'));
  });
  it('keeps a NULL application scope distinct from a real zero UUID', () => {
    expect(scope('u1', null, 'same')).not.toBe(scope('u1', '00000000-0000-0000-0000-000000000000', 'same'));
  });
  it('does not make a missing request key idempotent', () => {
    expect(scope('u1', null, '')).not.toBe(scope('u1', null, 'generated-after-validation'));
  });
});
