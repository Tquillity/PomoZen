import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createBackupSnapshot, importData, IMPORT_BACKUP_KEY } from '../services/storage.service';
import { useSessionStore } from '../store/useSessionStore';
import { useTagStore } from '../store/useTagStore';
import { useTaskStore } from '../store/useTaskStore';
import { useTimeStore } from '../store/useTimeStore';
import { escapeCsvCell, sessionsToCsv } from '../utils/sessionCsv';
import type { SessionRecord } from '../types';

vi.mock('../services/worker.service', () => ({
  getWorker: vi.fn(() => ({ start: vi.fn(), pause: vi.fn(), reset: vi.fn() })),
  terminateWorker: vi.fn(),
  onWorkerError: vi.fn(),
}));

// jsdom lacks File.prototype.text.
if (!File.prototype.text) {
  File.prototype.text = function (this: File) {
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(this);
    });
  };
}

const recent = Date.now() - 24 * 3600 * 1000;
const session: SessionRecord = {
  id: 's1', start: recent, end: recent + 1500_000, mode: 'pomodoro', durationSec: 1500,
  outcome: 'completed', taskId: 't1', taskTitle: 'Write, "draft"', tagIds: ['tag1'], rating: 'focused', note: '=SUM(A1)',
};

describe('full data export / import', () => {
  beforeEach(() => {
    localStorage.clear();
    useTagStore.setState({ tags: [{ id: 'tag1', name: 'Work', color: 'blue' }] });
    useTaskStore.setState({
      tasks: [{ id: 't1', title: 'Write', completed: false, estPomodoros: 2, actPomodoros: 1, tagIds: ['tag1'] }],
      activeTaskId: 't1',
    });
    useSessionStore.setState({ sessions: [session], current: null, reflectionPromptEnabled: false });
    useTimeStore.setState({ history: { '2026-01-05': { pomodoro: 1, short: 0, long: 0 } }, isRunning: false, sessionEndAt: null });
  });

  it('round-trips tasks, history, sessions, tags and settings', async () => {
    const snapshot = createBackupSnapshot();
    expect(snapshot.version).toBe(4);
    const file = new File([JSON.stringify(snapshot)], 'backup.json', { type: 'application/json' });

    useTagStore.setState({ tags: [] });
    useTaskStore.setState({ tasks: [], activeTaskId: null });
    useSessionStore.setState({ sessions: [], reflectionPromptEnabled: true });
    useTimeStore.setState({ history: {} });

    expect(await importData(file)).toBe(true);
    expect(useSessionStore.getState().sessions).toEqual([session]);
    expect(useSessionStore.getState().reflectionPromptEnabled).toBe(false);
    expect(useTagStore.getState().tags).toEqual([{ id: 'tag1', name: 'Work', color: 'blue' }]);
    expect(useTaskStore.getState().tasks[0].tagIds).toEqual(['tag1']);
    expect(useTimeStore.getState().history['2026-01-05'].pomodoro).toBe(1);
    // The pre-import backup holds the data that was replaced (empty here).
    expect(JSON.parse(localStorage.getItem(IMPORT_BACKUP_KEY)!).sessionStore.sessions).toEqual([]);
  });

  it('keeps the current session log when importing an older backup without one', async () => {
    const file = new File([JSON.stringify({
      timeStore: { mode: 'pomodoro', pomodorosCompleted: 0, history: {} },
      taskStore: { tasks: [] },
      version: 3,
    })], 'old.json');
    expect(await importData(file)).toBe(true);
    expect(useSessionStore.getState().sessions).toEqual([session]);
  });

  it('rejects a backup with invalid sessions', async () => {
    const snapshot = createBackupSnapshot();
    const bad = { ...snapshot, sessionStore: { sessions: [{ ...session, outcome: 'maybe' }] } };
    expect(await importData(new File([JSON.stringify(bad)], 'bad.json'))).toBe(false);
  });
});

describe('sessions CSV', () => {
  it('writes a header and escaped rows with tag names', () => {
    const csv = sessionsToCsv([session], [{ id: 'tag1', name: 'Work', color: 'blue' }]);
    const [header, row] = csv.trim().split('\r\n');
    expect(header).toBe('id,start,end,mode,duration_seconds,duration_minutes,outcome,task,tags,rating,note,logged_manually');
    expect(row).toContain('"Write, ""draft"""');
    expect(row).toContain(",Work,focused,'=SUM(A1),no");
    expect(row).toContain(',1500,25,completed,');
  });

  it('neutralises formula cells', () => {
    expect(escapeCsvCell('+cmd')).toBe("'+cmd");
    expect(escapeCsvCell(-5)).toBe('-5');
    expect(escapeCsvCell(undefined)).toBe('');
  });
});
