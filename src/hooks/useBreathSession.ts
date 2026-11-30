import { useEffect, useRef, useState } from 'react';
import { startBreathSession } from '../services/breathGuide.service';
import type { BreathSession } from '../services/breathGuide.service';
import { useSettingsStore } from '../store/useSettingsStore';
import { getBreathPattern } from '../utils/breathPatterns';
import type { BreathEvent, BreathMotion, BreathSchedule } from '../utils/breathPatterns';

export type BreathStatus = 'idle' | 'preparing' | 'running' | 'done';

export interface BreathSessionState {
  status: BreathStatus;
  event: BreathEvent | null;
  schedule: BreathSchedule | null;
  /** Latest non-still motion, so the orb holds its size during holds. */
  orb: Exclude<BreathMotion, 'still'>;
  start: () => void;
  stop: () => void;
}

/** Drives a guided breathing session with the user's saved breathing settings. */
export const useBreathSession = (): BreathSessionState => {
  const [status, setStatus] = useState<BreathStatus>('idle');
  const [event, setEvent] = useState<BreathEvent | null>(null);
  const [schedule, setSchedule] = useState<BreathSchedule | null>(null);
  const [orb, setOrb] = useState<Exclude<BreathMotion, 'still'>>('contract');
  const sessionRef = useRef<BreathSession | null>(null);

  useEffect(() => () => sessionRef.current?.stop(), []);

  const start = () => {
    sessionRef.current?.stop();
    const settings = useSettingsStore.getState();
    // Starting a breathing session is a user gesture: unlock audio app-wide.
    if (!settings.isAudioUnlocked) settings.unlockAudio();
    setStatus('preparing');
    setEvent(null);
    setOrb('contract');
    const session = startBreathSession({
      pattern: getBreathPattern(settings.breathPattern),
      minutes: settings.breathMinutes,
      voice: settings.breathVoiceEnabled ? settings.breathVoice : null,
      background: settings.breathBackground,
      onEvent: (next) => {
        setEvent(next);
        if (next.phase && next.phase.motion !== 'still') setOrb(next.phase.motion);
        if (next.kind === 'outro') setOrb('contract');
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

  return { status, event, schedule, orb, start, stop };
};
