# Epoch — Product Requirements Document

**Version:** 0.1 | **Status:** Draft for approval | **Date:** 2 December 2026

## 1. Product vision

Epoch is a local-first, agent-agnostic video production harness that turns a topic into an original, publish-ready educational video. Codex, Claude Code or another capable agent supplies research, storytelling and creative direction; Epoch owns repeatable execution, persistent state, validation and delivery. Switching agents must not require rewriting the core or losing completed work.

## 2. Problem and users

AI-generated videos often have robotic narration, inconsistent visuals, inaccurate claims and fragile one-off rendering scripts. Agent sessions also lose context or exhaust usage limits. The primary user is a solo technical creator producing faceless YouTube explainers on an Apple Silicon Mac. Secondary users are developers adding style packs and production providers.

**User stories:** As a creator, I can request a video in natural language, approve its script and shot plan, audition narration, review previews and export a finished video. As an agent, I can discover the next task, submit validated artefacts, repair failures and resume another agent’s project. As a developer, I can replace a voice provider or add a style without changing the workflow core.

## 3. Scope and priorities

|Priority|Scope|
|---|---|
|P0 — MVP|English 30–60 second vertical educational Shorts; original Tall Tale 3D style; Three.js; local narration; captions; licensed music; previews; QA; manual publishing; agent handover.|
|P1 — Next|Additional styles, long-form and landscape formats, additional TTS providers, reusable asset catalogue, optional MCP adapter.|
|Out of scope|Automatic upload or scheduling, SaaS billing, cloud rendering, web UI, multi-user collaboration, guaranteed monetisation.|

## 4. User journey and workflow

1. Initialise a project with topic, style, audience, language, duration and format.
2. Research reliable sources; record claims and evidence, dates and uncertainty. Block unsupported material claims.
3. Write speech-friendly narration and a shot-by-shot storyboard with visual intent, camera movement and estimated timing.
4. Obtain explicit script/storyboard approval before expensive production. Changes to approved content invalidate approval.
5. Generate narration and audition it; align words and construct the actual timeline from speech durations.
6. Prepare licensed assets and generate scenes; render low-resolution previews and review composition and motion.
7. Generate captions, music and effects; mix audio and render the final video.
8. Run technical, factual, visual and audio QA; repair affected stages and rerun checks.
9. Obtain final human approval; export deliverables. Never publish automatically.

## 5. Functional requirements

|ID|Requirement and acceptance criterion|
|---|---|
|FR-01|Project setup: validate required inputs; assign a unique project ID; persist configuration and style version. Invalid inputs return actionable errors.|
|FR-02|Agent interface: shared AGENTS.md, discoverable skills and documented CLI with JSON output and meaningful exit codes. No mandatory agent SDK or API key.|
|FR-03|Workflow: persist stage status, dependencies, input/output hashes, logs and approvals. Interrupted stages resume safely; completed valid stages are reused.|
|FR-04|Research: maintain source URLs, access dates, claim-to-source mapping and uncertainty. Agent review must flag unsupported claims; human resolves disputed claims.|
|FR-05|Script and storyboard: each shot maps to narration and visual intent; approval is tied to artefact hashes.|
|FR-06|Style packs: versioned visual rules, camera, captions, voice profile, assets and examples. Invalid packs fail validation; adding a compatible pack needs no core changes.|
|FR-07|Narration: interchangeable provider interface, explicit capability reporting, WAV output and duration metadata. Qwen3-TTS via MLX is the preferred candidate, subject to testing; no silent fallback.|
|FR-08|Timeline: use measured speech timing; align captions and scene cues to a shared clock. Changes to narration invalidate dependent outputs.|
|FR-09|Visuals: reusable Three.js primitives plus isolated custom scene modules; deterministic frame-time input; preview and per-scene rendering.|
|FR-10|Audio: licensed music and effects, narration-first mix, ducking, loudness normalisation and clipping checks.|
|FR-11|Captions: word-level timing, readable styling and safe-area validation; export SRT plus burned-in captions.|
|FR-12|QA: structured findings with stage, severity, scene/time, evidence and suggested repair. Blocking failures prevent approved export.|
|FR-13|Delivery: MP4, thumbnail, captions, title/description suggestions, sources, asset licence manifest and QA report.|
|FR-14|Handover: a second agent discovers pending work from disk and finishes without the original chat history or changing the core.|

## 6. Quality and non-functional requirements

