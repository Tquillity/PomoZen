import { BREATH_CLIPS } from './breathPatterns';
import type { BreathClip, BreathVoice } from './breathPatterns';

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

const isClip = (name: string): name is BreathClip => (BREATH_CLIPS as readonly string[]).includes(name);

const urls: Partial<Record<BreathVoice, Partial<Record<BreathClip, string>>>> = {};
for (const [path, url] of Object.entries(files)) {
  const match = /\/breath\/(female|male)\/([^/]+)\.mp3$/.exec(path);
  if (!match || !isClip(match[2])) continue;
  const voice = match[1] as BreathVoice;
  (urls[voice] ??= {})[match[2]] = url;
}

export const getBreathClipUrl = (voice: BreathVoice, clip: BreathClip): string | undefined => urls[voice]?.[clip];

/** True when every clip is bundled for this voice. */
export const hasBreathClips = (voice: BreathVoice, clips: readonly BreathClip[]) =>
  clips.every((clip) => getBreathClipUrl(voice, clip) !== undefined);
