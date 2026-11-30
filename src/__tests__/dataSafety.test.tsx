import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { CORRUPT_NOTICE_TEXT, DataSafetyNotices } from '../components/common/DataSafetyNotices';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTaskStore } from '../store/useTaskStore';
import {
  BACKUP_REMINDER_INTERVAL_MS,
  BACKUP_REMINDER_KEY,
  dismissBackupReminder,
  markBackupTaken,
  readBackupReminderState,
  shouldShowBackupReminder,
} from '../utils/backupReminder';
import {
  MAX_CORRUPT_BACKUPS_PER_KEY,
  backupCorruptValue,
  consumeNewCorruptBackups,
  pruneCorruptBackups,
} from '../utils/persistence';

const exportRawMock = vi.hoisted(() => vi.fn());
const exportDataMock = vi.hoisted(() => vi.fn());
vi.mock('../services/storage.service', () => ({
  exportRawLocalStorage: exportRawMock,
  exportData: exportDataMock,
}));

const corruptKeys = (key: string) =>
  Object.keys(localStorage).filter((k) => k.startsWith(`${key}.corrupt-`));

beforeEach(() => {
  localStorage.clear();
  consumeNewCorruptBackups();
  exportRawMock.mockReset();
  exportDataMock.mockReset();
});

describe('corrupt-value backups', () => {
  it('keeps at most three copies per key, newest first', () => {
    for (let i = 0; i < 5; i += 1) {
      localStorage.setItem(`pomo-tasks-storage.corrupt-${1000 + i}`, `old ${i}`);
    }
    localStorage.setItem('pomo-time-storage.corrupt-1', 'other key');
    pruneCorruptBackups();
    expect(corruptKeys('pomo-tasks-storage').sort()).toEqual([
      'pomo-tasks-storage.corrupt-1002',
      'pomo-tasks-storage.corrupt-1003',
      'pomo-tasks-storage.corrupt-1004',
    ]);
    expect(corruptKeys('pomo-time-storage')).toHaveLength(1);
  });

  it('prunes on every new copy and queues a one-time notice', () => {
    for (let i = 0; i < 5; i += 1) {
      backupCorruptValue('pomo-tasks-storage', `bad ${i}`);
    }
    expect(corruptKeys('pomo-tasks-storage')).toHaveLength(MAX_CORRUPT_BACKUPS_PER_KEY);
    // The newest value survives.
    const values = corruptKeys('pomo-tasks-storage').map((k) => localStorage.getItem(k));
    expect(values).toContain('bad 4');
    expect(consumeNewCorruptBackups().length).toBeGreaterThan(0);
    expect(consumeNewCorruptBackups()).toEqual([]);
  });

  it('shows a non-blocking toast with an Export action once', async () => {
    backupCorruptValue('pomo-tags-storage', 'not json');
    const { unmount } = render(<DataSafetyNotices />);
    expect(screen.getByRole('status')).toHaveTextContent(CORRUPT_NOTICE_TEXT);
    fireEvent.click(screen.getByRole('button', { name: 'Export it' }));
    await vi.waitFor(() => expect(exportRawMock).toHaveBeenCalled());
    unmount();

    render(<DataSafetyNotices />);
    expect(screen.queryByText(CORRUPT_NOTICE_TEXT)).not.toBeInTheDocument();
  });

  it('shows the toast when a copy is made while the app runs', () => {
    render(<DataSafetyNotices />);
    expect(screen.queryByText(CORRUPT_NOTICE_TEXT)).not.toBeInTheDocument();
    act(() => {
      backupCorruptValue('pomo-tags-storage', 'not json');
    });
    expect(screen.getByText(CORRUPT_NOTICE_TEXT)).toBeInTheDocument();
  });
});

describe('monthly backup reminder (web)', () => {
  const now = Date.UTC(2026, 10, 30);
  const month = BACKUP_REMINDER_INTERVAL_MS;

  it('waits a month from first use, export or dismissal, and needs data', () => {
    const opts = { enabled: true, hasData: true, now };
    expect(shouldShowBackupReminder({ firstSeenAt: now }, opts)).toBe(false);
    expect(shouldShowBackupReminder({}, opts)).toBe(false);
    expect(shouldShowBackupReminder({ firstSeenAt: now - month }, opts)).toBe(true);
    expect(shouldShowBackupReminder({ firstSeenAt: now - month, lastBackupAt: now - 1000 }, opts)).toBe(false);
    expect(shouldShowBackupReminder({ firstSeenAt: now - month, dismissedAt: now - 1000 }, opts)).toBe(false);
    expect(shouldShowBackupReminder({ firstSeenAt: now - month }, { ...opts, enabled: false })).toBe(false);
    expect(shouldShowBackupReminder({ firstSeenAt: now - month }, { ...opts, hasData: false })).toBe(false);
  });

  it('records exports and dismissals', () => {
    markBackupTaken(5);
    dismissBackupReminder(7);
    expect(readBackupReminderState()).toEqual({ lastBackupAt: 5, dismissedAt: 7 });
    localStorage.setItem(BACKUP_REMINDER_KEY, '{"lastBackupAt":"x"}');
    expect(readBackupReminderState()).toEqual({});
  });

  it('renders a dismissible card that can be switched off', () => {
    localStorage.setItem(BACKUP_REMINDER_KEY, JSON.stringify({ firstSeenAt: Date.now() - 2 * month }));
    useSettingsStore.setState({ backupReminderEnabled: true });
    useTaskStore.setState({
      tasks: [{ id: 't', title: 'Task', completed: false, estPomodoros: 1, actPomodoros: 0 }],
    });
    const { unmount } = render(<DataSafetyNotices />);
    expect(screen.getByRole('heading', { name: 'Back up your data' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('heading', { name: 'Back up your data' })).not.toBeInTheDocument();
    expect(readBackupReminderState().dismissedAt).toBeGreaterThan(0);
    unmount();

    localStorage.setItem(BACKUP_REMINDER_KEY, JSON.stringify({ firstSeenAt: Date.now() - 2 * month }));
    render(<DataSafetyNotices />);
    fireEvent.click(screen.getByRole('button', { name: /remind me/ }));
    expect(useSettingsStore.getState().backupReminderEnabled).toBe(false);
  });
});
