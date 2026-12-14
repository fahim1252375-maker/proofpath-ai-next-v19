import { describe, expect, it } from 'vitest';
import { getDashboardNextAction } from './dashboard';

describe('getDashboardNextAction', () => {
  const completeProfile = { profileDetailsAdded: 4, profileDetailsTotal: 4, upcomingTask: null, savedCount: 0, applicationCount: 0 };

  it('prioritizes profile context before discovery', () => {
    const action = getDashboardNextAction({ ...completeProfile, profileDetailsAdded: 2 });
    expect(action.href).toBe('/app/profile');
    expect(action.reason).toBe('PROFILE');
    expect(action.detail).toContain('2 profile details');
  });

  it('prioritizes overdue tasks before discovery and upcoming work', () => {
    const action = getDashboardNextAction({ ...completeProfile, overdueTask: { title: 'Upload transcript', due_at: '2026-12-10T00:00:00.000Z' }, upcomingTask: { title: 'Request reference', due_at: '2027-01-15T00:00:00.000Z' } });
    expect(action.title).toBe('Upload transcript');
    expect(action.href).toBe('/app/deadlines');
    expect(action.reason).toBe('YOUR PLAN');
  });

  it('surfaces the first saved dated task', () => {
    const action = getDashboardNextAction({ ...completeProfile, upcomingTask: { title: 'Request transcripts', due_at: '2027-01-15T00:00:00.000Z' } });
    expect(action.title).toBe('Request transcripts');
    expect(action.href).toBe('/app/deadlines');
  });

  it('starts discovery when the shortlist is empty', () => {
    expect(getDashboardNextAction(completeProfile).href).toBe('/app/opportunities');
  });

  it('moves a saved shortlist into application planning', () => {
    const action = getDashboardNextAction({ ...completeProfile, savedCount: 2 });
    expect(action.href).toBe('/app/applications');
    expect(action.reason).toBe('APPLICATIONS');
  });
});
