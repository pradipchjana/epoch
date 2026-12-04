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