|Area|Proposed release target|
|---|---|
|Output|1080 × 1920, 30 fps, H.264 MP4 with AAC audio; duration 30–60 seconds.|
|Audio|Final mix approximately −14 LUFS (±1 LU), true peak ≤ −1 dBTP; no unintended clipping or missing speech.|
|Captions|At least 95% of sampled word boundaries within 150 ms of manually checked speech; no safe-area violations.|
|Visuals|No unintended black frames, missing assets or obvious clipping; human review of every scene for continuity and readability.|
|Reliability|Resume after interruption; repeated render with unchanged inputs preserves timeline and scene behaviour. Bit-identical encoding across hardware is not required.|
|Portability|Core runs without a specific LLM vendor; verify with Codex and Claude Code. Local runtime dependencies documented and pinned.|
|Security|Restrict custom scene execution, filesystem access and network permissions; keep secrets outside project artefacts. Do not execute untrusted asset code.|
|Performance|Record generation time, render time, peak memory and disk usage on the target Mac; set a release budget after benchmarking.|
|Rights|Track asset, model and voice licences; use authorised reference voices only. Flag synthetic-content disclosure needs for manual publishing review.|

## 7. Proposed technical direction

TypeScript/Node.js core, pnpm workspaces, JSON Schema/Ajv contracts, filesystem state, Three.js and Playwright frame capture, FFmpeg composition, Python/MLX narration adapters, Whisper or a compatible alignment provider, Vitest tests. CLI is the primary integration; MCP is optional. Agent instructions live in AGENTS.md with thin agent-specific adapters. These are design proposals, not mandatory product requirements where equivalent implementations satisfy the acceptance tests.

Suggested CLI: `epoch init`, `epoch next --json`, `epoch status`, `epoch validate`, `epoch narration generate`, `epoch preview`, `epoch render --scene`, `epoch qa --all`, `epoch resume`, `epoch export`. Commands operate on an explicit project or a documented current project context.

Project artefacts: project.json, state.json, research/sources.json, research/claims.json, script.json, storyboard.json, timeline.json, scenes/, assets/, audio/, captions/, previews/, qa/, output/. Version contracts and provider configurations; store provenance and hashes. Stage states include pending, running, blocked, failed, completed and approved. Write state atomically and prevent concurrent conflicting updates.

## 8. MVP acceptance and success measures

|Test|Pass condition|
|---|---|
|End-to-end|Produce three distinct 30–60 second Shorts (technology, history and science) with complete deliverables and human approval.|
|Agent handover|Start with Codex, interrupt after storyboard or scene generation, finish with Claude Code without chat history or core changes.|
|Offline production|Render from prepared local artefacts without an LLM connection; local assets and models already installed.|
|Provider swap|Replace TTS adapter through configuration; regenerate only affected stages; unsupported features are reported.|
|Failure recovery|Inject a missing asset, invalid scene and interrupted render; report actionable failures and recover without discarding unrelated valid work.|
|Voice quality|Blind audition of Qwen3-TTS and at least one alternative on the same script; creator rates clarity, naturalness and expression at least 4/5 for the selected voice.|
|QA gate|Seed known caption, audio and visual defects; technical checks catch supported defects and final approval remains blocked until resolved.|

Track time from topic to approved video, manual repair time, first-pass QA rate, render failures, cost per video and creator voice rating. Establish baselines with the first three videos; YouTube views and revenue are downstream outcomes, not MVP release guarantees.

## 9. Delivery milestones

|Milestone|Exit criterion|
|---|---|
|M1 — Foundation|CLI, contracts, state, approval and resume tests pass.|
|M2 — Vertical slice|One short scene renders with narration and captions; local TTS benchmark completed.|
|M3 — Style and workflow|Tall Tale pack and full research-to-preview workflow operational.|
|M4 — QA and export|Audio/visual checks, repair loop and delivery manifest operational.|
|M5 — Release candidate|Three videos and cross-agent handover acceptance tests pass.|

## 10. Risks, assumptions and open decisions

- Local Qwen3-TTS quality, memory and speed are unverified on the target Mac; benchmark before committing to a model size or quantisation. Keep a replaceable provider interface.
- Custom scene code can be unsafe or nondeterministic; restrict execution and test frame-time behaviour. Exact sandbox implementation belongs in technical design.
- Automated QA cannot prove factual accuracy or artistic quality; retain human approval and evidence review.
- Agent capabilities and instruction discovery differ; test adapters rather than assuming universal compatibility.
- Original style assets and music must be licensed; no copying another creator’s distinctive assets or unauthorised voices.
- Confirm target Mac memory, acceptable render time, narration language/accent, initial voice and asset budget. English, 30 fps and manual publishing are proposed MVP defaults.

**Approval requested:** confirm MVP scope and quality gates before technical design. No implementation, model benchmark or video generation has been completed by this PRD.