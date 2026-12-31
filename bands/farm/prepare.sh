#!/bin/bash
# Builds the player at a fixed commit and fetches the three weights, checked by their SHA-256 (bands/files.tsv).
set -euo pipefail
mkdir -p farm/models farm/bin; root=$PWD
git clone -q https://github.com/ServeurpersoCom/acestep.cpp.git player; cd player
git checkout -q dea01b490beb0a58dfd6d4b8d37bfb8392236176; git submodule update -q --init --depth 1
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DGGML_NATIVE=OFF -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON -DGGML_BMI2=ON -DBUILD_SHARED_LIBS=OFF > /dev/null
cmake --build build --target ace-synth -j "$(nproc)" | tail -2
cp "$(find build -name ace-synth -type f | head -1)" "$root/farm/bin/"; cd "$root"; ldd farm/bin/ace-synth
while IFS=$'\t' read -r name size sum; do
  [ -n "$name" ] || continue
  curl -fsSL --retry 4 -o "farm/models/$name" "https://huggingface.co/Serveurperso/ACE-Step-1.5-GGUF/resolve/main/$name"
  echo "$sum  farm/models/$name" | sha256sum -c -
done < bands/files.tsv
