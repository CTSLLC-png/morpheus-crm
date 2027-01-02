#!/usr/bin/env bash
# tools/image/setup.sh
# Gets the in-house image engine ready: builds stable-diffusion.cpp at a pinned
# commit and downloads FLUX.1-schnell (Apache 2.0) from pinned revisions, each
# file checked against a pinned SHA-256. Needs about 11 GB of disk. No account,
# key or paid service.
set -euo pipefail
cd "$(dirname "$0")"

SD_COMMIT=46b35a91792ea73ba31313020ab2fbc63a20a4f9
HF=https://huggingface.co
ENC=second-state/FLUX.1-schnell-GGUF/resolve/8c45a2ba25e2d02bd34230989fb54983f39e44ec
DIT=city96/FLUX.1-schnell-gguf/resolve/f495746ed9c5efcf4661f53ef05401dceadc17d2

if [ ! -x bin/sd-cli ]; then
  rm -rf .build && git init -q .build
  git -C .build remote add origin https://github.com/leejet/stable-diffusion.cpp
  git -C .build fetch -q --depth 1 origin "$SD_COMMIT"
  git -C .build checkout -q FETCH_HEAD
  git -C .build submodule update -q --init --recursive --depth 1
  # Not tuned to one machine: runners differ, and a cached binary must run on all.
  cmake -S .build -B .build/out -DCMAKE_BUILD_TYPE=Release -DGGML_NATIVE=OFF \
    -DGGML_AVX=ON -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON -DSD_BUILD_SHARED_LIBS=OFF > /dev/null
  cmake --build .build/out --config Release --target sd-cli -j "$(nproc)" > build.log 2>&1 || { tail -40 build.log; exit 1; }
  mkdir -p bin && cp .build/out/bin/sd-cli bin/sd-cli && rm -rf .build
fi

mkdir -p models
get() { # file, url, sha256
  if [ ! -f "models/$1" ]; then
    curl -fsSL --retry 4 --retry-all-errors -o "models/$1.part" "$HF/$2"
    echo "$3  models/$1.part" | sha256sum -c --quiet -
    mv "models/$1.part" "models/$1"
  fi
  echo "ready: $1"
}
get flux1-schnell-Q4_K_S.gguf "$DIT/flux1-schnell-Q4_K_S.gguf" 4fd16477b3a5296d0cf722c4b92a9fd7f30d09ac7495826e4465d8de9c9fd973
get t5xxl-Q4_K.gguf           "$ENC/t5xxl-Q4_K.gguf"           8b465525114b89011303969a035ef7e335821f13a32c4f31212912fb6511e128
get clip_l.safetensors        "$ENC/clip_l.safetensors"        660c6f5b1abae9dc498ac2d21e1347d2abdb0cf6c0c0c8576cd796491d9a6cdd
get ae.safetensors            "$ENC/ae.safetensors"            afc8e28272cd15db3919bacdb6918ce9c1ed22e96cb12c4d5ed0fba823529e38
