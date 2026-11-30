import { useEffect, useRef } from 'react';
import { useSettingsStore } from '../../store/useSettingsStore';
import type { ZenTrack } from '../../store/useSettingsStore';
import { useTimeStore } from '../../store/useTimeStore';
import { ZEN_TRACK_SOURCES, warmAudioCache } from '../../services/sound.service';
import { isFocusMode } from '../../types';
import { useFocusTicking } from '../../hooks/useFocusTicking';

/**
 * Plays the ambient mix: up to three looping tracks, each with its own volume.
 * Renders nothing; audio only starts once the first click unlocked audio.
 */
export const ZenPlayer = () => {
  const zenModeEnabled = useSettingsStore(state => state.zenModeEnabled);
  const zenLayers = useSettingsStore(state => state.zenLayers);
  const zenStrategy = useSettingsStore(state => state.zenStrategy);
  const isAudioUnlocked = useSettingsStore(state => state.isAudioUnlocked);
  const mode = useTimeStore(state => state.mode);
  useFocusTicking();
  const playersRef = useRef<Map<ZenTrack, HTMLAudioElement>>(new Map());
  const warmedRef = useRef<Set<ZenTrack>>(new Set());

  const shouldPlay = isAudioUnlocked && zenModeEnabled && (
    zenStrategy === 'always' || !isFocusMode(mode)
  );

  useEffect(() => {
    const players = playersRef.current;
    const wanted = new Set(zenLayers.map((layer) => layer.track));

    players.forEach((audio, track) => {
      if (!wanted.has(track)) {
        audio.pause();
        audio.src = '';
        players.delete(track);
      }
    });

    zenLayers.forEach(({ track, volume }) => {
      let audio = players.get(track);
      if (!audio) {
        // Don't download the (multi-MB) loop until it actually plays.
        audio = new Audio();
        audio.preload = 'none';
        audio.src = ZEN_TRACK_SOURCES[track];
        audio.loop = true;
        players.set(track, audio);
      }
      if (shouldPlay && !warmedRef.current.has(track)) {
        warmedRef.current.add(track);
        warmAudioCache(ZEN_TRACK_SOURCES[track]);
      }
      audio.volume = volume;
      if (shouldPlay) {
        audio.play().catch(() => {});
      } else {
        audio.pause();
      }
    });
  }, [zenLayers, shouldPlay]);

  useEffect(() => {
    const players = playersRef.current;
    return () => {
      players.forEach((audio) => {
        audio.pause();
        audio.src = '';
      });
      players.clear();
    };
  }, []);

  return null;
};
