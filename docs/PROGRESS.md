# Epoch handover

Current milestone is the M2 narrated vertical slice. The foundation is committed at e97529d. Both source documents were read completely. The supplied technical design is named Technical Design.md. The checkout began on an unborn main branch with only an untracked ignore file and ignored design documents.

Environment inspected on 2026-12-04: Darwin arm64, macOS 27.2.1, Node 24.13.1, npm 11.8.0, Corepack, Python 3.9.6 and Homebrew Python 3.14. Chrome and a Playwright browser cache are present. ffmpeg and ffprobe were absent from PATH. The creator reports an Apple M5 with 48 GB of unified memory. No model/quality benchmark or second-agent test has run.

The foundation and fixture evidence below cover automated execution. The first production project is waiting for script/storyboard approval. The voice benchmark needs separate consent for weights and inference. Release criteria are in IMPLEMENTATION_PLAN.md and architecture decisions are in DECISIONS.md.

## M1 evidence

Implemented the typed workspace, strict contracts and schema export, explicit project CLI, versioned stage DAG, evidence references, immutable objects, POSIX locking, stale tokens, digest approvals, repair, recovery, provider ports and portable skills. Completed initial type check and eight Vitest cases, including fresh-process continuation through storyboard, restored state snapshots on either side of commit, kernel lock contention, corrupt objects, approval invalidation and a test-only executor. A real two-client handover and live process termination during a media write remain pending. Initial lint reported informational style suggestions only.

The original Moon workshop pilot has ID 0ae73ac3-a14b-44c8-b53f-a6e1bf5ad541. Research, script and storyboard were submitted through the CLI. Source inputs are also tracked in examples/moon-workshop/. Creator `creator` explicitly approved script and storyboard digest 898d8615668d6961ae90e89e6d32dd65c1cef26d500cd36b887e1121faaac088. The approval is recorded in `reviews/script.json`; the current next stage is `narration`. Start with `node packages/cli/index.ts next --project 0ae73ac3-a14b-44c8-b53f-a6e1bf5ad541`. Generated projects are local. On a fresh clone initialise a new UUID and resubmit the three tracked inputs.

Next is R1/R2 and A1 feasibility. Qwen downloads require consent. The claude executable exists; invoking a paid/authenticated external model requires authorisation. Documentation of a test procedure does not constitute a passed handover.

## Renderer feasibility

R1/R2 fixture generated in .local/render-spikes/run-xqRLSb/fixture.mp4. Three 0.180.0 and Chromium 149.0.7827.55 used ANGLE SwiftShader. Twelve 360×640 H.264 frames decoded at 30 fps. Frames 0, 6 and 11 matched on a second capture in shuffled order. Combined two launches, capture, encode and probe took 1.20 s, MP4 size 10,275 bytes. The initial page screenshot method returned white frames; canvas readback fixed that failure. Selected frames were inspected. This fixture contains no speech and does not satisfy the narrated vertical slice. FFmpeg 4.4 and ffprobe n4.4.1 were installed under .local for this spike.

## Media and QA integration checkpoint

The working tree now includes rendering, timeline/caption, mixing, MLX subprocess adapters, review and export paths. An engineering integration test completed through all workflow stages using synthetic narration, prepared footage, a test ASR response and fixture-only approvals. It verified 11 exported files by SHA-256, independently decoded 900 frames, blocked export before approval, blocked QA without a recogniser, and retained render/narration after soundtrack repair. Command: node tests/e2e/media.integration.ts with EPOCH_FFMPEG and EPOCH_FFPROBE pointing at the installed local binaries. This is fixture evidence. The Moon pilot still awaits actual approval and has no production render.

The separate media spike detected seeded wrong format, duration, freeze and black intervals. Three seconds of mixed audio measured −13.95 LUFS and −11.37 dBTP after AAC decode. All 12 Vitest tests passed, including SIGKILL immediately before and after atomic state replacement. Typecheck and lint passed. All 12 portable skill headers passed the skill validator. A final browser run reproduced the same three sample frame hashes and 12 decoded frames in `.local/render-spikes/run-WvD6CM/fixture.mp4`. Repeated local render/media reruns used the pinned local FFmpeg tools and passed; the renderer produced 12 H.264 frames at 30 fps and the media spike retained its seeded defect findings. Media setup and benchmark commands are in README.md. Real MLX inference, manual quality gates and cross-agent completion remain pending.

The creator also approved downloading the two public Qwen candidate model sets for A1. The pinned runtime is `mlx-audio==0.6.9` in `.local/venv/mlx-audio` under Python 3.14.10, and Metal is available. Candidate downloads are the pending last setup step before the blind benchmark.

## Current decisions and next production steps

1. Obtain consent to download the two multi-GB Qwen candidates and install the local MLX runtime. Run the README benchmark on the creator-reported M5 with 48 GB and retain blind ratings before selecting a narrator. No model has been selected.
2. Obtain creator approval or edits for the Moon pilot script and storyboard at the digest above. The pilot can remain at this gate while benchmarking proceeds using the separate audition script.
3. After model and script decisions, configure the pinned voice, aligner and ASR, generate and audition the first narration, then submit licensed assets and original scenes. Capture previews for review. Confirm real speech timing and visual quality before final approval.
4. Run the disk-only handover and three-video release tests. Actual cross-agent execution, target-length production capture performance and creator signoffs are pending. The integration fixture uses a pre-encoded solid-colour clip for the full-length export; the separate Three.js check captures 12 animation frames.
