/**
 * @fileoverview CSV export of the session log.
 * @module sessionCsv
 */

import type { SessionRecord, Tag } from '../types';

export const SESSION_CSV_HEADER = [
  'id',
  'start',
  'end',
  'mode',
  'duration_seconds',
  'duration_minutes',
  'outcome',
  'task',
  'tags',
  'rating',
  'note',
  'logged_manually',
] as const;

/**
 * Quote a CSV cell (RFC 4180). Cells that a spreadsheet would run as a
 * formula (leading =, +, -, @, tab, CR) are prefixed with an apostrophe.
 */
export const escapeCsvCell = (value: string | number | boolean | undefined) => {
  if (value === undefined) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const sessionsToCsv = (sessions: SessionRecord[], tags: Tag[]) => {
  const tagNames = new Map(tags.map((t) => [t.id, t.name]));
  const rows = sessions.map((s) =>
    [
      s.id,
      new Date(s.start).toISOString(),
      new Date(s.end).toISOString(),
      s.mode,
      s.durationSec,
      Math.round((s.durationSec / 60) * 10) / 10,
      s.outcome,
      s.taskTitle,
      (s.tagIds ?? []).map((id) => tagNames.get(id) ?? id).join('; '),
      s.rating,
      s.note,
      s.manual ? 'yes' : 'no',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [SESSION_CSV_HEADER.join(','), ...rows].join('\r\n') + '\r\n';
};
