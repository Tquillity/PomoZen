#!/usr/bin/env bash
# Prepare raw ElevenLabs clips for the app: trim leading/trailing silence,
# match loudness (-18 LUFS), mono 44.1 kHz 96 kbps.
#   scripts/process-breath-clips.sh <raw-dir> [out-dir]
# <raw-dir> holds female/ and male/ with <clip>.mp3 files named as in
# BREATH_CLIP_TEXT (src/utils/breathPatterns.ts).
set -euo pipefail
RAW="${1:?raw dir}"
OUT="${2:-src/assets/breath}"
# Two passes: some ffmpeg builds hang when silenceremove feeds loudnorm directly.
TRIM="silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.15,areverse"
NORM="loudnorm=I=-18:TP=-2:LRA=11,aresample=44100"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
for voice in female male; do
  [ -d "$RAW/$voice" ] || continue
  mkdir -p "$OUT/$voice"
  for f in "$RAW/$voice"/*.mp3; do
    name="$(basename "$f")"
    ffmpeg -nostdin -loglevel error -y -i "$f" -af "$TRIM" -ac 1 "$TMP/clip.wav"
    ffmpeg -nostdin -loglevel error -y -i "$TMP/clip.wav" -af "$NORM" -ac 1 -b:a 96k "$OUT/$voice/$name"
    printf '%s/%s %ss\n' "$voice" "$name" "$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/$voice/$name")"
  done
done
