import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  compactSessions,
  migrateSessionState,
  MIN_PARTIAL_SESSION_SEC,
  SESSION_MAX_RECORDS,
  SESSION_RETENTION_DAYS,
  SESSIONS_STORAGE_KEY,
  useSessionStore,
} from '../store/useSessionStore';
import { useTaskStore } from '../store/useTaskStore';
import { useTimeStore } from '../store/useTimeStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { getWorker } from '../services/worker.service';
import { events } from '../services/event.service';
import type { SessionRecord } from '../types';

vi.mock('../services/worker.service', () => ({
  getWorker: vi.fn(),
  terminateWorker: vi.fn(),
  onWorkerError: vi.fn(),
}));

const MIN = 60_000;
const DAY = 24 * 60 * MIN;

const record = (overrides: Partial<SessionRecord> = {}): SessionRecord => ({
  id: crypto.randomUUID(),
  start: 0,
  end: 25 * MIN,
  mode: 'pomodoro',
  durationSec: 1500,
  outcome: 'completed',
  ...overrides,
});

describe('useSessionStore', () => {
  beforeEach(() => {
    vi.mocked(getWorker).mockReturnValue({
      start: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn(),
      reset: vi.fn(),
    } as unknown as ReturnType<typeof getWorker>);
    useSessionStore.setState({ sessions: [], current: null, reflectionPromptEnabled: true, pendingReflectionId: null });
    useTaskStore.setState({ tasks: [], activeTaskId: null });
    useSettingsStore.setState({
      durations: { pomodoro: 25, short: 5, long: 15 },
      autoStartBreaks: false,
      autoStartPomodoros: false,
    });
    useTimeStore.setState({
      timeLeft: 1500, isRunning: false, mode: 'pomodoro', pomodorosCompleted: 0,
      history: {}, sessionEndAt: null, sessionToken: 0, workerError: null,
    });
  });

  describe('recording from timer events', () => {
    it('records a completed session with pauses excluded', () => {
      const now = Date.now();
      events.emit('session:started', { mode: 'pomodoro', at: now });
      events.emit('session:paused', { at: now + 10 * MIN });
      events.emit('session:started', { mode: 'pomodoro', at: now + 20 * MIN });
      events.emit('session:completed', { mode: 'pomodoro', endedAt: now + 35 * MIN, nextMode: 'short', continues: false });

      const [s] = useSessionStore.getState().sessions;
      expect(s).toMatchObject({ start: now, end: now + 35 * MIN, durationSec: 1500, outcome: 'completed', mode: 'pomodoro' });
      expect(useSessionStore.getState().current).toBeNull();
    });

    it('starts the next session at the end of an auto-continued one', () => {
      const now = Date.now();
      events.emit('session:started', { mode: 'pomodoro', at: now });
      events.emit('session:completed', { mode: 'pomodoro', endedAt: now + 25 * MIN, nextMode: 'short', continues: true });
      events.emit('session:completed', { mode: 'short', endedAt: now + 30 * MIN, nextMode: 'pomodoro', continues: false });

      const [focus, rest] = useSessionStore.getState().sessions;
      expect(focus.durationSec).toBe(1500);
      expect(rest).toMatchObject({ mode: 'short', start: now + 25 * MIN, durationSec: 300 });
    });

    it('falls back to the planned duration when no start was tracked', () => {
      const now = Date.now();
      events.emit('session:completed', { mode: 'pomodoro', endedAt: now, nextMode: 'short', continues: false });
      expect(useSessionStore.getState().sessions[0]).toMatchObject({ durationSec: 1500, start: now - 1500 * 1000 });
    });

    it('records abandoned and skipped sessions only after the minimum run time', () => {
      const now = Date.now();
      events.emit('session:started', { mode: 'pomodoro', at: now });
      events.emit('session:stopped', { mode: 'pomodoro', at: now + (MIN_PARTIAL_SESSION_SEC - 1) * 1000, outcome: 'abandoned' });
      expect(useSessionStore.getState().sessions).toHaveLength(0);
      expect(useSessionStore.getState().current).toBeNull();

      events.emit('session:started', { mode: 'pomodoro', at: now });
      events.emit('session:stopped', { mode: 'pomodoro', at: now + 5 * MIN, outcome: 'skipped' });
      expect(useSessionStore.getState().sessions[0]).toMatchObject({ outcome: 'skipped', durationSec: 300 });

      events.emit('session:started', { mode: 'short', at: now });
      events.emit('session:paused', { at: now + 2 * MIN });
      events.emit('session:stopped', { mode: 'short', at: now + 60 * MIN, outcome: 'abandoned' });
      expect(useSessionStore.getState().sessions[1]).toMatchObject({ outcome: 'abandoned', durationSec: 120, mode: 'short' });
    });

    it('inherits the active task and its tags', () => {
      useTaskStore.setState({
        tasks: [{ id: 't1', title: 'Write report', completed: false, estPomodoros: 2, actPomodoros: 0, tagIds: ['tag-a'] }],
        activeTaskId: 't1',
      });
      const now = Date.now();
      events.emit('session:started', { mode: 'pomodoro', at: now });
      events.emit('session:completed', { mode: 'pomodoro', endedAt: now + 25 * MIN, nextMode: 'short', continues: false });
      expect(useSessionStore.getState().sessions[0]).toMatchObject({ taskId: 't1', taskTitle: 'Write report', tagIds: ['tag-a'] });
    });

    it('records real timer sessions end to end', async () => {
      const t0 = Date.now();
      vi.spyOn(Date, 'now').mockReturnValue(t0);
      await useTimeStore.getState().startTimer();
      vi.mocked(Date.now).mockReturnValue(t0 + 3 * MIN);
      useTimeStore.getState().resetTimer();
      vi.mocked(Date.now).mockRestore();
      expect(useSessionStore.getState().sessions[0]).toMatchObject({ outcome: 'abandoned', durationSec: 180 });
    });
  });

  describe('post-focus reflection', () => {
    it('offers a reflection for focus sessions only, when enabled', () => {
      const now = Date.now();
      events.emit('session:completed', { mode: 'short', endedAt: now, nextMode: 'pomodoro', continues: false });
      expect(useSessionStore.getState().pendingReflectionId).toBeNull();

      events.emit('session:completed', { mode: 'pomodoro', endedAt: now, nextMode: 'short', continues: false });
      const id = useSessionStore.getState().pendingReflectionId;
      const focus = useSessionStore.getState().sessions.find((s) => s.mode === 'pomodoro');
      expect(id).toBe(focus?.id);

      useSessionStore.getState().rateSession(id!, 'focused', '  good flow ');
      expect(useSessionStore.getState().sessions.find((s) => s.id === id)).toMatchObject({ rating: 'focused', note: 'good flow' });
      expect(useSessionStore.getState().pendingReflectionId).toBeNull();

      useSessionStore.getState().setReflectionPromptEnabled(false);
      events.emit('session:completed', { mode: 'pomodoro', endedAt: now, nextMode: 'short', continues: false });
      expect(useSessionStore.getState().pendingReflectionId).toBeNull();
    });

    it('never blocks auto-start of the next session', async () => {
      useSettingsStore.setState({ autoStartBreaks: true });
      useTimeStore.setState({ isRunning: true, mode: 'pomodoro', sessionEndAt: Date.now() - 1000 });

      await useTimeStore.getState().syncWithWallClock();

      expect(useTimeStore.getState().isRunning).toBe(true);
      expect(useTimeStore.getState().mode).toBe('short');
      expect(useSessionStore.getState().pendingReflectionId).not.toBeNull();
      expect(useSessionStore.getState().current).toMatchObject({ mode: 'short' });
    });
  });

  describe('manual log, edit and delete', () => {
    it('adds, edits and deletes a session', () => {
      useTaskStore.setState({
        tasks: [{ id: 't1', title: 'Read', completed: false, estPomodoros: 1, actPomodoros: 0 }],
        activeTaskId: null,
      });
      const base = Date.now() - DAY;
      const id = useSessionStore.getState().addManualSession({ start: base, durationSec: 1200, mode: 'pomodoro', taskId: 't1', note: 'offline' })!;
      expect(useSessionStore.getState().sessions[0]).toMatchObject({
        id, manual: true, end: base + 1_200_000, taskTitle: 'Read', note: 'offline', outcome: 'completed',
      });

      useSessionStore.getState().updateSession(id, { durationSec: 600, taskId: undefined, note: '' });
      const edited = useSessionStore.getState().sessions[0];
      expect(edited).toMatchObject({ durationSec: 600, end: base + 600_000 });
      expect(edited.taskId).toBeUndefined();
      expect(edited.note).toBeUndefined();

      useSessionStore.getState().deleteSession(id);
      expect(useSessionStore.getState().sessions).toHaveLength(0);
    });

    it('rejects invalid manual input', () => {
      expect(useSessionStore.getState().addManualSession({ start: NaN, durationSec: 60, mode: 'pomodoro' })).toBeNull();
      expect(useSessionStore.getState().addManualSession({ start: 0, durationSec: 0, mode: 'pomodoro' })).toBeNull();
    });

    it('removes a deleted tag from sessions', () => {
      useSessionStore.setState({ sessions: [record({ tagIds: ['a', 'b'] }), record({ tagIds: ['a'] })] });
      useSessionStore.getState().removeTagFromSessions('a');
      const [first, second] = useSessionStore.getState().sessions;
      expect(first.tagIds).toEqual(['b']);
      expect(second.tagIds).toBeUndefined();
    });
  });

  describe('storage caps', () => {
    it('drops records older than the retention window and keeps them sorted', () => {
      const now = 1_000 * DAY;
      const old = record({ start: now - (SESSION_RETENTION_DAYS + 1) * DAY, end: now - (SESSION_RETENTION_DAYS + 1) * DAY });
      const recent = record({ start: now - DAY, end: now - DAY + 1 });
      const newer = record({ start: now - 2 * DAY, end: now - 2 * DAY + 1 });
      expect(compactSessions([old, recent, newer], now).map((s) => s.id)).toEqual([newer.id, recent.id]);
    });

    it('keeps at most SESSION_MAX_RECORDS (newest kept)', () => {
      const now = Date.now();
      const many = Array.from({ length: SESSION_MAX_RECORDS + 5 }, (_, i) => record({ id: `s${i}`, start: now - (SESSION_MAX_RECORDS + 5 - i) * 1000, end: now }));
      const kept = compactSessions(many, now);
      expect(kept).toHaveLength(SESSION_MAX_RECORDS);
      expect(kept[0].id).toBe('s5');
    });
  });

  describe('persistence', () => {
    it('salvages valid records and drops invalid ones on hydrate', async () => {
      const good = record({ end: Date.now() });
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify({
        state: { sessions: [good, { id: 'bad', mode: 'nap' }], current: null, reflectionPromptEnabled: false },
        version: 1,
      }));
      await useSessionStore.persist.rehydrate();
      expect(useSessionStore.getState().sessions.map((s) => s.id)).toEqual([good.id]);
      expect(useSessionStore.getState().reflectionPromptEnabled).toBe(false);
      localStorage.removeItem(SESSIONS_STORAGE_KEY);
    });

    it('migrate passes records through and tolerates garbage', () => {
      expect(migrateSessionState(null, 0)).toEqual({});
      const state = { sessions: [record()] };
      expect(migrateSessionState(state, 0)).toEqual(state);
    });
  });
});
