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

const clickAudio = new Audio(CLICK_SRC);
const alarmAudio = new Audio(ALARM_SRC);
let tickAudio: HTMLAudioElement | null = null;

export const playClick = () => {
  clickAudio.currentTime = 0;
  clickAudio.play().catch(() => {});
};

export const playAlarm = () => {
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
