# FrameGuard v0.2 QC — actual, local, synthetic

**Passed 18/18 real tests**: 17 core tests in `evidence/tests-v02.log` plus 1 independent pulse-onset test in `evidence/test-audio-alignment.log`. The two suites were executed separately against the final repair implementation; `npm test` now invokes both. Local ALK equals passed 18/18 actual status comparisons (`evidence/alk-evaluation.json` and log); not a hidden judge result. Fresh npm production dependency audit on 29 Dec 2026: zero vulnerabilities found in `evidence/npm-prod-audit-v02.json`; not a production security certification. Prior dev-only ALK moderate transitive advisories remain acknowledged.

## Real Qwen + Omega late-interruption proof

A freshly verified llama.cpp b13793 release and pinned Qwen2.5-0.5B Instruct GGUF (SHA in setup script) ran locally. Omega `runAgent` returned exact action `REPAIR_CAPTIONS_AND_AUDIO` (not mocked). `npm run judge -- crash ... verify` killed the actual child after repair checkpoint; separate process resumed. Trace stage start/end counts: intake 1/1, measure 1/1, decision 1/1, repair 1/1, verify 2/1. Actual run QC passed technical gates. Model run proof under `evidence/model-v02-*` and `evidence/judge-live-*`.

| Metric | Source | Candidate |
|---|---:|---:|
| integrated loudness | -29.7 LUFS | -15.0 LUFS |
| true peak | -25.2 dBTP | -10.5 dBTP |
| video frames | 90 | 90 |
| nominal audio samples | 144000 | 144000 |
| encoded video hash | exact match | exact match |
| decoded video hash | exact match | exact match |
| video packet time/flags/size digest | exact match | exact match |
| SRT first end | 1.800 s | 1.200 s |
| source media + SRT bytes | unchanged | separate files |

Source MP4 SHA-256: 95595198327678f708643abd64bd776276b6c0778be9695620128a2da5284d5d. Candidate MP4 SHA-256: 5f5fcc56e52672cba5ff776481ebbdb626a848c67f3fc4fbc56461e78d3f6ee9. These are synthetic artifact hashes; not a private user's content. Core tests additionally confirmed candidate mtime/hash unchanged after late crash and refusal after candidate/source tamper. Independent pulse test used 240×400/25fps/4s instead of the original 180×320/30fps/3s; measured both onsets [500, 2000] ms, drift [0,0] ms at 5ms windows. No claim to word-level/speech sync, actual artistic quality, renderer proof or authorization to publish.

Initial normalization attempt was rejected by the duration gate: loudnorm produced ~100ms padded timeline. Implemented exact nominal sample trimming, contiguous AAC decoded timestamps verification, and sample-based PTS from zero; reproduced with independent pulse check and remeasurement. The first model server launched in a different tool network namespace was unreachable: genuine blocked run evidence retained in `evidence/judge-network-isolation-*`. Successful model run started server and client within the same namespace, not a fake fallback.

Historical v0.1.0 live evidence kept separately in `evidence/v01/`. All tests, demos, report and user-facing proof use only synthetic data; no published source changes, no paid inference, no competition outcomes.
