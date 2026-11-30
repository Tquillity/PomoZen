import { useEffect, useRef } from 'react';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useTimeStore } from '../../store/useTimeStore';
import type { ZenTrack } from '../../store/useSettingsStore';

const TRACKS: Record<ZenTrack, string> = {
  rain: '/sounds/rain.mp3',
  forest: '/sounds/forest.mp3',
  white_noise: '/sounds/white_noise.mp3'
};

export const ZenPlayer = () => {
  const zenModeEnabled = useSettingsStore(state => state.zenModeEnabled);
  const zenTrack = useSettingsStore(state => state.zenTrack);
  const zenVolume = useSettingsStore(state => state.zenVolume);
  const zenStrategy = useSettingsStore(state => state.zenStrategy);
  const isAudioUnlocked = useSettingsStore(state => state.isAudioUnlocked);
  const mode = useTimeStore(state => state.mode);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playPromiseRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    const audio = new Audio();
    audio.loop = true;
    audioRef.current = audio;

    return () => {
      if (playPromiseRef.current) {
        playPromiseRef.current.then(() => {
          audio.pause();
        }).catch(() => {
          audio.pause();
        });
      } else {
        audio.pause();
      }
      audio.src = '';
      audio.load();
      audioRef.current = null;
      playPromiseRef.current = null;
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const targetSrc = TRACKS[zenTrack];

    if (!audio.src || !audio.src.endsWith(targetSrc)) {
        audio.src = targetSrc;
        audio.load();
    }

    const shouldPlay = isAudioUnlocked && zenModeEnabled && (
        zenStrategy === 'always' ||
        (zenStrategy === 'break_only' && mode !== 'pomodoro')
    );

    if (shouldPlay) {
      if (playPromiseRef.current) {
        playPromiseRef.current.then(() => {
          playPromiseRef.current = audio.play();
          playPromiseRef.current?.catch(() => {});
        }).catch(() => {
          playPromiseRef.current = audio.play();
          playPromiseRef.current?.catch(() => {});
        });
      } else {
        playPromiseRef.current = audio.play();
        playPromiseRef.current?.catch(() => {});
      }
    } else {
      if (playPromiseRef.current) {
        playPromiseRef.current.then(() => {
          audio.pause();
          playPromiseRef.current = null;
        }).catch(() => {
          audio.pause();
          playPromiseRef.current = null;
        });
      } else {
        audio.pause();
      }
    }
  }, [zenModeEnabled, zenTrack, zenStrategy, mode, isAudioUnlocked]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = zenVolume;
    }
  }, [zenVolume]);

  return null;
};