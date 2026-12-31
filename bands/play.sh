#!/bin/bash
# bash play.sh <folder of acestep.cpp> <folder of models> <request.json> [source audio]
# Plays one request on the processor. Stops its own child when less than 12,000 MB of memory is available.
set -u
cli=$1/build/ace-synth; models=$2; request=$3; source=${4:-}
available() { awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo; }
[ "$(available)" -ge 14000 ] || { echo "not enough memory: $(available) MB"; exit 75; }
nice -n 10 "$cli" --models "$models" ${source:+--src-audio "$source"} --request "$request" --vae-chunk 256 --vae-overlap 32 --no-batch-cfg &
child=$!
while kill -0 $child 2>/dev/null; do
  [ "$(available)" -lt 12000 ] && { echo "stopped: memory"; kill $child; break; }
  sleep 2
done
wait $child
