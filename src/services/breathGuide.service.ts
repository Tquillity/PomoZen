import { BREATH_CLIP_DURATIONS } from '../utils/breathClipDurations';
import { getBreathClipUrl, hasBreathClips } from '../utils/breathClips';
import {
  VOICE_CLIP_TEXT,
  clipsForPattern,
  ORB_EMPTY,
  ORB_FULL,
  orbScaleFor,
  planSession,
} from '../utils/breathPatterns';
import type { BreathEvent, BreathPattern, BreathSchedule, BreathVoice, VoiceClip } from '../utils/breathPatterns';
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
  /** Phase length multiplier (see BREATH_PACES). */
  pace: number;
  minutes: number;
  voice: BreathVoice | null;
  background: BreathBackground;
  /** `lateSeconds` is how far past its time the event was delivered (0 when on time). */
  onEvent: (event: BreathEvent, lateSeconds: number) => void;
  onDone: () => void;
}

export interface BreathSession {
  /** Resolves with the final schedule once audio is ready and the session has started. */
  ready: Promise<BreathSchedule>;
  stop: () => void;
}

/** Seconds the outro is given before the session counts as finished. */
const OUTRO_SECONDS = 5;
/** Small lead so the first cue isn't clipped while everything is scheduled. */
const START_LEAD_SECONDS = 0.15;
const VOICE_GAIN = 0.95;
/** Visual cues may fire this much before their time (one animation frame is ~16 ms). */
const TIMER_TOLERANCE_SECONDS = 0.004;
/** Wait at most this long for the browser to start audio before going silent. */
const RESUME_TIMEOUT_MS = 1500;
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

let activeSessions = 0;
/** Lets the shared context sleep between sessions (after fades finish) so it doesn't hold the audio device. */
const releaseContext = () => {
  activeSessions = Math.max(0, activeSessions - 1);
  setTimeout(() => {
    if (activeSessions !== 0) return;
    if (sharedContext?.state === 'running') sharedContext.suspend().catch(() => {});
    // Decoded PCM is large (several MB per routine); the mp3s stay in the
    // service-worker cache, so re-decoding next session is cheap.
    bufferCache.clear();
  }, 600);
};

/** Seconds between scheduling a sound and hearing it. */
export const outputLatencySeconds = (ctx: AudioContext) => {
  const output = Number.isFinite(ctx.outputLatency) ? ctx.outputLatency : 0;
  const base = Number.isFinite(ctx.baseLatency) ? ctx.baseLatency : 0;
  // Some browsers report outputLatency as 0; baseLatency is then the best guess.
  return Math.min(0.5, Math.max(0, output + base));
};

const waitForRunning = async (ctx: AudioContext) => {
  if (ctx.state === 'running') return true;
  try {
    await Promise.race([ctx.resume(), new Promise((resolve) => setTimeout(resolve, RESUME_TIMEOUT_MS))]);
  } catch {
    // Resume refused.
  }
  // Re-read: resume() changes the state asynchronously.
  return (ctx.state as AudioContextState) === 'running';
};

const loadClip = async (ctx: AudioContext, voice: BreathVoice, clip: VoiceClip): Promise<AudioBuffer> => {
  const src = getBreathClipUrl(voice, clip);
  if (!src) throw new Error(`Missing breath clip ${voice}/${clip}`);
  const cached = bufferCache.get(src);
  if (cached) return cached;
  // Local static asset (runtime-cached by the service worker after first use), not a network API.
  const response = await fetch(src);
  if (!response.ok) throw new Error(`Missing breath clip ${src}`);
  const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
  bufferCache.set(src, buffer);
  return buffer;
};

