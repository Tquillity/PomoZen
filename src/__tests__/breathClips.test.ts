import { describe, expect, it } from 'vitest';

import { BREATH_CLIP_DURATIONS } from '../utils/breathClipDurations';
import { mp3DurationSeconds } from '../utils/mp3Duration';
import {
  VOICE_CLIPS,
  BREATH_PACES,
  BREATH_PATTERNS,
  BREATH_VOICES,
  clipsForPattern,
  PHASE_GAP_SECONDS,
  ROUTINE_PATTERNS,
  CLIP_SPILL_SECONDS,
  clipWindowSeconds,
  outroOf,
  planSession,
} from '../utils/breathPatterns';

/** Silence required between two voice clips (cues inside a step may sit a little closer than a phase change). */
const MIN_CLIP_GAP_SECONDS = 0.25;

// Every bundled clip as a data URL, keyed by "<voice>/<clip>".
const files = import.meta.glob<string>('../assets/breath/*/*.mp3', { eager: true, query: '?inline', import: 'default' });
const clips = new Map(
  Object.entries(files).map(([path, url]) => [path.replace(/^.*\/breath\//, '').replace(/\.mp3$/, ''), url] as const)
);
const bytesOf = (dataUrl: string) => Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
/** Everything that must have a recorded voice: every clip must exist for both voices. */
const VOICED = [...BREATH_PATTERNS, ...ROUTINE_PATTERNS];
/** Breathing techniques and guided routines (timing is checked for clips that exist). */
const ALL_PATTERNS = [...BREATH_PATTERNS, ...ROUTINE_PATTERNS];

const durations = new Map<string, number>();
const durationOf = (voice: string, clip: string) => {
  const key = `${voice}/${clip}`;
  if (!durations.has(key)) durations.set(key, mp3DurationSeconds(bytesOf(clips.get(key)!)));
  return durations.get(key)!;
};
const filesFor = (voice: string) =>
  [...clips.keys()].filter((key) => key.startsWith(`${voice}/`)).map((key) => key.slice(voice.length + 1));

describe('breathing voice clips', () => {
  it('measures MP3 durations', () => {
    expect(durationOf('female', 'hold')).toBeGreaterThan(0.5);
    expect(durationOf('female', 'hold')).toBeLessThan(2);
  });

  it.each(BREATH_VOICES.map((v) => v.id))('only contains known clips (%s)', (voice) => {
    filesFor(voice).forEach((name) => expect(VOICE_CLIPS).toContain(name));
  });

  it.each(BREATH_VOICES.map((v) => v.id))('has every clip of the voiced techniques (%s)', (voice) => {
    const files = filesFor(voice);
    VOICED.forEach((pattern) => {
      clipsForPattern(pattern).forEach((clip) => expect(files, `${voice}/${clip}`).toContain(clip));
    });
  });

  it.each(BREATH_VOICES.map((v) => v.id))('fits breathing clips inside their phase as written (%s)', (voice) => {
    // Breathing techniques must keep their written rhythm at the normal pace.
    const files = new Set(filesFor(voice));
    BREATH_PATTERNS.forEach((pattern) => {
      pattern.phases.forEach((phase, i) => {
        if (!phase.clip || !files.has(phase.clip)) return;
        const seconds = durationOf(voice, phase.clip);
        expect(seconds, `${voice}/${phase.clip} in ${pattern.id}`).toBeLessThanOrEqual(
          clipWindowSeconds(pattern.phases, i) - PHASE_GAP_SECONDS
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
    // The player gives the outro 5 s before the session ends.
    ALL_PATTERNS.forEach((pattern) => {
      const outro = outroOf(pattern);
      if (files.has(outro)) expect(durationOf(voice, outro), `${voice}/${outro}`).toBeLessThan(4.8);
    });
  });

  it.each(BREATH_VOICES.map((v) => v.id))('never lets one clip run into the next, at every pace (%s)', (voice) => {
    const files = new Set(filesFor(voice));
    const overlaps = new Set<string>();
    ALL_PATTERNS.forEach((pattern) => {
      BREATH_PACES.forEach(({ value }) => {
        const schedule = planSession(pattern, 1, value, (clip) => (files.has(clip) ? durationOf(voice, clip) : undefined));
        const voiced = schedule.events.filter((event) => event.clip && files.has(event.clip));
        voiced.slice(1).forEach((event, i) => {
          const prev = voiced[i];
          const gap = event.at - prev.at - durationOf(voice, prev.clip!);
          if (gap < MIN_CLIP_GAP_SECONDS) overlaps.add(`${pattern.id} @${value}: ${prev.clip} -> ${event.clip} (${gap.toFixed(2)} s)`);
        });
        // A step's clip may only spill a little into the next (opposite) motion.
        voiced.forEach((event) => {
          if (event.kind !== 'phase' || !event.phase) return;
          const spill = durationOf(voice, event.clip!) - event.phase.seconds;
          if (spill > CLIP_SPILL_SECONDS + 0.01) overlaps.add(`${pattern.id} @${value}: ${event.clip} spills ${spill.toFixed(2)} s`);
        });
      });
    });
    expect([...overlaps]).toEqual([]);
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
