# Breathing voice clips

`<voice>/<clip>.mp3`, where `<voice>` is `female` or `male` and `<clip>` is a
key of `BREATH_CLIP_TEXT` in `src/utils/breathPatterns.ts` (the text each clip
must say). Clips are generated once with ElevenLabs (Eleven v4) and bundled, so
the app never calls an API at runtime.

A technique uses the recorded voice only when all of its clips exist for that
voice (`clipsForPattern`). Until then it falls back to the system voice.
