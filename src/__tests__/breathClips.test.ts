import { describe, expect, it } from 'vitest';

import { BREATH_CLIP_DURATIONS } from '../utils/breathClipDurations';
import { mp3DurationSeconds } from '../utils/mp3Duration';
import {
  BREATH_CLIPS,
  BREATH_PACES,
  BREATH_PATTERNS,
  BREATH_VOICES,
  clipsForPattern,
  PHASE_GAP_SECONDS,
  ROUTINE_PATTERNS,
  withPace,
} from '../utils/breathPatterns';

// Every bundled clip as a data URL, keyed by "<voice>/<clip>".
const files = import.meta.glob<string>('../assets/breath/*/*.mp3', { eager: true, query: '?inline', import: 'default' });
const clips = new Map(
  Object.entries(files).map(([path, url]) => [path.replace(/^.*\/breath\//, '').replace(/\.mp3$/, ''), url] as const)
);
const bytesOf = (dataUrl: string) => Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
/** Everything that must have a recorded voice: every clip must exist for both voices. */
const VOICED = [...BREATH_PATTERNS];
/** Breathing techniques and guided routines (timing is checked for clips that exist). */
const ALL_PATTERNS = [...BREATH_PATTERNS, ...ROUTINE_PATTERNS];

const durationOf = (voice: string, clip: string) => mp3DurationSeconds(bytesOf(clips.get(`${voice}/${clip}`)!));
const filesFor = (voice: string) =>
  [...clips.keys()].filter((key) => key.startsWith(`${voice}/`)).map((key) => key.slice(voice.length + 1));

describe('breathing voice clips', () => {
  it('measures MP3 durations', () => {
    expect(durationOf('female', 'hold')).toBeGreaterThan(0.5);
    expect(durationOf('female', 'hold')).toBeLessThan(2);
  });

  it.each(BREATH_VOICES.map((v) => v.id))('only contains known clips (%s)', (voice) => {
    filesFor(voice).forEach((name) => expect(BREATH_CLIPS).toContain(name));
  });

  it.each(BREATH_VOICES.map((v) => v.id))('has every clip of the voiced techniques (%s)', (voice) => {
    const files = filesFor(voice);
    VOICED.forEach((pattern) => {
      clipsForPattern(pattern).forEach((clip) => expect(files, `${voice}/${clip}`).toContain(clip));
    });
  });

  it.each(BREATH_VOICES.map((v) => v.id))('fits every phase clip inside its phase (%s)', (voice) => {
    const files = new Set(filesFor(voice));
    ALL_PATTERNS.forEach((pattern) => {
      pattern.phases.forEach((phase) => {
        if (!phase.clip || !files.has(phase.clip)) return;
        const seconds = durationOf(voice, phase.clip);
        expect(seconds, `${voice}/${phase.clip} in ${pattern.id} (${phase.seconds}s phase)`).toBeLessThanOrEqual(
          phase.seconds - PHASE_GAP_SECONDS
        );
      });
    });
  });

  it.each(BREATH_VOICES.map((v) => v.id))('keeps intros and the finish reasonably short (%s)', (voice) => {
    const files = new Set(filesFor(voice));
    ALL_PATTERNS.forEach((pattern) => {
      if (files.has(pattern.intro)) expect(durationOf(voice, pattern.intro)).toBeLessThan(15);
    });
    if (files.has('finish')) expect(durationOf(voice, 'finish')).toBeLessThan(5);
  });

  it.each(BREATH_VOICES.map((v) => v.id))('keeps every clip inside its phase at every pace (%s)', (voice) => {
    const files = new Set(filesFor(voice));
    ALL_PATTERNS.forEach((pattern) => {
      BREATH_PACES.forEach(({ value }) => {
        const paced = withPace(pattern, value, (clip) =>
          files.has(clip) ? durationOf(voice, clip) + PHASE_GAP_SECONDS : 0
        );
        paced.phases.forEach((phase) => {
          if (!phase.clip || !files.has(phase.clip)) return;
          expect(durationOf(voice, phase.clip) + PHASE_GAP_SECONDS, `${voice}/${phase.clip} ${pattern.id} @${value}`).toBeLessThanOrEqual(
            phase.seconds
          );
        });
      });
    });
  });

  it.each(BREATH_VOICES.map((v) => v.id))('has an up-to-date duration manifest (%s)', (voice) => {
    // Regenerate with: npx tsx scripts/gen-breath-clip-durations.ts
    const manifest = BREATH_CLIP_DURATIONS[voice] ?? {};
    expect(Object.keys(manifest).sort()).toEqual(filesFor(voice).sort());
    filesFor(voice).forEach((clip) =>
      expect(manifest[clip as keyof typeof manifest], `${voice}/${clip}`).toBeCloseTo(durationOf(voice, clip), 2)
    );
  });
});
