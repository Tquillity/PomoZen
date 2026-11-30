/**
 * @fileoverview Desktop (Tauri) integration for the main window.
 *
 * Loaded only inside the desktop app (see main.tsx). It never touches the
 * timer internals: it watches the stores from outside, mirrors the timer to
 * Rust (tray, taskbar progress, mini window, authoritative deadline) and
 * turns tray / shortcut / mini window commands back into store actions.
 *
 * @module desktop.service
 */

import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

import { useSettingsStore } from '../store/useSettingsStore';
import { useTimeStore } from '../store/useTimeStore';
import { needsGiveUpConfirmation, requestReset, requestSkip, requestSwitch } from './focusActions';
import type { TimerMode } from '../types';
import { getDuration } from '../utils/timerDefaults';
import { getScheduledBreakMode } from '../utils/timerSchedule';

interface TimerSyncPayload {
  mode: TimerMode;
  isRunning: boolean;
  endAt: number | null;
  timeLeft: number;
  total: number;
  color: string | null;
  notify: boolean;
  notificationTitle: string;
  notificationBody: string;
}

interface CompletePayload {
  mode: TimerMode;
  endAt: number;
}

const TIMER_MODES: readonly TimerMode[] = ['pomodoro', 'short', 'long', 'flow'];

let initialized = false;
let lastSyncKey = '';

const completionMessage = (mode: TimerMode, pomodorosCompleted: number) => {
  if (mode === 'pomodoro') {
    const nextBreak = getScheduledBreakMode(pomodorosCompleted);
    return {
      title: 'Break Time!',
      body: `Great job! Take a ${nextBreak === 'long' ? 'long' : 'short'} break.`,
    };
  }
  return { title: 'Back to Work!', body: "Break is over. Let's focus." };
};

const OVERFLOW_MESSAGE = {
  title: "Time's up!",
  body: 'Keep going if you are in the zone, then press Finish for your break.',
};

const buildSyncPayload = (): TimerSyncPayload => {
  const { mode, isRunning, sessionEndAt, timeLeft, pomodorosCompleted, overflowStartedAt } =
    useTimeStore.getState();
  const { notificationsEnabled, themeColors, overflowEnabled } = useSettingsStore.getState();
  // With overflow on, a pomodoro does not move on at 00:00, so Rust must
  // announce "time's up" rather than "take a break".
  const message =
    mode === 'pomodoro' && (overflowStartedAt !== null || overflowEnabled)
      ? OVERFLOW_MESSAGE
      : completionMessage(mode, pomodorosCompleted);

  return {
    mode,
    isRunning,
    // Overflow keeps the original deadline: Rust fires it exactly once
    // (fired_end_at) and then shows 00:00 while JS counts up. JS ignores the
    // resulting timer://complete because sessionEndAt is null by then.
    // Flow has no deadline at all.
    endAt: isRunning ? (sessionEndAt ?? overflowStartedAt) : null,
    // While running Rust counts down from `endAt`; leaving timeLeft out keeps
    // this payload stable so it is only sent when something really changes.
    timeLeft: isRunning ? 0 : timeLeft,
    total: getDuration(mode),
    color: themeColors?.[mode] ?? null,
    notify: notificationsEnabled,
    notificationTitle: message.title,
    notificationBody: message.body,
  };
};

const pushTimerState = () => {
  const payload = buildSyncPayload();
  const key = JSON.stringify(payload);
  if (key === lastSyncKey) return;
  lastSyncKey = key;
  invoke('sync_timer', { payload }).catch(() => {
    lastSyncKey = '';
  });
};

const handleAction = (action: string) => {
  const time = useTimeStore.getState();

  if (action === 'toggle') {
    if (time.isRunning) {
      time.pauseTimer();
    } else {
      void time.startTimer();
    }
  } else if (action === 'skip') {
    requestSkip();
  } else if (action === 'reset') {
    requestReset();
  } else if (action.startsWith('mode:')) {
    const mode = action.slice(5) as TimerMode;
    if (TIMER_MODES.includes(mode) && mode !== time.mode) {
      // Commitment mode asks first (the dialog is in the main window).
      if (needsGiveUpConfirmation()) requestSwitch(mode);
      else time.setMode(mode);
    }
  }
};

/**
 * Rust reached the deadline. If the (possibly throttled) JS timer has not
 * finished this session yet, finish it now through the wall-clock sync path
 * (which completes at most once per session) so the alarm sound, stats and
 * auto-start all run exactly once.
 */
const handleRustComplete = ({ endAt }: CompletePayload) => {
  const time = useTimeStore.getState();
  if (!time.isRunning || time.sessionEndAt === null) return;
  if (Math.abs(time.sessionEndAt - endAt) > 1000) return;
  // Rust may fire a few ms before JS's own clock reaches the deadline.
  void time.syncWithWallClock(Math.max(Date.now(), time.sessionEndAt));
};

/** Open external links in the system browser instead of a webview window. */
const interceptExternalLinks = () => {
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target as Element | null;
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;

      let url: URL;
      try {
        url = new URL(anchor.href);
      } catch {
        return;
      }
      if (!/^https?:$/.test(url.protocol) || url.origin === window.location.origin) return;

      event.preventDefault();
      void invoke('open_external', { url: url.href });
    },
    true
  );
};

export const initDesktop = async () => {
  if (initialized) return;
  initialized = true;

  interceptExternalLinks();

  useTimeStore.subscribe(pushTimerState);
  useSettingsStore.subscribe(pushTimerState);
  pushTimerState();

  await Promise.all([
    listen<string>('tray://action', (event) => handleAction(event.payload)),
    listen<CompletePayload>('timer://complete', (event) => handleRustComplete(event.payload)),
    listen('system://resume', () => {
      void useTimeStore.getState().syncWithWallClock();
    }),
  ]).catch(() => {});

  // The window starts hidden to avoid a white flash; show it after the first
  // paint (Rust also has a fallback timeout).
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      void invoke('frontend_ready').catch(() => {});
    });
  });
};