const loadClips = async (ctx: AudioContext, voice: BreathVoice, clips: VoiceClip[]) => {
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
    const target = event.kind === 'phase' && event.phase ? orbScaleFor(event.phase) : null;
    if (target === null || !event.phase) return;
    const start = t0 + event.at;
    const end = start + event.phase.seconds;
    // Same curve as the circle: 0 when empty, 1 when full.
    const fullness = (target - ORB_EMPTY) / (ORB_FULL - ORB_EMPTY);
    master.gain.setValueAtTime(level, start);
    filter.frequency.setValueAtTime(cutoff, start);
    level = PAD_LEVEL_LOW + (PAD_LEVEL_HIGH - PAD_LEVEL_LOW) * fullness;
    cutoff = 500 + 900 * fullness;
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
  if (ctx) {
    activeSessions += 1;
    cleanups.push(releaseContext);
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  // Ambient tracks start right away for the same reason.
  cleanups.push(startAmbient(background));

  const prepareVoice = async (): Promise<Map<VoiceClip, AudioBuffer> | null> => {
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
      const buffers = await loadClips(ctx, voice, clips);
      // Clips are useless if the browser won't start audio: use the system voice.
      if (!(await waitForRunning(ctx))) {
        useSystemVoice = hasSpeech();
        return null;
      }
      return buffers;
    } catch {
      useSystemVoice = hasSpeech();
      return null;
    }
  };

  const run = (buffers: Map<VoiceClip, AudioBuffer> | null): BreathSchedule => {
    // Same plan the setup screen previews: the bundled duration manifest,
    // falling back to the decoded buffer, keeps every phase longer than its clip.
    const manifest = voice ? BREATH_CLIP_DURATIONS[voice] : undefined;
    const schedule = planSession(pattern, options.minutes, options.pace, (clip) =>
      buffers ? (manifest?.[clip] ?? buffers.get(clip)?.duration) : undefined
    );
    if (stopped) return schedule;

    const t0 = ctx ? ctx.currentTime + START_LEAD_SECONDS : 0;
    let stopVoice = () => {};
    if (ctx && buffers) {
      const gain = ctx.createGain();
      gain.gain.value = VOICE_GAIN;
      gain.connect(ctx.destination);
      const sources = schedule.events.flatMap((event) => {
        const buffer = event.clip ? buffers.get(event.clip) : undefined;
        if (!buffer) return [];
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(gain);
        source.start(t0 + event.at);
        return [source];
      });
      stopVoice = () =>
        sources.forEach((source) => {
          try {
            source.stop();
          } catch {
            // Not started yet or already stopped.
          }
        });
      cleanups.push(stopVoice);
    }
    if (ctx && ctx.state === 'running' && background === 'pad') cleanups.push(schedulePad(ctx, schedule, t0));

    // Visual cues follow the audio clock, shifted by the output latency
    // (large on Bluetooth headphones), so the circle moves when the voice is
    // actually heard. Without running audio they follow the system clock.
    let audioClock = ctx !== null && ctx.state === 'running';
    const latency = audioClock && ctx ? outputLatencySeconds(ctx) : 0;
    let startedAt = performance.now() + (audioClock ? START_LEAD_SECONDS * 1000 : 0);
    const heardSeconds = () =>
      audioClock && ctx ? ctx.currentTime - t0 - latency : (performance.now() - startedAt) / 1000;

    // If the browser suspends or interrupts audio mid-session (a phone call,
    // another app taking the output), keep the circle going on the system
    // clock and let the system voice read the remaining cues.
    if (ctx && audioClock) {
      const onStateChange = () => {
        if (stopped || !audioClock || (ctx.state as AudioContextState) === 'running') return;
        const heard = heardSeconds();
        audioClock = false;
        startedAt = performance.now() - heard * 1000;
        stopVoice();
        if (buffers) useSystemVoice = hasSpeech();
        ctx.resume().catch(() => {});
      };
      ctx.addEventListener('statechange', onStateChange);
      cleanups.push(() => ctx.removeEventListener('statechange', onStateChange));
    }

    const fireAt = (sessionSeconds: number, fn: (lateSeconds: number) => void) => {
      const check = () => {
        if (stopped) return;
        const remaining = sessionSeconds - heardSeconds();
        // setTimeout can fire early or late; re-check against the clock.
        if (remaining > TIMER_TOLERANCE_SECONDS) {
          timeouts.push(setTimeout(check, Math.max(1, remaining * 1000)));
          return;
        }
        fn(Math.max(0, -remaining));
      };
      check();
    };

    schedule.events.forEach((event) =>
      fireAt(event.at, (late) => {
        options.onEvent(event, late);
        if (useSystemVoice && event.clip) speak(VOICE_CLIP_TEXT[event.clip]);
      })
    );
    fireAt(schedule.totalSeconds + OUTRO_SECONDS, () => {
      cleanups.splice(0).forEach((cleanup) => cleanup());
      options.onDone();
    });
    return schedule;
  };

  const ready = prepareVoice()
    .then(async (buffers) => {
      if (ctx && !buffers && background === 'pad') await waitForRunning(ctx);
      return buffers;
    })
    .then(run);

  const stop = () => {
    if (stopped) return;
    stopped = true;
    timeouts.forEach(clearTimeout);
    cleanups.splice(0).forEach((cleanup) => cleanup());
    if (useSystemVoice && hasSpeech()) window.speechSynthesis.cancel();
  };

  return { ready, stop };
};
