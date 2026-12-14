export type PathfinderCalendarTask = {
  id: string;
  stage_key: string;
  title: string;
  description: string;
  priority: 'low' | 'normal' | 'high';
  status: 'not_started' | 'in_progress' | 'completed' | 'blocked' | 'cancelled';
  due_date: string | null;
  evidence_title: string | null;
  evidence_url: string | null;
};

function escapeCalendarText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function dateValue(value: string): string {
  return value.slice(0, 10).replaceAll('-', '');
}

function foldLine(line: string): string {
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const character of line) {
    const size = new TextEncoder().encode(character).length;
    if (bytes + size > 75) {
      parts.push(current);
      current = ` ${character}`;
      bytes = size + 1;
    } else {
      current += character;
      bytes += size;
    }
  }
  parts.push(current);
  return parts.join('\r\n');
}

export function buildPathfinderCalendar(tasks: PathfinderCalendarTask[], stamp = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ProofPath AI//Pathfinder Tasks//EN', 'CALSCALE:GREGORIAN',
  ];
  for (const task of tasks.filter(task => task.due_date && task.status !== 'cancelled')) {
    const stage = Number(task.stage_key.match(/\.(\d{2})$/)?.[1] ?? 0);
    lines.push(
      'BEGIN:VTODO',
      `UID:${task.id}@proofpath.ai`,
      `DTSTAMP:${stamp.toISOString().replaceAll('-', '').replaceAll(':', '').replace(/\.\d{3}Z$/, 'Z')}`,
      `DUE;VALUE=DATE:${dateValue(task.due_date!)}`,
      `SUMMARY:${escapeCalendarText(task.title)}`,
      `DESCRIPTION:${escapeCalendarText(`Pathfinder stage ${stage || 'unknown'} · ${task.description}${task.evidence_title ? ` · Reference: ${task.evidence_title}` : ''}${task.evidence_url ? ` · ${task.evidence_url}` : ''}`)}`,
      `PRIORITY:${task.priority === 'high' ? 3 : task.priority === 'low' ? 7 : 5}`,
      `STATUS:${task.status === 'completed' ? 'COMPLETED' : 'NEEDS-ACTION'}`,
      'END:VTODO',
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

export function pathfinderCalendarFilename(date = new Date().toISOString().slice(0, 10)): string {
  return `proofpath-pathfinder-tasks-${date}.ics`;
}
