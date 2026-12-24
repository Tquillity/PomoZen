import { useSettingsStore } from '../store/useSettingsStore';
import type { ZenTrack } from '../store/useSettingsStore';

const CLICK_SRC = '/sounds/click.mp3';
const ALARM_SRC = '/sounds/alarm.mp3';
const TICK_SRC = '/sounds/tick.mp3';

/** Ambient loops (all generated or bundled offline, cached by the PWA). */
export const ZEN_TRACK_SOURCES: Record<ZenTrack, string> = {
  rain: '/sounds/rain.mp3',
  forest: '/sounds/forest.mp3',
  white_noise: '/sounds/white_noise.mp3',
  brown_noise: '/sounds/brown_noise.mp3',
  pink_noise: '/sounds/pink_noise.mp3',
};

export const ZEN_TRACK_LABELS: Record<ZenTrack, string> = {
  rain: 'Heavy Rain',
  forest: 'Forest Morning',
  white_noise: 'White Noise',
  brown_noise: 'Brown Noise',
  pink_noise: 'Soft Fan (Pink Noise)',
};

/** Quiet on purpose: the tick should sit far below the ambient mix. */
const TICK_VOLUME = 0.25;

/**
 * Creates an audio element that does not download anything until it is
 * needed. `new Audio(src)` starts fetching immediately, which used to pull
 * the sounds in on page load and hurt first-load performance.
 */
const createIdleAudio = (src: string): HTMLAudioElement => {
  const audio = new Audio();
  audio.preload = 'none';
  audio.src = src;
  return audio;
};

const clickAudio = createIdleAudio(CLICK_SRC);
const alarmAudio = createIdleAudio(ALARM_SRC);
let tickAudio: HTMLAudioElement | null = null;
let alarmPrimed = false;

/**
 * Fetch the alarm once the user has interacted (first Start click), so it is
 * buffered (and cached by the service worker for offline use) before the
 * first session ends.
 */
/**
 * Media elements fetch with a Range header and get a 206 back, which the
 * service worker will not store. A plain fetch of the same URL puts the full
 * file in the sound cache so the sound also plays offline. Only runs when a
 * service worker controls the page (web/PWA, not the desktop app or tests).
 */
export const warmAudioCache = (src: string) => {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.controller) return;
  if (typeof fetch !== 'function') return;
  fetch(src).catch(() => {});
};

const primeAlarm = () => {
  if (alarmPrimed) return;
  alarmPrimed = true;
  alarmAudio.preload = 'auto';
  alarmAudio.load();
  // iOS only lets an element play later if it was first played inside a user
  // gesture. playClick runs in one, so start and stop the alarm silently here.
  alarmAudio.muted = true;
  const played = alarmAudio.play();
  if (played && typeof played.then === 'function') {
    played
      .then(() => {
        alarmAudio.pause();
        alarmAudio.currentTime = 0;
      })
      .catch(() => {})
      .finally(() => {
        alarmAudio.muted = false;
      });
  } else {
    alarmAudio.muted = false;
  }
  [CLICK_SRC, ALARM_SRC, TICK_SRC].forEach(warmAudioCache);
};

export const playClick = () => {
  // "Sound Effects" off silences clicks too, not just the alarm.
  if (useSettingsStore.getState().soundEnabled) {
    clickAudio.currentTime = 0;
    clickAudio.play().catch(() => {});
  }
  primeAlarm();
};

export const playAlarm = () => {
  alarmPrimed = true;
  alarmAudio.currentTime = 0;
  alarmAudio.play().catch(() => {});
};

/** Soft focus tick, created lazily so users who never enable it don't load it. */
export const playTick = () => {
  if (!tickAudio) {
    tickAudio = new Audio(TICK_SRC);
    tickAudio.volume = TICK_VOLUME;
  }
  tickAudio.currentTime = 0;
  tickAudio.play().catch(() => {});
};

export const requestNotificationPermission = () => {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
};

export const sendNotification = (title: string, body: string) => {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body, icon: '/pwa-192x192.png' });
  }
};
