#!/usr/bin/env bash
# Generates the procedural, royalty-free ambient loops and the focus tick in
# public/sounds/ with ffmpeg. Deterministic (fixed seeds), fully offline.
#
# Loops: 183 s of stereo noise; the last 3 s are cross-faded (constant power)
# into the first 3 s and the result is cut to 180 s, so the end flows into
# the start without a seam. 128 kb/s stereo MP3 (~2.9 MB each).
set -euo pipefail
cd "$(dirname "$0")/../public/sounds"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

make_loop() {
  local out="$1" color="$2" amp="$3" shaping="$4"
  local raw="$TMP/raw.wav"
  # 1) Stereo noise (two decorrelated seeds), shaped.
  ffmpeg -hide_banner -loglevel error -y \
    -f lavfi -i "anoisesrc=color=${color}:amplitude=${amp}:seed=11:sample_rate=44100:duration=183" \
    -f lavfi -i "anoisesrc=color=${color}:amplitude=${amp}:seed=29:sample_rate=44100:duration=183" \
    -filter_complex "[0][1]amerge=inputs=2,${shaping}[out]" -map "[out]" "$raw"
  # 2) Seamless loop: cross-fade the tail into the head, cut to 180 s.
  ffmpeg -hide_banner -loglevel error -y -i "$raw" -i "$raw" -i "$raw" \
    -filter_complex "\
[0]atrim=0:3,asetpts=PTS-STARTPTS,afade=t=in:d=3:curve=qsin[head];\
[1]atrim=180:183,asetpts=PTS-STARTPTS,afade=t=out:d=3:curve=qsin[tail];\
[head][tail]amix=inputs=2:normalize=0[seam];\
[2]atrim=3:180,asetpts=PTS-STARTPTS[body];\
[seam][body]concat=n=2:v=0:a=1[out]" \
    -map "[out]" -c:a libmp3lame -b:a 128k "$out"
}

# Brown noise: deep, rumbling; gentle low-pass keeps it soft.
make_loop brown_noise.mp3 brown 0.5 "lowpass=f=900,volume=0.3"
# Pink noise: balanced "soft fan" hiss, top end rolled off.
make_loop pink_noise.mp3 pink 0.35 "lowpass=f=7000,highpass=f=40,volume=0.45"

# Soft tick: 60 ms damped wooden-ish click (two partials, fast decay).
ffmpeg -hide_banner -loglevel error -y \
  -f lavfi -i "aevalsrc=0.35*exp(-t*90)*(sin(2*PI*1400*t)+0.5*sin(2*PI*2900*t)):s=44100:d=0.06" \
  -af "afade=t=in:d=0.002" -ac 1 -c:a libmp3lame -b:a 64k tick.mp3
