# Acceptance and evidence

PROGRESS.md records actual executions. Each row below describes a required test.

| ID | PRD | Procedure and pass condition |
|---|---|---|
| AT01 | FR01–02 | Initialise a short via CLI. Reopen by ID from a fresh process. Invalid duration, language, style and path return typed errors. Parse stdout as one JSON object. |
| AT02 | FR03 | Submit matching and stale tokens concurrently. Only a current writer commits. Interrupt before and after registry replacement. Current valid objects are recoverable, abandoned attempts cannot become completed. |
| AT03 | FR04–05 | Reject unknown sources, unsupported material claims and missing segment coverage. Change a script and ensure the old approval digest cannot approve new work. |
| AT04 | FR03, FR06–08 | Replace music only and retain visual/narration hashes. Change voice settings and preserve research. Change pack contents and require explicit migration. Register a fixture style/provider by configuration. |
| AT05 | FR07 | On target hardware record runtime, weights revision and precision, sample duration, peak memory and RTF. Blind audition Qwen and an alternative. Creator rates selected voice at least 4/5 for clarity, naturalness and expression. |
| AT06 | FR08–09 | Compare shuffled and sequential frames. Render preview and final from the same timeline offline. Inject missing textures, unsafe module, invalid target and interrupted frame capture. Verify scoped repair. |
| AT07 | FR10–11 | Seed clipping, music imbalance, missing words, shifted captions and overflow. Verify decoded mix −14 ±1 LUFS, true peak ≤−1 dBTP, and at least 95% of sampled word boundaries within 150 ms of manual measurements. |
| AT08 | FR12–13 | Inject black/frozen frames and wrong codec/fps. Inspect actionable findings. Block export until all required technical and creative reviews pass and the approved digest matches. Independently decode and hash-check exported files. |
| AT09 | FR14 | Perform the real handover below. |
| AT10 | FR01–14 | Produce original technology, history and science Shorts, each 1080×1920, 30 fps, 30–60 s, with narration, mixed audio, captions, thumbnail, metadata, licences, sources, QA and build manifest. Human signs each. |

## Disk-only handover

1. Agent A initialises a project, submits research, script and storyboard and records project ID in PROGRESS.md. Record committed object hashes from status. Exit Agent A.
2. Start a different agent client in a clean conversation. Supply only the checkout and project ID. It reads AGENTS.md, both designs and PROGRESS.md, then runs status and next.
3. Compare hashes and verify that the next action is approval for the exact storyboard. Only the creator authorises this gate. Agent B follows remaining tasks, exports and independently validates the bundle.
4. From prepared local assets and model cache, disconnect network/agent, invoke resume across ready deterministic work, and record what was reused, the commands, exit codes, versions, reviews and final hashes. No core edits between agents.
5. Record which clients actually participated. A CLI subprocess test covers persistence only. Mark the cross-agent test pending until both clients finish.
