import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

import type { TimerMode } from '../../types';

interface TimerSnapshot {
  mode: TimerMode;
  isRunning: boolean;
  remaining: number;
  total: number;
  color: string | null;
  /** Flow or overflow: show `elapsed` instead of `remaining`. */
  countUp?: boolean;
  overflow?: boolean;
  elapsed?: number;
  intention?: string | null;
}

const MODE_LABELS: Record<TimerMode, string> = {
  pomodoro: 'Focus',
  short: 'Short Break',
  long: 'Long Break',
  flow: 'Flow',
};

const formatClock = (secs: number) =>
  `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

/** "12:34", "+03:12" while overflowing, "--:--" before the first state. */
const snapshotClock = (snapshot: TimerSnapshot | null) => {
  if (!snapshot) return '--:--';
  if (snapshot.overflow) return `+${formatClock(snapshot.elapsed ?? 0)}`;
  if (snapshot.countUp) return formatClock(snapshot.elapsed ?? 0);
  return formatClock(snapshot.remaining);
};

const runAction = (action: string) => {
  void invoke('desktop_action', { action }).catch(() => {});
};

/**
 * Always-on-top mini timer (desktop only). A pure view: the state comes from
 * Rust, which is fed by the main window, and buttons send commands back. It
 * never runs a timer of its own.
 */
export const MiniTimer = () => {
  const [snapshot, setSnapshot] = useState<TimerSnapshot | null>(null);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;

    void listen<TimerSnapshot>('timer://state', (event) => setSnapshot(event.payload)).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    void invoke<TimerSnapshot | null>('get_timer_state').then((initial) => {
      if (!disposed && initial) setSnapshot((current) => current ?? initial);
    });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    if (snapshot?.color) {
      document.documentElement.style.setProperty('--theme-bg', snapshot.color);
      document.documentElement.style.setProperty('--theme-primary', snapshot.color);
    }
  }, [snapshot?.color]);

  const isRunning = snapshot?.isRunning ?? false;
  const label = snapshot ? (snapshot.overflow ? 'Overflow' : MODE_LABELS[snapshot.mode] ?? 'Focus') : 'PomoZen';
  const progress =
    snapshot && !snapshot.countUp && snapshot.total > 0 ? 1 - snapshot.remaining / snapshot.total : 0;
  const intention = snapshot?.intention?.trim() || null;

  return (
    <div
      data-tauri-drag-region
      className="relative flex h-screen w-full select-none items-center gap-2 overflow-hidden bg-(--theme-bg) px-3 text-white"
    >
      <div data-tauri-drag-region className="flex min-w-0 flex-1 flex-col">
        <span
          data-tauri-drag-region
          className="font-mono text-3xl font-bold leading-none tabular-nums"
          role="timer"
          aria-live="off"
        >
          {snapshotClock(snapshot)}
        </span>
        <span data-tauri-drag-region className="mt-1 truncate text-xs font-semibold uppercase tracking-wider text-white/80">
          {label}
          {snapshot && !isRunning ? ' · paused' : ''}
        </span>
        {intention && (
          <span data-tauri-drag-region className="truncate text-[11px] leading-tight text-white/80" title={intention}>
            {intention}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={() => runAction('toggle')}
        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-(--theme-primary) transition-transform active:scale-95"
        aria-label={isRunning ? 'Pause timer' : 'Start timer'}
        title={isRunning ? 'Pause' : 'Start'}
      >
        {isRunning ? (
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
            <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
            <path d="M8 5v14l11-7z" />
          </svg>
        )}
      </button>

      <button
        type="button"
        onClick={() => runAction('mini:expand')}
        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/20 transition-colors hover:bg-white/30"
        aria-label="Open the full PomoZen window"
        title="Expand"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-4 w-4" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </svg>
      </button>

      <div
        className="absolute bottom-0 left-0 h-1 bg-white/60"
        style={{ width: `${Math.round(progress * 100)}%` }}
        aria-hidden="true"
      />
    </div>
  );
};

export default MiniTimer;
