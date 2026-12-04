# Epoch handover

Current milestone is M1 foundation. Both source documents were read completely. The supplied technical design is named Technical Design.md. The checkout began on an unborn main branch with only an untracked ignore file and ignored design documents.

Environment inspected on 2026-12-04: Darwin arm64, macOS 27.2.1, Node 24.13.1, npm 11.8.0, Corepack, Python 3.9.6 and Homebrew Python 3.14. Chrome and a Playwright browser cache are present. ffmpeg and ffprobe were absent from PATH. The sandbox denied the memory sysctl. No model/quality benchmark or second-agent test has run.

Completed planning and source review. In progress F1–F6. Next run the CLI foundation tests before implementing the renderer. Pending production work and exit criteria are in IMPLEMENTATION_PLAN.md. Architecture decisions are in DECISIONS.md. All acceptance checks initially pending.

## M1 evidence

Implemented the typed workspace, strict contracts and schema export, explicit project CLI, versioned stage DAG, evidence references, immutable objects, POSIX locking, stale tokens, digest approvals, repair, recovery, provider ports and portable skills. Completed initial type check and eight Vitest cases, including fresh-process continuation through storyboard, restored state snapshots on either side of commit, kernel lock contention, corrupt objects, approval invalidation and a test-only executor. A real two-client handover and live process termination during a media write remain pending. Initial lint reported informational style suggestions only.

The original Moon workshop pilot has ID 0ae73ac3-a14b-44c8-b53f-a6e1bf5ad541. Research, script and storyboard were submitted through the CLI. Source inputs are also tracked in examples/moon-workshop/. The pilot is waiting for creator review at digest 898d8615668d6961ae90e89e6d32dd65c1cef26d500cd36b887e1121faaac088. No approval has been recorded. Start with `node packages/cli/index.ts next --project 0ae73ac3-a14b-44c8-b53f-a6e1bf5ad541`. Generated projects are local. On a fresh clone initialise a new UUID and resubmit the three tracked inputs.

Next is R1/R2 and A1 feasibility. Qwen downloads require consent. The claude executable exists; invoking a paid/authenticated external model requires authorisation. Documentation of a test procedure does not constitute a passed handover.
