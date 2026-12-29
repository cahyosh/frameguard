# Live judge runbook (2–3 minutes)

This workflow is a local, limited video production QC agent. It does not generate animation or assert creative quality.

## Reproducible interruption
Install Node 22.18+, FFmpeg and ffprobe. Then `npm ci --omit=dev --ignore-scripts`. In a new project directory, generate synthetic media:

```sh
node test/fixture.mjs judge-fixture
FRAMEGUARD_CRASH_AT=measure node src/cli.mjs run judge-fixture
# Exit by SIGKILL is deliberately expected; do not delete the checkpoint.
node src/cli.mjs resume judge-fixture
```

Inspect `judge-fixture/.frameguard/trace.jsonl`: intake started once; measurement started twice. `QC.json` is bound to original media and captions by SHA-256; the corrected caption candidate is separate. A technical pass still requires human review.

For a new challenge, a judge can supply their own local MP4, SRT and brief with the documented schema; the tool uses measured properties and not a table of expected fixture names. Set `allowCaptionTrim: true` only if the judge permits that exact edit. Try a different resolution or unexpected renderer profile, or edit the SRT while interrupted: the verifier blocks a changed source.

## Actual model route
`./scripts/setup-local-model.sh` (pinned, verified 500 MB download) then `./scripts/serve-local-model.sh` in another terminal; set:
```sh
export FRAMEGUARD_LOCAL_MODEL_URL=http://127.0.0.1:18791/v1
export FRAMEGUARD_LOCAL_MODEL=qwen-local
npm run demo
```

The original successful model response is saved in evidence. The default deterministic mode is explicitly not a model run. A model choice cannot override objective defects or creative approval.

## Evaluations
Run `npm ci --ignore-scripts`, `npm test`, `npm run eval`. The local ALK metric checks exact expected categories against actual outputs. It does not simulate hidden judge results. No remote paid inference or production publication occurs.
