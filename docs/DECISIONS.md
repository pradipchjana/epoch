# Architecture decisions

- D01. Preserve the supplied technical design verbatim and expose its requested canonical filename. Track docs so a clean checkout includes both sources.
- D02. Deliver one pilot before the three-video release test. Script, voice, preview and final approvals require explicit consent for their displayed digest.
- D03. Separate soundtrack inputs from visual asset inputs in the workflow. A music-only edit must not invalidate scene production. Gate dependencies include the edited artefact as well as its ancestry.
- D04. Registry state is the commit point. Store immutable objects before replacing it. Treat named copies as rebuildable. Use a kernel-held advisory lock on local POSIX filesystems so competing recovery processes cannot unlink and reacquire a live writer’s lock. The target Mac ships Python with the stdlib fcntl interface. Retain holder metadata for diagnostics.
- D05. Use strict JSON Schema draft 7 and a typed schema builder to export machine-readable schemas and derive static types from one definition. Ajv validates JSON before use. [Ajv schema support](https://ajv.js.org/json-schema.html)
- D06. Version the renderer with its exact browser build. Probe the actual graphics backend. Use integer samples and frame indices rather than a browser animation clock. [Playwright browser requirements](https://playwright.dev/docs/browsers)
- D07. Qwen MLX is a candidate. CustomVoice, VoiceDesign and Base have different capabilities. Benchmark local pinned weights before choosing the narrator. Store generated audio and effective settings to permit offline reuse. [MLX Audio](https://github.com/Neywa-Labs/mlx-audio) · [Qwen model card](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice)
- D08. Keep technical validation, creative review and human approval distinct. Unavailable providers and unimplemented production stages must expose actionable blockers.
