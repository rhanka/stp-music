#!/bin/bash
# One request -> out/<name>.mp3. A request with "src" starts from one of our own renders in bands/farm/sources.
set -euo pipefail
n=$1; mkdir -p out; src=$(jq -r '.src // empty' "bands/farm/requests/$n.json"); jq 'del(.src)' "bands/farm/requests/$n.json" > "out/$n.json"
a=(); [ -z "$src" ] || a=(--src-audio "bands/farm/sources/$src")
farm/bin/ace-synth --models farm/models --request "out/$n.json" --vae-chunk 256 --vae-overlap 32 --no-batch-cfg "${a[@]}" > "out/$n.log" 2>&1 || { tail -30 "out/$n.log"; exit 1; }
ls -la out; ls out/*.mp3
