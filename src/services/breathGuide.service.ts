import { getBreathClipUrl, hasBreathClips } from '../utils/breathClips';
import { buildBreathSchedule, clipsForPattern } from '../utils/breathPatterns';
import type { BreathClip, BreathEvent, BreathPattern, BreathSchedule, BreathVoice } from '../utils/breathPatterns';
import type { BreathBackground } from '../store/useSettingsStore';
import { ZEN_TRACK_SOURCES } from './sound.service';

/**
 * Runs a guided breathing session.
 *
 * Voice: the bundled clips (src/assets/breath/<voice>) are decoded once and
 * every cue is scheduled up front on the Web Audio clock, so timing stays
 * exact for the whole session. If the clips can't be loaded (or Web Audio is
 * missing) the system voice (speechSynthesis) reads the cues instead, and
 * without either the session runs silently.
 *
 * Background: an optional synthesized pad that swells with each inhale and
 * settles with each exhale (no file, works offline), or one of the ambient
 * tracks played softly.
 *
 * Visual cues are delivered through `onEvent`, driven by timeouts measured
 * from the session start so they don't drift.
 */

export interface BreathSessionOptions {
  pattern: BreathPattern;
  minutes: number;
  voice: BreathVoice | null;
  background: BreathBackground;
  onEvent: (event: BreathEvent) => void;
  onDone: () => void;
}

export interface BreathSession {
  /** Resolves with the final schedule once audio is ready and the session has started. */
  ready: Promise<BreathSchedule>;
  stop: () => void;
}

/** Seconds the outro is given before the session counts as finished. */
const OUTRO_SECONDS = 5;
/** Pause after the intro clip before the first cue. */
const INTRO_GAP_SECONDS = 1.2;
/** Small lead so the first cue isn't clipped while everything is scheduled. */
const START_LEAD_SECONDS = 0.15;
const VOICE_GAIN = 0.95;
const PAD_LEVEL_LOW = 0.05;
const PAD_LEVEL_HIGH = 0.11;
const AMBIENT_VOLUME = 0.22;

type AudioContextCtor = typeof AudioContext;

const getAudioContextCtor = (): AudioContextCtor | undefined => {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext;
};

let sharedContext: AudioContext | null = null;
const bufferCache = new Map<string, AudioBuffer>();

const getContext = (): AudioContext | null => {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  try {
    if (!sharedContext || sharedContext.state === 'closed') sharedContext = new Ctor();
    return sharedContext;
  } catch {
    return null;
  }
};

const loadClip = async (ctx: AudioContext, voice: BreathVoice, clip: BreathClip): Promise<AudioBuffer> => {
  const src = getBreathClipUrl(voice, clip);
  if (!src) throw new Error(`Missing breath clip ${voice}/${clip}`);
  const cached = bufferCache.get(src);
  if (cached) return cached;
  // Local static asset (precached by the service worker), not a network API.
  const response = await fetch(src);
  if (!response.ok) throw new Error(`Missing breath clip ${src}`);
  const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
  bufferCache.set(src, buffer);
  return buffer;
};

const loadClips = async (ctx: AudioContext, voice: BreathVoice, clips: BreathClip[]) => {
  const buffers = await Promise.all(clips.map((clip) => loadClip(ctx, voice, clip)));
  return new Map(clips.map((clip, i) => [clip, buffers[i]] as const));
};

const hasSpeech = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

const speak = (text: string) => {
  if (!hasSpeech()) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.85;
    window.speechSynthesis.speak(utterance);
  } catch {
    // The system voice is a best-effort fallback.
  }
};

/** Soft open-fifth pad (D3, A3, D4, F#4) through a low-pass filter. */
const PAD_FREQUENCIES = [146.83, 220, 293.66, 369.99];

