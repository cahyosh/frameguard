# FrameGuard v0.2 — resumable, proof-first video QC

A local agent for short-form creators who lose hours when production sessions crash, audio is painful or inaudible, captions overlap, the rendering pipeline is silently changed, or a system claims completion without evidence. Give it a local MP4, SRT and locked brief; it measures them, chooses only consented repairs, creates candidates separately and verifies against the intake record. No paid API, automatic upload, or creative approval.

**Future AGI Hacks:** Problem 06 (Open innovation), Track 01 (Best agent for a real job). Actual Future AGI Omega 1.16.0 workflow, persisted checkpoint and optional local Qwen `runAgent`; actual Agent Learning Kit local exact-match evaluations. The project was started during the December–January hackathon event (29 Dec 2026), entirely synthetic tests. v0.1.1 was previously submitted; v0.2 improves the same project. The competition status and judging results are separate from repository publication.

## Quickstart (the judge can bring an unseen task)

Requires Linux/macOS with Node 22.18+ (tested v24.24), FFmpeg/ffprobe on PATH, and write access to a project directory.

```sh
npm ci --omit=dev --ignore-scripts
# New synthetic project, refuses existing path:
npm run judge -- prepare ./judge-demo combined
# Deliberately kills child at the beginning of verify AFTER completed repair:
npm run judge -- crash ./judge-demo verify
npm run judge -- inspect ./judge-demo
npm run judge -- resume ./judge-demo
npm run judge -- inspect ./judge-demo
```

The checkpoint and trace show intake, measure, decision and repair completed exactly once, verify started twice and completed once; a resumed run keeps candidate SHA-256 and mtime unchanged. No operator needs to rerun a completed repair. The judge may kill the runner at any real step and resume on a new process. Fault injection points are test tooling, not hidden special answers. `npm run judge -- menu ./judge-demo` opens a local, interactive terminal console.

For an external unseen task, place your **own** MP4, SRT and brief (see [example](example-brief.json)) in a new directory and run:

```sh
npm run judge -- run ./new-project
npm run judge -- inspect ./new-project
# if interrupted:
npm run judge -- resume ./new-project
```

Brief fields: expected native width/height/fps/duration (up to 180 s), preview and final pipeline declaration, optional approved source SHA-256, booleans `allowCaptionTrim` and `allowAudioNormalize`. Default is **no consent**. The user chooses whether to authorize each repair, not the model. The program reads local project-relative paths only (<=250 MiB per artifact); it rejects escaping symlinks, traversal and mutated sources/brief. Use one process per project. v0.1 checkpoint formats cannot resume under v0.2; use a fresh project directory rather than relabeling a checkpoint.

## What it actually does

| Gate | Verified | Scope |
|---|---|---|
| Intake | original brief, MP4 and SRT SHA-256 | no overwrite |
| Measure | actual FFprobe resolution/fps/duration, FFmpeg EBU R128 loudness and true peak; caption bounds/overlaps/structure; intended vs delivered pipeline manifest | declarations do NOT prove renderer |
| Decide | Omega + optional local Qwen, bounded to evidence-derived allowlist | unknown choice or local model failure blocks |
| Caption candidate | trims only previous cue end at next cue start; minimum 300ms; text and starts preserved | only with explicit caption consent |
| Audio candidate | FFmpeg **two-pass loudnorm** target -15 LUFS/-2 dBTP; copy H.264 video, encode AAC audio; continuous sample timeline and exact nominal source sample count; duration/format/stream checks | only with explicit audio consent; no claim to restore clipping |
| Verify | remeasure original/candidate, decode, candidate hash, compare original and candidate encoded video SHA-256, decoded video SHA-256 and video packet timestamp/size/flags hash + packet count | full video identity, not subjective acting |
| Report | `TECH_PASS_NEEDS_HUMAN_REVIEW` or `BLOCKED`; sources, actual outcomes, candidate hashes, trace | NOT approval; no publish |

