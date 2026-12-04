# Epoch

Epoch is a local-first video production harness. An external agent supplies research and creative artefacts through versioned contracts. The CLI owns execution, persistence and approvals. The initial target is a 30–60 second vertical Tall Tale 3D educational Short.

Start with AGENTS.md and docs/PROGRESS.md for the current implementation and verification status. Requirements, development tasks and release tests are in docs/. Local generated projects belong in projects/. Publishing is manual.

The target platform is Apple Silicon macOS. The development workspace uses Node 24, pnpm via Corepack and Python 3 for POSIX project locking. Media runtimes and model weights are provisioned independently of the core.

## Setup and operation

From the checkout root, run the following with Node 24.13.1.

```sh
export COREPACK_HOME="$PWD/.local/corepack"
corepack pnpm install --frozen-lockfile --store-dir .local/pnpm-store
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm test
node packages/cli/index.ts doctor --json
node packages/cli/index.ts init "Who took a bite out of the Moon?" --duration 45 --style tall-tale-3d
```

Copy the returned UUID into PROJECT. Commands use projects/ by default. EPOCH_PROJECTS can point to a separate local directory.

```sh
node packages/cli/index.ts next --project "$PROJECT" --json
node packages/cli/index.ts submit --project "$PROJECT" --task "$TOKEN" --file examples/moon-workshop/research.json --json
node packages/cli/index.ts status --project "$PROJECT" --json
node packages/cli/index.ts resume --project "$PROJECT" --json
```

Each submission returns the next task. Submit script.json and storyboard.json from the same example with fresh tokens. Review the actual project files. With the creator’s explicit approval for the displayed digest, use `approve --project ID --gate script-approval --digest HASH --reviewer NAME`. Use `reject` with `--notes` to request revisions. `repair --project ID --stage script` invalidates dependent work. `validate --schema research --file PATH` checks a document in isolation. Submission also checks references against project inputs.

CLI output is a single JSON object. Exit codes are 0 for success or an explicitly reported wait, 2 for arguments/contracts, 3 for prerequisites or obsolete tokens, 4 for execution failure, 5 for blocking QA and 6 for a busy project. The lock covers the entire read/validate/write transaction. Immutable objects are authoritative, and status restores missing materialised copies. Use the CLI to revise a project.

## Extending the harness

The CLI composes the store, workflow and provider ports. Versioned task definitions live in workflows/youtube-short.json. Contracts in packages/contracts generate the JSON files under schemas/. Regenerate them with `corepack pnpm schemas` after a contract change. Stage implementation changes that affect output require a version bump and an invalidation test.

Add a style directory with a manifest matching style.v1. Initialise with its directory name to pin its bytes in the project. Read the portable skills returned by next. Production availability and open acceptance gates are recorded in docs/PROGRESS.md.

## Media setup and verification

The renderer uses Playwright Chromium revision 1228, Three.js 0.180.0 and the bundled Barlow font. With Chrome Headless Shell 1228 installed in the Playwright cache, rendering can run offline. To provision that browser explicitly, run `corepack pnpm --filter @epoch/renderer-threejs exec playwright-core install chromium --only-shell`. FFmpeg needs H.264, AAC, sidechaincompress, loudnorm, freezedetect and blackdetect. Set EPOCH_FFMPEG and EPOCH_FFPROBE to absolute executable paths if the binaries are outside PATH.

For the existing Apple Silicon checkout, these commands exercise the installed tools.

```sh
export EPOCH_FFMPEG="$PWD/.local/media-tools/node_modules/@ffmpeg-installer/darwin-arm64/ffmpeg"
export EPOCH_FFPROBE="$PWD/.local/media-tools/node_modules/@ffprobe-installer/darwin-arm64/ffprobe"
node scripts/render-spike.ts
node scripts/media-spike.ts
node tests/e2e/media.integration.ts
```

The first command renders a moving scene, repeats selected frames in shuffled order, then encodes and decodes a clip. The second measures mixed and compressed synthetic audio and injects video defects. The integration test uses a temporary project with synthetic media, a test recogniser and fixture-only reviewers. It exercises export gates and verifies the resulting file hashes and decoded frame count.

## Local narration benchmark

The benchmark target is an Apple M5 with 48 GB unified memory, reported by the creator. The 1.7B BF16 and 0.6B 8-bit CustomVoice models are candidates. Model selection requires local measurements and a blind audition. The worker checks local model contents by SHA-256 and runs with Hugging Face offline mode. Provider setup is separate from core installation.

After approval for the downloads, provision the two model directories and a Python 3.11+ virtual environment with providers/tts-qwen/requirements.txt. The installed runtime must support MLX on the host. Set EPOCH_MLX_PYTHON to the virtual environment’s Python. Supply an alternative voice reading the same fixtures/render/audition.txt passage. Run the following with the actual local paths.

```sh
"$EPOCH_MLX_PYTHON" scripts/benchmark-voice.py \
  --large "$LARGE_MODEL_DIR" --small "$SMALL_MODEL_DIR" \
  --alternative "$ALTERNATIVE_WAV" --script fixtures/render/audition.txt \
  --chip "Apple M5" --memory-gb 48 --output .local/auditions
```

Use the anonymised sample WAVs to rate clarity, naturalness and expression before opening reviewer-key.json. The benchmark report includes model digests, sample counts, real-time factor, peak process RSS and host details. Target-platform installation and inference remain pending.

For production, use `configure --project ID --file PROFILE.json` with packages/contracts/schemas/providerProfile.v1.json. The MLX adapters read EPOCH_TTS_MODEL, EPOCH_ALIGN_MODEL and EPOCH_ASR_MODEL. Each must resolve to the local weights matching its configured revision. An explicitly configured recording can use a licensed project-relative WAV under imports/ and the committed script digest. Measured alignment requires the normalised WAV digest. A missing recogniser blocks technical QA.

Use `next --project ID --stage STAGE` to discover independent ready work. Use `preview --project ID --scene SCENE` or `render --project ID --scene SCENE` for a specific ready scene. Use `resume --project ID` to commit ready deterministic stages. Output bundles live under output/ in the project and are keyed by the final approval.