const schedulePad = (ctx: AudioContext, schedule: BreathSchedule, t0: number) => {
  const master = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.7;
  filter.connect(master);
  master.connect(ctx.destination);

  const oscillators = PAD_FREQUENCIES.flatMap((frequency, i) =>
    [-4, 4].map((detune) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.value = frequency;
      osc.detune.value = detune;
      const gain = ctx.createGain();
      gain.gain.value = i === 0 ? 0.5 : 0.3;
      osc.connect(gain);
      gain.connect(filter);
      osc.start(t0);
      return osc;
    })
  );

  // Fade in during the intro.
  master.gain.setValueAtTime(0, t0);
  master.gain.linearRampToValueAtTime(PAD_LEVEL_LOW, t0 + 3);
  filter.frequency.setValueAtTime(500, t0);

  // Follow the breath: open up on the inhale, settle on the exhale.
  let level = PAD_LEVEL_LOW;
  let cutoff = 500;
  schedule.events.forEach((event) => {
    if (event.kind !== 'phase' || !event.phase || event.phase.motion === 'still') return;
    const start = t0 + event.at;
    const end = start + event.phase.seconds;
    const expand = event.phase.motion === 'expand';
    master.gain.setValueAtTime(level, start);
    filter.frequency.setValueAtTime(cutoff, start);
    level = expand ? PAD_LEVEL_HIGH : PAD_LEVEL_LOW;
    cutoff = expand ? 1400 : 500;
    master.gain.linearRampToValueAtTime(level, end);
    filter.frequency.linearRampToValueAtTime(cutoff, end);
  });

  // Fade out over the outro.
  const fadeStart = t0 + schedule.totalSeconds;
  const fadeEnd = fadeStart + OUTRO_SECONDS;
  master.gain.setValueAtTime(level, fadeStart);
  master.gain.linearRampToValueAtTime(0, fadeEnd);
  oscillators.forEach((osc) => osc.stop(fadeEnd + 0.1));

  return () => {
    const now = ctx.currentTime;
    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0, now + 0.3);
      oscillators.forEach((osc) => osc.stop(now + 0.35));
    } catch {
      // Already stopped.
    }
  };
};

const startAmbient = (background: BreathBackground) => {
  if (background === 'none' || background === 'pad') return () => {};
  const audio = new Audio(ZEN_TRACK_SOURCES[background]);
  audio.loop = true;
  audio.volume = AMBIENT_VOLUME;
  audio.play().catch(() => {});
  return () => {
    audio.pause();
    audio.src = '';
  };
};

export const startBreathSession = (options: BreathSessionOptions): BreathSession => {
  const { pattern, voice, background } = options;
  const timeouts: ReturnType<typeof setTimeout>[] = [];
  const cleanups: (() => void)[] = [];
  let stopped = false;
  let useSystemVoice = false;

  // Create/resume the context synchronously, inside the click that started
  // the session, so the browser's autoplay policy allows it.
  const needsContext = voice !== null || background === 'pad';
  const ctx = needsContext ? getContext() : null;
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  // Ambient tracks start right away for the same reason.
  cleanups.push(startAmbient(background));

  const prepareVoice = async (): Promise<Map<BreathClip, AudioBuffer> | null> => {
    if (!voice) return null;
    if (!ctx) {
      useSystemVoice = hasSpeech();
      return null;
    }
    const clips = clipsForPattern(pattern);
    if (!hasBreathClips(voice, clips)) {
      useSystemVoice = hasSpeech();
      return null;
    }
    try {
      return await loadClips(ctx, voice, clips);
    } catch {
      useSystemVoice = hasSpeech();
      return null;
    }
  };

  const run = (buffers: Map<BreathClip, AudioBuffer> | null): BreathSchedule => {
    const introClip = buffers?.get(pattern.intro);
    const introSeconds = introClip
      ? Math.max(pattern.introSeconds, introClip.duration + INTRO_GAP_SECONDS)
      : pattern.introSeconds;
    const schedule = buildBreathSchedule(pattern, options.minutes, introSeconds);
    if (stopped) return schedule;

    const t0 = ctx ? ctx.currentTime + START_LEAD_SECONDS : 0;
    if (ctx && buffers) {
      const gain = ctx.createGain();
      gain.gain.value = VOICE_GAIN;
      gain.connect(ctx.destination);
      const sources = schedule.events.flatMap((event) => {
        const buffer = buffers.get(event.clip);
        if (!buffer) return [];
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(gain);
        source.start(t0 + event.at);
        return [source];
      });
      cleanups.push(() =>
        sources.forEach((source) => {
          try {
            source.stop();
          } catch {
            // Not started yet or already stopped.
          }
        })
      );
    }
    if (ctx && background === 'pad') cleanups.push(schedulePad(ctx, schedule, t0));

    const leadMs = ctx ? START_LEAD_SECONDS * 1000 : 0;
    const startedAt = performance.now() + leadMs;
    schedule.events.forEach((event) => {
      timeouts.push(
        setTimeout(() => {
          if (stopped) return;
          options.onEvent(event);
          if (useSystemVoice) speak(event.text);
        }, Math.max(0, startedAt + event.at * 1000 - performance.now()))
      );
    });
    timeouts.push(
      setTimeout(() => {
        if (stopped) return;
        cleanups.splice(0).forEach((cleanup) => cleanup());
        options.onDone();
      }, Math.max(0, startedAt + (schedule.totalSeconds + OUTRO_SECONDS) * 1000 - performance.now()))
    );
    return schedule;
  };

  const ready = prepareVoice().then(run);

  const stop = () => {
    if (stopped) return;
    stopped = true;
    timeouts.forEach(clearTimeout);
    cleanups.splice(0).forEach((cleanup) => cleanup());
    if (useSystemVoice && hasSpeech()) window.speechSynthesis.cancel();
  };

  return { ready, stop };
};
