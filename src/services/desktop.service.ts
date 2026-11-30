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

import { useCommitmentStore } from '../store/useCommitmentStore';
import { useIntentionStore } from '../store/useIntentionStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTimeStore } from '../store/useTimeStore';
import { useUpdateStore } from '../store/useUpdateStore';
import { needsGiveUpConfirmation, requestReset, requestSkip, requestSwitch } from './focusActions';
import { buildSessionEndActions, handleNotificationAction } from './notificationActions';
import type { NotificationAction } from './notificationActions';
import { checkForUpdates, hasPendingUpdate, installUpdate } from './updater.service';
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
  /** Count-up anchor (ms) while Flow or overflow runs. */
  countUpSince: number | null;
  /** Elapsed seconds of a paused Flow session. */
  countUpSeconds: number;
  overflow: boolean;
  intention: string | null;
  actions: NotificationAction[];
}

interface IdlePayload {
  idleSeconds: number;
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
  const {
    mode,
    isRunning,
    sessionEndAt,
    timeLeft,
    pomodorosCompleted,
    overflowStartedAt,
    flowStartedAt,
    countUpSeconds,
  } = useTimeStore.getState();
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
    // Rust counts up from the anchor itself; the paused Flow value is static.
    countUpSince: isRunning ? (overflowStartedAt ?? flowStartedAt) : null,
    countUpSeconds: isRunning ? 0 : countUpSeconds,
    overflow: overflowStartedAt !== null,
    intention: useIntentionStore.getState().currentIntention,
    actions: buildSessionEndActions(),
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

const showMainWindow = () => {
  void invoke('desktop_action', { action: 'window:show' }).catch(() => {});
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

  // Commitment mode asked "Give up this session?": the dialog is in the main
  // window, which may be hidden in the tray.
  if (useCommitmentStore.getState().pending !== null) showMainWindow();
};

/**
 * No input for a while during focus (Rust's idle watcher): pause, and give
 * the away time back so it is not counted as focus.
 */
export const handleIdlePause = ({ idleSeconds }: IdlePayload) => {
  const time = useTimeStore.getState();
  if (!time.isRunning || time.overflowStartedAt !== null) return;
  if (time.mode !== 'pomodoro' && time.mode !== 'flow') return;
  const away = Math.max(0, Math.floor(idleSeconds));
  time.pauseTimer();
  const paused = useTimeStore.getState();
  if (paused.isRunning) return;
  if (paused.mode === 'flow') {
    useTimeStore.setState({ countUpSeconds: Math.max(0, paused.countUpSeconds - away) });
  } else if (paused.mode === 'pomodoro') {
    useTimeStore.setState({ timeLeft: Math.min(getDuration('pomodoro'), paused.timeLeft + away) });
  }
};

// --- Updates (tray item, badge, notifications) ---

let manualCheck = false;
let announcedVersion: string | null = null;
let lastReportedUpdate: string | null | undefined;

const pushUpdateState = () => {
  const { status, version } = useUpdateStore.getState();
  const installable =
    hasPendingUpdate() && version !== null && status !== 'downloading' && status !== 'ready';
  const reported = installable ? version : null;
  if (reported !== lastReportedUpdate) {
    lastReportedUpdate = reported;
    void invoke('set_update_available', { version: reported }).catch(() => {
      lastReportedUpdate = undefined;
    });
  }
  // A background check found a new version: make sure it is seen, once.
  if (status === 'available' && version && version !== announcedVersion) {
    announcedVersion = version;
    if (!manualCheck) void invoke('announce_update', { version }).catch(() => {});
  }
};

const notify = (title: string, body: string) =>
  invoke('show_notification', { title, body }).catch(() => {});

/** "Check for updates" from the tray: always answer, even when up to date. */
export const handleManualUpdateCheck = async () => {
  manualCheck = true;
  let result;
  try {
    result = await checkForUpdates();
  } finally {
    manualCheck = false;
  }
  if (result === 'available') {
    useUpdateStore.getState().setState({ dismissed: false });
    showMainWindow();
  } else if (result === 'up-to-date') {
    const version = await invoke<{ version: string }>('get_desktop_settings')
      .then((s) => s.version)
      .catch(() => null);
    void notify('PomoZen is up to date', version ? `You have the latest version (v${version}).` : 'You have the latest version.');
  } else if (result === 'error') {
    void notify("Couldn't check for updates", 'Check your internet connection and try again.');
  } else if (result === 'busy' && useUpdateStore.getState().status !== 'checking') {
    showMainWindow();
  }
};

const handleInstallUpdate = () => {
  showMainWindow();
  void installUpdate();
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
  useIntentionStore.subscribe(pushTimerState);
  pushTimerState();
  useUpdateStore.subscribe(pushUpdateState);

  await Promise.all([
    listen<string>('tray://action', (event) => handleAction(event.payload)),
    listen<string>('notify://action', (event) => handleNotificationAction(event.payload)),
    listen<IdlePayload>('idle://pause', (event) => handleIdlePause(event.payload)),
    listen('tray://check-updates', () => void handleManualUpdateCheck()),
    listen('tray://install-update', handleInstallUpdate),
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
