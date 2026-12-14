import { describe, expect, it } from 'vitest';
import { buildPathfinderCalendar, pathfinderCalendarFilename } from './pathfinderCalendar';

describe('Pathfinder iCalendar export', () => {
  it('exports due tasks with stage context, priority, state and escaped text', () => {
    const calendar = buildPathfinderCalendar([
      { id: 'task-1', stage_key: 'pathfinder.stage.03', title: 'Review, then choose', description: 'Read; compare\nwrite it', priority: 'high', status: 'completed', due_date: '2027-02-03', evidence_title: null, evidence_url: null },
      { id: 'task-2', stage_key: 'pathfinder.stage.04', title: 'No due date', description: '', priority: 'normal', status: 'not_started', due_date: null, evidence_title: null, evidence_url: null },
      { id: 'task-3', stage_key: 'pathfinder.stage.05', title: 'Cancelled task', description: '', priority: 'low', status: 'cancelled', due_date: '2027-02-05', evidence_title: null, evidence_url: null },
    ], new Date('2026-12-13T10:15:30.000Z'));

    expect(calendar).toContain('BEGIN:VCALENDAR\r\nVERSION:2.0');
    expect(calendar).toContain('UID:task-1@proofpath.ai');
    expect(calendar).toContain('DTSTAMP:20261213T101530Z');
    expect(calendar).toContain('DUE;VALUE=DATE:20270203');
    expect(calendar).toContain('SUMMARY:Review\\, then choose');
    expect(calendar).toContain('Pathfinder stage 3 · Read\\; compare\\nwrite it');
    expect(calendar).toContain('PRIORITY:3\r\nSTATUS:COMPLETED');
    expect(calendar).not.toContain('task-2@proofpath.ai');
    expect(calendar).not.toContain('task-3@proofpath.ai');
    expect(calendar).toContain('END:VCALENDAR');
    expect(pathfinderCalendarFilename('2026-12-13')).toBe('proofpath-pathfinder-tasks-2026-12-13.ics');
  });

  it('folds long calendar lines to valid continuation lines', () => {
    const calendar = buildPathfinderCalendar([
      { id: 'task-long', stage_key: 'pathfinder.stage.01', title: 'Long task '.repeat(14), description: '', priority: 'normal', status: 'in_progress', due_date: '2027-01-01', evidence_title: null, evidence_url: null },
    ]);
    const lines = calendar.split('\r\n').filter(Boolean);
    expect(lines.some(line => line.startsWith(' '))).toBe(true);
    expect(lines.every(line => new TextEncoder().encode(line).length <= 75)).toBe(true);
  });
});
