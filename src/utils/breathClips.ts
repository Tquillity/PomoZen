import { BREATH_CLIP_DURATIONS } from './breathClipDurations';
import { VOICE_CLIPS } from './breathPatterns';
import type { BreathVoice, VoiceClip } from './breathPatterns';

/**
 * Voice clips bundled from `src/assets/breath/<voice>/<clip>.mp3`.
 * Vite gives each file a content-hashed URL, so a re-recorded clip is never
 * served stale from a cache. `no-inline` keeps them as files: the CSP blocks
 * fetching `data:` URLs.
 */
const files = import.meta.glob<string>('../assets/breath/*/*.mp3', {
  eager: true,
  query: '?no-inline',
  import: 'default',
});

const isClip = (name: string): name is VoiceClip => (VOICE_CLIPS as readonly string[]).includes(name);

const urls: Partial<Record<BreathVoice, Partial<Record<VoiceClip, string>>>> = {};
for (const [path, url] of Object.entries(files)) {
  const match = /\/breath\/(female|male)\/([^/]+)\.mp3$/.exec(path);
  if (!match || !isClip(match[2])) continue;
  const voice = match[1] as BreathVoice;
  (urls[voice] ??= {})[match[2]] = url;
}

export const getBreathClipUrl = (voice: BreathVoice, clip: VoiceClip): string | undefined => urls[voice]?.[clip];

/** True when every clip is bundled for this voice. */
export const hasBreathClips = (voice: BreathVoice, clips: readonly VoiceClip[]) =>
  clips.every((clip) => getBreathClipUrl(voice, clip) !== undefined);

/**
 * Clip lengths for planning a session with this voice, or a lookup that
 * returns undefined when the system voice will be used instead.
 */
export const clipSecondsFor = (voice: BreathVoice | null, clips: readonly VoiceClip[]) => {
  const durations = voice ? BREATH_CLIP_DURATIONS[voice] : undefined;
  const recorded = voice !== null && hasBreathClips(voice, clips) && durations !== undefined;
  return (clip: VoiceClip): number | undefined => (recorded ? durations[clip] : undefined);
};
