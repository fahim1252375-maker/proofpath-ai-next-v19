import { describe, expect, it } from 'vitest';
import { commercialReadinessItems, readinessStatuses } from './commercialReadiness';

describe('commercial feature readiness registry', () => {
  it('includes all 24 specified future modules and the three optional student services', () => {
    const ids = new Set(commercialReadinessItems.map(item => item.id));
    const required = [
      'student-command-center', 'evidence-passport', 'pathfinder-2', 'application-os', 'opportunity-explorer',
      'university-comparison', 'cost-planner', 'scholarship-radar', 'explainable-matching', 'counsellor-command',
      'agency-crm-premium', 'institution-intelligence', 'institution-analytics', 'benchmark', 'competitor-matrix',
      'roi-calculator', 'implementation-map', 'white-label', 'verified-community', 'advanced-doc-intelligence',
      'direct-apply', 'integration-hub', 'subscriptions', 'advanced-analytics', 'counsellor-session', 'document-review', 'application-review',
    ];
    expect(required).toHaveLength(27);
    for (const id of required) expect(ids.has(id), id).toBe(true);
  });

  it('assigns an approved visible status and complete readiness details to every capability', () => {
    for (const item of commercialReadinessItems) {
      expect(item.statuses.length, item.id).toBeGreaterThan(0);
      for (const status of item.statuses) expect(readinessStatuses, item.id).toContain(status);
      expect(item.purpose.trim(), item.id).not.toBe('');
      expect(item.available.trim(), item.id).not.toBe('');
      expect(item.remaining.trim(), item.id).not.toBe('');
      expect(item.paidInfrastructure.trim(), item.id).not.toBe('');
      expect(item.ownerApproval.trim(), item.id).not.toBe('');
    }
  });

  it('exposes all three acceptance categories', () => {
    expect(new Set(commercialReadinessItems.map(item => item.group))).toEqual(new Set(['operational', 'activation', 'future']));
  });
});
