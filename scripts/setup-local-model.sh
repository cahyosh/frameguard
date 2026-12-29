#!/usr/bin/env bash
set -euo pipefail
# Linux x64 CPU. Downloads official public release and a pinned Qwen GGUF, never bills an API.
root="$(cd "$(dirname "$0")/.." && pwd)"; dest="$root/.local-model"; mkdir -p "$dest"; cd "$dest"
curl -fL --retry 2 'https://github.com/ggml-org/llama.cpp/releases/download/b13793/llama-b13793-bin-ubuntu-x64.tar.gz' -o llama.tar.gz
printf '%s\n' 'da8a63ff2969aa01519ce9e8d4c33af58bc44f36edc59f46a1c306d715eb2879  llama.tar.gz' | sha256sum -c
mkdir -p llama; tar -xzf llama.tar.gz -C llama --strip-components=1
curl -fL --retry 2 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf' -o model.gguf
printf '%s\n' '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db  model.gguf' | sha256sum -c
printf '%s\n' 'Verified. Run ./scripts/serve-local-model.sh in another terminal.'
