import { useEffect, useRef, useState } from 'react';
import { startBreathSession } from '../services/breathGuide.service';
import type { BreathSession } from '../services/breathGuide.service';
import { useSettingsStore } from '../store/useSettingsStore';
import { getBreathPattern } from '../utils/breathPatterns';
import { DEFAULT_BREATH_PACE, ORB_EMPTY, orbScaleFor } from '../utils/breathPatterns';
import type { BreathEvent, BreathPattern, BreathSchedule } from '../utils/breathPatterns';

export type BreathStatus = 'idle' | 'preparing' | 'running' | 'done';

export interface BreathSessionState {
  status: BreathStatus;
  event: BreathEvent | null;
  /** Seconds the current event was delivered late; the view shortens its animation by this. */
  lateSeconds: number;
  schedule: BreathSchedule | null;
  /** Circle size the current phase moves to (held during holds). */
  orbScale: number;
  start: () => void;
  stop: () => void;
}

export interface SessionConfig {
  pattern: BreathPattern;
  minutes: number;
  pace: number;
}

/** The saved breathing technique, length and pace. */
const breathingConfig = (): SessionConfig => {
  const settings = useSettingsStore.getState();
  return {
    pattern: getBreathPattern(settings.breathPattern),
    minutes: settings.breathMinutes,
    pace: settings.breathPace[settings.breathPattern] ?? DEFAULT_BREATH_PACE,
  };
};

/**
 * Drives a guided session (breathing by default, or a routine via `getConfig`)
 * with the user's saved voice and background.
 */
export const useBreathSession = (getConfig: () => SessionConfig = breathingConfig): BreathSessionState => {
  const [status, setStatus] = useState<BreathStatus>('idle');
  const [event, setEvent] = useState<BreathEvent | null>(null);
  const [lateSeconds, setLateSeconds] = useState(0);
  const [schedule, setSchedule] = useState<BreathSchedule | null>(null);
  const [orbScale, setOrbScale] = useState(ORB_EMPTY);
  const sessionRef = useRef<BreathSession | null>(null);

  useEffect(() => () => sessionRef.current?.stop(), []);

  const start = () => {
    sessionRef.current?.stop();
    const settings = useSettingsStore.getState();
    // Starting a breathing session is a user gesture: unlock audio app-wide.
    if (!settings.isAudioUnlocked) settings.unlockAudio();
    setStatus('preparing');
    setEvent(null);
    setOrbScale(ORB_EMPTY);
    const session = startBreathSession({
      ...getConfig(),
      voice: settings.breathVoiceEnabled ? settings.breathVoice : null,
      background: settings.breathBackground,
      onEvent: (next, late) => {
        // Cues inside a step are spoken only.
        if (next.kind === 'cue') return;
        setEvent(next);
        setLateSeconds(late);
        const target = next.phase ? orbScaleFor(next.phase) : null;
        if (target !== null) setOrbScale(target);
        if (next.kind === 'outro') setOrbScale(ORB_EMPTY);
      },
      onDone: () => {
        sessionRef.current = null;
        setStatus('done');
      },
    });
    sessionRef.current = session;
    session.ready
      .then((ready) => {
        if (sessionRef.current !== session) return;
        setSchedule(ready);
        setStatus('running');
      })
      .catch(() => {
        if (sessionRef.current !== session) return;
        session.stop();
        sessionRef.current = null;
        setStatus('idle');
      });
  };

  const stop = () => {
    sessionRef.current?.stop();
    sessionRef.current = null;
    setStatus('idle');
    setEvent(null);
  };

  return { status, event, lateSeconds, schedule, orbScale, start, stop };
};
