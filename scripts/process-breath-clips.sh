#!/usr/bin/env bash
# Prepare raw ElevenLabs clips for the app: trim leading/trailing silence,
# match loudness (-18 LUFS), mono 44.1 kHz 96 kbps.
#   scripts/process-breath-clips.sh <raw-dir> [out-dir]
# <raw-dir> holds female/ and male/ with <clip>.mp3 files named as in
# BREATH_CLIP_TEXT (src/utils/breathPatterns.ts).
set -euo pipefail
RAW="${1:?raw dir}"
OUT="${2:-src/assets/breath}"
# Separate passes: some ffmpeg builds hang when silenceremove feeds loudnorm directly.
# The 15 ms fades remove the clicks some takes start or end with,
# which would otherwise stop the trim.
TRIM="afade=t=in:d=0.015,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,afade=t=in:d=0.015,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.15,areverse"
# Two-pass linear loudnorm: single-pass loudnorm is unreliable on clips of a second or two.
LOUD="I=-18:TP=-2:LRA=11"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
for voice in female male; do
  [ -d "$RAW/$voice" ] || continue
  mkdir -p "$OUT/$voice"
  for f in "$RAW/$voice"/*.mp3; do
    name="$(basename "$f")"
    ffmpeg -nostdin -loglevel error -y -i "$f" -af "$TRIM" -ac 1 "$TMP/clip.wav"
    measure() { ffmpeg -nostdin -hide_banner -i "$1" -af "loudnorm=$LOUD:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p'; }
    get() { printf '%s' "$m" | sed -n "s/.*\"$1\" : \"\([^\"]*\)\".*/\1/p"; }
    m="$(measure "$TMP/clip.wav")"
    # A peaky take (a hard consonant) can't reach the target without clipping:
    # raise it by the missing headroom into a limiter first.
    lift="$(awk -v i="$(get input_i)" -v tp="$(get input_tp)" 'BEGIN { d = (-18 - i) - (-2 - tp); print (d > 0.5 ? d : 0) }')"
    if [ "$lift" != "0" ]; then
      ffmpeg -nostdin -loglevel error -y -i "$TMP/clip.wav" -af "volume=${lift}dB,alimiter=limit=0.7:attack=1:release=40:level=false" "$TMP/lifted.wav"
      mv "$TMP/lifted.wav" "$TMP/clip.wav"
      m="$(measure "$TMP/clip.wav")"
    fi
    NORM="loudnorm=$LOUD:measured_I=$(get input_i):measured_TP=$(get input_tp):measured_LRA=$(get input_lra):measured_thresh=$(get input_thresh):offset=$(get target_offset):linear=true,aresample=44100"
    ffmpeg -nostdin -loglevel error -y -i "$TMP/clip.wav" -af "$NORM" -ac 1 -b:a 96k "$OUT/$voice/$name"
    printf '%s/%s %ss\n' "$voice" "$name" "$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/$voice/$name")"
  done
done
