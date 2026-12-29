# FrameGuard — resumable, proof-first video QC

A small, real local software agent for short-form creators who lose time to interrupted sessions, incorrect captions, renderer downgrades, or claims of completion without evidence. It inspects a local MP4 and SRT against a locked brief, chooses a bounded corrective action, protects the original files, and produces a checksum-bound technical report. No external paid API is required.

**Future AGI Hacks proposal:** Problem 06 (Open innovation), Track 01 (Best agent for a real job). The required integration is the actual Omega SDK workflow and local model `runAgent`; deterministic local ALK evaluation is a second integration. Built during the event, 29 Dec 2026. The solo team registration was confirmed on 29 Dec 2026. Project submission and any judging result are separate and are not claimed here.

## Why an agent?

A creator supplies a new manifest and video; the agent evaluates the evidence and chooses among safe actions. Local model suggestions are input to a strict policy, never a replacement for measured evidence or human approval. It can fix a permitted overlapping caption boundary, preserve immutable source artifacts, report a genuine blocker, and restart from a disk checkpoint in another process. This is deliberately not a model that claims perfect animation from pixel count. For future work, add scene-level visual inspection with a verified visual model and an explicit user review gate.

## Run

Requirements: Node 22.18+ (tested 24.24), npm, FFmpeg/ffprobe on PATH, Linux/macOS for CLI and tests. Test fixture uses FFmpeg `testsrc2` and a synthetic pure test tone (not a production music asset).

```sh
npm ci --omit=dev --ignore-scripts
npm run demo   # deterministic, explicitly no LLM; actual media tools and Omega checkpoint
```

To enable genuine local AI inference on CPU Linux x64, optional ~500 MB download and verified SHA-256:

```sh
./scripts/setup-local-model.sh
./scripts/serve-local-model.sh   # terminal A; binds loopback only
# terminal B
FRAMEGUARD_LOCAL_MODEL_URL=http://127.0.0.1:18791/v1 FRAMEGUARD_LOCAL_MODEL=qwen-local npm run demo
```

The pinned model is Qwen2.5-0.5B-Instruct Q4_K_M (Apache-2.0), served by pinned llama.cpp b13793 (MIT). No hosted inference or credentials. Small model may return invalid choices; the guard blocks ambiguous output rather than hallucinating. Model binaries/weights are not redistributed in this source ZIP. For other platforms, use your own compatible loopback model server and state the model identity. The engine refuses non-loopback inference endpoints in free mode.

To inspect your own project, create a project directory containing `brief.json`, `clip.mp4`, and `captions.srt`; see `example-brief.json`. The expected resolution/fps/duration must be set by the creator, not inferred from what the worker delivered. The optional approved SHA is the exact expected hash of this candidate, not the hash of an unrelated shorter preview. Pipeline profiles describe the intended and delivered engine/rig/material/lighting versions; this only compares manifest declarations, it cannot prove rendering provenance.

```sh
node src/cli.mjs run /path/to/project
node src/cli.mjs resume /path/to/project
```

Outputs in `.frameguard/`: `inspection.json`, `decision.json`, `repair.json`, `QC.json`, `STATE.md`, `checkpoint.json`, `trace.jsonl`, `run.json`. A candidate SRT is written separately, never replaces the original. Pre-authorize only the caption-boundary repair through `allowCaptionTrim: true`; absent consent, report BLOCKED. The final verifier remeasures the source and checks candidate text/start preservation, hashes and full media decode. Technical pass **still needs human creative, actual spoken-dialogue/visual and lip-sync review.** No upload, posting, model purchase, or automatic publication exists.

## Regression evidence

```sh
npm ci --ignore-scripts
npm test
npm run eval
```

Version 0.1.1 passed 9/9 local regression tests and 9/9 ALK local exact-match checks. Tests cover caption overlap/permission, renderer mismatch, checksum mismatch, technical vs artistic status, actual SIGKILL/resume, path escape rejection, a new independent 320×576 / 24fps / 7s fixture with two overlaps, and changed source rejection on resume. The final verifier also checks the original intake brief and source hashes. The genuine Qwen inference evidence is retained from 0.1.0; deterministic tests do not claim model inference. The crash test kills after the intake checkpoint, resumes on disk in a separate process, and asserts intake ran exactly once; the interrupted read-only measurement restarts safely. All writes are local, bounded, atomic sidecar files; no external side effects. The run has **no durable tool journal enabled** because its steps are idempotent local operations; do not extend this to external mutations without a durable journal plus idempotency keys. No concurrent execution of the same project in this MVP.

The ALK evaluator is a dev-only local exact-match metric on the real observed outcomes against declared expected outcomes, not an NLI or visual evaluator. In the first live attempt the SDK rejected a zero maxToolCalls value; `evidence/before-policy-fix.json` retains that actual failure. The repaired configuration uses a positive limit and no tools, and the live run chose a permitted caption trim; `evidence/live-model-decision.json` and `live-model-QC.json` retain the measured result. The final recheck guards altered candidate captions. `npm audit` on Omega-only dependencies had 0 findings; the optional ALK evaluation dependency tree has 11 moderate transitive OpenTelemetry advisories without an automated fix at the check date. Run ALK only in a local isolated dev/test environment, do not expose a telemetry collector or load untrusted remote input. Do not claim production-grade security; review/update dependencies before public release.

## Limitations / next work

- Technical measurements do not authenticate renderer, assess acting, detect anatomical problems, or establish word-level synchronization. Unknowns stay `NOT REVIEWED`.
- CPU local model constrained to bounded action choice; no remote calls, no general-purpose shell tool. No attempt to manufacture visual proofs.
- Script does not build animations; it performs a real, narrow QC and repair job on any supported media manifest. Malformed inputs fail closed; inspect the blocked run record.
- No claimed contest win. Only synthetic fixtures and project source are included.
- More robustness before submission: test additional independently provided non-sensitive projects and improve the evidence UI. See [live judge runbook](JUDGE.md); demo and judging receipt are separate.

## Official sources

- Organizer: https://spaces.geekroom.co.in/hackathons/future-agi-hacks
- Omega resumable workflow: https://docs.futureagi.com/docs/omega/how-to/workflows/resume-after-a-crash/
- Local model route: https://docs.futureagi.com/docs/omega/how-to/models/use-a-local-model/
- ALK: https://github.com/future-agi/agent-learning-kit
- llama.cpp: https://github.com/ggml-org/llama.cpp/releases/tag/b13793
- Model: https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/tree/9217f5db79a29953eb74d5343926648285ec7e67

## Demonstration

[42-second evidence demo (MP4)](demo/FrameGuard-demo.mp4) · [Raw demo run and QC](demo/README.md) · [Live judge quickstart](JUDGE.md). The demo reconstructs a genuine local SIGKILL/resume with measured evidence; it is not a screen recording.
