# Epoch implementation plan

Read the PRD and the technical design before changing a contract. Milestones advance on evidence. Engineering checks can run with small fixtures in a temporary project. Production gates require the actual media and reviewer.

| Task | Depends on | Work and independently observable exit criterion |
|---|---|---|
| F1 | — | Pin the TypeScript workspace and schema validator. A fresh checkout can run lint, type checks and tests. A standalone agent can read the versioned JSON schemas. |
| F2 | F1 | Initialise an explicit project and pin its workflow and style. Reject invalid settings and path escapes. |
| F3 | F2 | Commit immutable objects, then atomically replace the state registry. Interrupt on either side of the commit and open the project in another process. |
| F4 | F3 | Discover and submit research, script and storyboard tasks. Reject stale tokens, missing evidence, duplicate IDs and incomplete shot coverage. |
| F5 | F4 | Bind approval and repairs to input digests. Verify changed inputs invalidate only dependent work and a live writer excludes competitors. |
| F6 | F5 | Expose typed provider ports, diagnostics and resumable deterministic execution. Run the foundation suite without an agent or model. |
| R1 | F6 | Validate declarative graphs, camera, lighting and absolute keyframes. Compare sequential and shuffled frame evaluation. |
| R2 | R1 | Capture a short Three.js fixture with pinned Chromium, record the WebGL backend and encode/decode the frames. Measure disk and wall time. |
| R3 | R2 | Add reviewed custom scenes, asset allowlisting and per-scene cache keys. Reject uncontrolled imports and runtime network. Verify preview/final ordering. |
| A1 | F6 | Probe candidate MLX and Python versions. With download consent compare model revisions, quantisation, RTF, peak memory and blind voice ratings. Select a profile only after audition. |
| A2 | A1 | Generate coherent narration with pronunciation controls and rights/provenance. Verify WAV independently. Align actual speech to script and block unmatched words. |
| A3 | A2 | Build gap-free sample/frame timeline. Burn in measured word captions, check layout, export phrase SRT and sample timing by ear. |
| A4 | A2 | Mix licensed stems with ducking and two-pass normalisation. Measure decoded AAC and check for clipping. |
| S1 | F2,R1 | Register a self-contained Tall Tale pack and a second test pack by discovery. Pin identity, rules, voice direction and assets. |
| W1 | F4 | Document portable authoring, QA and repair skills and prove a fresh process can continue a project. |
| Q1 | R3,A3,A4 | Detect seeded media defects, report evidence and targeted repair paths. Require resolved review findings before export. |
| Q2 | Q1,W1 | Assemble and independently verify an atomic approved bundle with video, original thumbnail, metadata, captions, sources, licences and build manifest. |
| E1 | Q2,S1 | Generate the first original 30–60 s Short. Obtain script, audition, preview and final approval at the corresponding digests. |
| E2 | E1 | Execute the disk-only two-agent and disconnected production tests. Produce the two remaining release examples and collect PRD signoffs. |

Each task is done when its normal entry point works, negative cases are tested, checks have run, and evidence and open limitations are entered in PROGRESS.md. A successful subprocess alone does not satisfy a quality gate.

## Feasibility investigations

- Measure Chromium software/GPU capture, cold startup, non-sequential frames, frame storage and ffmpeg codec/filter availability before setting render budgets.
- Benchmark Qwen with the same prose and settings on this Mac. Obtain explicit approval for model downloads. Compare an alternative blind, confirm model/voice rights and record missing capabilities.
- Evaluate forced alignment with a script mismatch and a manually timed sample. Resolve ASR disagreements in review.
- Exercise lock release on process death, interrupted object commits, symlink handling, style pinning and selective invalidation.
- Test caption safe areas on actual target viewing conditions. Record human judgement separately from automated measurements.
