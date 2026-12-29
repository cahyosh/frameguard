#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"; exec "$root/.local-model/llama/llama-server" -m "$root/.local-model/model.gguf" --host 127.0.0.1 --port 18791 -c 2048 -t 2 -ngl 0 -n 32 --alias qwen-local
