#!/usr/bin/env bash
# Cuts the host+player recordings from scripts/record-demo.ts into a GIF. Usage: DEMO_OUT=<dir> scripts/make-gif.sh
set -euo pipefail
cd "${DEMO_OUT:?Set DEMO_OUT to the record-demo output dir}"
H=$(ls host/*.webm); P=$(ls player/*.webm)
segs=(3.4:7.4 7.8:12.3 20.6:24.1 45.8:50.3 59.2:62.7 125.7:129.2) # start:end seconds, chosen by hand
fc=""; cat=""; i=0
for s in "${segs[@]}"; do a=${s%:*}; b=${s#*:}
fc+="[0:v]trim=$a:$b,setpts=PTS-STARTPTS,scale=-2:720[h$i];[1:v]trim=$a:$b,setpts=PTS-STARTPTS,scale=-2:720[p$i];[h$i][p$i]hstack=inputs=2[s$i];"; cat+="[s$i]"; i=$((i+1)); done
fc+="${cat}concat=n=$i:v=1,fps=12,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[pal];[b][pal]paletteuse=dither=bayer:bayer_scale=4"
ffmpeg -v error -y -i "$H" -i "$P" -filter_complex "$fc" out.gif
