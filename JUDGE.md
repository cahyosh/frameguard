# Live judge runbook (v0.2)

1. Install Node 22.18+, FFmpeg, ffprobe; in repo run `npm ci --omit=dev --ignore-scripts`.
2. Choose a truly new local project or synthetic fixture:
   `npm run judge -- prepare ./judge-combined combined` (refuses existing path).
3. Set the brief authorization booleans yourself. To prove zero “magic answers,” choose an unseen video and SRT + brief, including a different audio level and caption timing.
4. `npm run judge -- crash ./judge-combined verify`. This is real SIGKILL in the child after repair is checkpointed. `npm run judge -- inspect ./judge-combined` shows trace counts and candidate SHA, NO VERIFIED QC yet.
5. `npm run judge -- resume ./judge-combined`, then inspect again. All completed stages have start/end counts 1/1; verify 2/1. Candidate bytes and mtime unchanged; originals unchanged. `QC.json` is technical only; verify audio LUFS/peak + encoded video / decoded frames / video timing digests.
6. Try a second task with missing consent or pipeline mismatch: `npm run judge -- prepare ./judge-blocked blocked` and `npm run judge -- run ./judge-blocked`. It should report BLOCKED, not make a partial candidate.
7. For interactive menu: `npm run judge -- menu ./judge-combined`. Use `prepare`, `run`, `crash verify`, `resume`, `inspect`, `quit`. Use a fresh directory for each independent run.

To use Qwen truly through Omega, follow README's optional verified model setup. Run the server locally, client in same machine/network namespace; env variables identify actual model/base URL. The report distinguishes real model invocation vs deterministic fallback.

No publishing, no remote services, no paid credits. Not an automatic creative, lip-sync, copyright or renderer-authentication judge. See evidence for actual results.
