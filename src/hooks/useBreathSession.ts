import { useEffect, useRef, useState } from 'react';
import { startBreathSession } from '../services/breathGuide.service';
import type { BreathSession } from '../services/breathGuide.service';
import { useSettingsStore } from '../store/useSettingsStore';
import { getBreathPattern } from '../utils/breathPatterns';
import { DEFAULT_BREATH_PACE, ORB_EMPTY, orbScaleFor } from '../utils/breathPatterns';
import type { BreathEvent, BreathSchedule } from '../utils/breathPatterns';

export type BreathStatus = 'idle' | 'preparing' | 'running' | 'done';

export interface BreathSessionState {
  status: BreathStatus;
  event: BreathEvent | null;
  schedule: BreathSchedule | null;
  /** Circle size the current phase moves to (held during holds). */
  orbScale: number;
  start: () => void;
  stop: () => void;
}

/** Drives a guided breathing session with the user's saved breathing settings. */
export const useBreathSession = (): BreathSessionState => {
  const [status, setStatus] = useState<BreathStatus>('idle');
  const [event, setEvent] = useState<BreathEvent | null>(null);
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
      pattern: getBreathPattern(settings.breathPattern),
      minutes: settings.breathMinutes,
      pace: settings.breathPace[settings.breathPattern] ?? DEFAULT_BREATH_PACE,
      voice: settings.breathVoiceEnabled ? settings.breathVoice : null,
      background: settings.breathBackground,
      onEvent: (next) => {
        setEvent(next);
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
    session.ready.then((ready) => {
      if (sessionRef.current !== session) return;
      setSchedule(ready);
      setStatus('running');
    });
  };

  const stop = () => {
    sessionRef.current?.stop();
    sessionRef.current = null;
    setStatus('idle');
    setEvent(null);
  };

  return { status, event, schedule, orbScale, start, stop };
};