Two repairs can co-occur but require both consents; a hard failure or missing consent blocks the entire package rather than silently delivering a partial repair. Candidate repairs never go into originals. Audio automatic scope intentionally restricted to H.264+AAC MP4 with a single video and a single mono/stereo audio track, standard 44.1/48kHz, both start at zero, continuous AAC decoded frame timestamps. Any other stream layout or non-contiguous timing is blocked; near-zero signal or possible clipping is not automatically amplified. The verifier checks nominal sample count and independent pulse onset fixture; it does not certify speech lip-sync.

Outputs under `.frameguard/`: `inspection.json`, `decision.json`, `repair.json`, `QC.json`, `STATE.md`, `checkpoint.json`, `trace.jsonl`, `run.json`, if authorized `captions.fixed.srt` and/or `audio.normalized.mp4`. If verification fails, QC is blocked or no valid report is produced: never publish a candidate from a failed/incomplete run. Protect the directory and do not run untrusted inputs in a sensitive system.

## Real local model route

Optional verified download of ~500 MB Qwen2.5-0.5B-Instruct Q4_K_M and pinned llama.cpp b13793:

```sh
bash scripts/setup-local-model.sh
# In a second terminal, same local machine/network namespace:
bash scripts/serve-local-model.sh
export FRAMEGUARD_LOCAL_MODEL_URL=http://127.0.0.1:18791/v1
export FRAMEGUARD_LOCAL_MODEL=qwen-local
npm run judge -- prepare ./judge-model combined
npm run judge -- crash ./judge-model verify
npm run judge -- resume ./judge-model
npm run judge -- inspect ./judge-model
```

The agent uses Omega's `chatCompletionsModel` + `runAgent` to select an exact action ID. No internet requests for inference, no model ability to access arbitrary files or run unrestricted commands, no action outside consent. Default deterministic mode **does not invoke a model**. Start model and client in the same host/network namespace; a connection failure is recorded and blocks, not fabricated. Model server binds loopback only; do not expose remotely or to untrusted browsers. Source/model binaries verified via pinned hashes, no paid service. Synthetic signal is a generated standalone test tone, not a soundtrack or protected musical recording.

## Actual test and evaluation

```sh
npm ci --ignore-scripts
npm test
npm run eval
node src/report.mjs
```

See raw test logs and [QC.md](QC.md). ALK local equals verifies expected output categories from actual observed cases; it is not hidden-test results or an LLM judge. The fresh v0.2 dependency audit found zero production vulnerabilities but 11 moderate transitive OpenTelemetry dev findings without an automatic fix. ALK testing stays local and isolated; review dependencies again before production deployment.

## Official docs and additional tools

- [Future AGI Omega resume after crash](https://docs.futureagi.com/docs/omega/how-to/workflows/resume-after-a-crash/)
- [Omega local models](https://docs.futureagi.com/docs/omega/how-to/models/use-a-local-model/)
- [Future AGI ALK](https://github.com/future-agi/agent-learning-kit)
- [FFmpeg loudnorm and two-pass filtering](https://ffmpeg.org/ffmpeg-filters.html#loudnorm)
- [Whisper.cpp](https://github.com/ggml-org/whisper.cpp): candidate future multilingual speech timestamp check; word timestamps are experimental.
- [Tesseract OCR](https://github.com/tesseract-ocr/tesseract): candidate future text detection; OCR is not visual/semantic review.

Whisper and Tesseract are **not installed or represented as implemented QC gates** in v0.2. We chose fewer tested components over claiming unsupported lip-sync, artistic judgment, OCR or face detection. No competition judging result yet.

## Demonstration and reproducible artifacts

- [49-second v0.2 demonstration](demo/FrameGuard-v02-demo.mp4): reconstructed from actual Qwen decision and crash/recovery evidence; not a live screen recording.
- [Synthetic before/after media, hashes and QC](demo/FrameGuard-v02-synthetic-candidates.zip).
- [Live judge guide](JUDGE.md) with new-task workflow and late interruption.
- [Historical v0.1.1 demonstration](demo/FrameGuard-demo.mp4).

Video SHA-256: 2fa477634847b3af569fc272b8668cdf08e2bb70850adb83826d09bc625f7bfa. Synthetic ZIP SHA-256: 665af9f38fcb2a040ff2cfc69fb4baa443fa38a476b103c2bfc4475dbbe15e4c.
