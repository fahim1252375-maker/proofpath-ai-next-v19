import { createHash, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptCalendarToken, encryptCalendarToken, mapTaskToCalendarEvent } from '../src/modules/integrations/calendar-adapter.js';

const key=randomBytes(32).toString('base64');const env={CALENDAR_TOKEN_ENCRYPTION_KEY:key} as NodeJS.ProcessEnv;
describe('calendar provider adapter primitives',()=>{
  it('encrypts OAuth tokens with authenticated encryption and rejects tampering',()=>{
    const encrypted=encryptCalendarToken('synthetic-oauth-token',env);
    expect(encrypted).not.toContain('synthetic-oauth-token');expect(decryptCalendarToken(encrypted,env)).toBe('synthetic-oauth-token');
    const parts=encrypted.split('.');parts[3]=Buffer.from('tampered').toString('base64url');
    expect(()=>decryptCalendarToken(parts.join('.'),env)).toThrow();
  });
  it('maps deterministic, privacy-minimal calendar events',()=>{
    const event=mapTaskToCalendarEvent({userId:'user-1',taskId:'task-1',dueAt:'2027-01-03T12:00:00Z'});
    expect(event).toMatchObject({summary:'ProofPath task deadline',description:'A private task deadline from your ProofPath workspace.',timeZone:'UTC'});
    expect(event.idempotencyKey).toBe(createHash('sha256').update('proofpath-calendar-v1:user-1:task-1').digest('hex'));
    expect(event.endsAt).toBe('2027-01-03T12:30:00.000Z');
  });
});
