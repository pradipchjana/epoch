import { statSync } from "node:fs";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	renameSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	parse,
	type Contract,
	type Project,
	type State,
	type StageRecord,
} from "@epoch/contracts";
import { canonical, EpochError, requireThat, sha256 } from "@epoch/core";
import { atomic, Store, readJson, within } from "@epoch/store";
import { stages, type Stage } from "./graph.ts";
import { relations } from "./validate.ts";

export const repository = fileURLToPath(new URL("../../", import.meta.url));
export function initialise(
	base: string,
	topic: string,
	opts: { audience: string; duration: number; style: string; language: string },
) {
	requireThat(
		/^[a-z][a-z0-9-]{0,63}$/.test(opts.style),
		"INVALID_STYLE",
		opts.style,
	);
	const manifest = within(repository, `styles/${opts.style}/manifest.json`);
	requireThat(existsSync(manifest), "UNKNOWN_STYLE", opts.style);
	const bytes = readFileSync(manifest);
	const style = parse("style", JSON.parse(bytes.toString()));
	requireThat(style.id === opts.style, "STYLE_ID_MISMATCH", manifest);
	const id = randomUUID();
	const project = parse("project", {
		schemaVersion: 1,
		id,
		topic,
		audience: opts.audience,
		language: opts.language,
		targetDurationSec: opts.duration,
		format: "short",
		width: 1080,
		height: 1920,
		fps: 30,
		style: { id: style.id, version: style.version, digest: sha256(bytes) },
		workflowVersion: 1,
		providers: { tts: { id: "qwen-mlx", profile: "unauditioned" } },
	});
	mkdirSync(base, { recursive: true });
	const dir = mkdtempSync(join(base, ".init-"));
	const store = new Store(dir);
	store.put(bytes);
	atomic(store.path("style.json"), bytes);
	atomic(store.path("project.json"), `${JSON.stringify(project, null, 2)}\n`);
	store.save({
		schemaVersion: 1,
		projectId: id,
		revision: 0,
		stages: Object.fromEntries(
			stages.map((s) => [s.id, { status: "pending", attempt: 0, outputs: [] }]),
		),
	});
	renameSync(dir, join(base, id));
	return project;
}

export type Outputs = { path: string; bytes: Buffer | string }[];
export type Executor = (flow: Workflow) => Outputs | Promise<Outputs>;
export class Workflow {
	readonly project: Project;
	readonly state: State;
	readonly store: Store;
	readonly executors: ReadonlyMap<string, Executor>;
	constructor(
		store: Store,
		executors: ReadonlyMap<string, Executor> = new Map(),
	) {
		this.store = store;
		this.executors = executors;
		this.project = parse("project", readJson(store.path("project.json")));
		this.state = store.state();
		requireThat(
			this.state.projectId === this.project.id &&
				stages.every((s) => Object.hasOwn(this.state.stages, s.id)),
			"INVALID_STATE",
			"Project and workflow must match state",
			3,
		);
		requireThat(
			store.verified(this.project.style.digest),
			"STYLE_MISSING",
			"Restore the pinned style object",
			3,
		);
		store.materialise({
			path: "style.json",
			sha256: this.project.style.digest,
		});
		this.refresh();
	}
	stage(id: string) {
		const s = stages.find((s) => s.id === id);
		requireThat(s, "UNKNOWN_STAGE", id);
		return s;
	}
	input(id: string) {
		const rec = this.state.stages[id];
		requireThat(
			rec?.status === "completed" && rec.outputs[0],
			"MISSING_INPUT",
			id,
			3,
		);
		return readJson(this.store.object(rec.outputs[0].sha256));
	}
	digest(s: Stage) {
		const p = this.project;
		const config: unknown[] = [p.id, p.workflowVersion];
		if (s.id === "research") config.push(p.topic, p.language, p.audience);
		if (s.id === "script") config.push(p.targetDurationSec, p.style);
		if (s.id === "narration") config.push(p.providers.tts);
		if (s.id === "alignment") config.push(p.providers.alignment);
		if (s.id === "technical-qa") config.push(p.providers.asr);
		if (s.id === "timeline") config.push(p.fps);
		if (s.id === "render") config.push(p.width, p.height);
		return sha256(
			canonical([
				s,
				config,
				s.deps.map((id) => {
					const r = this.state.stages[id];
					return [id, r.digest, r.outputs];
				}),
			]),
		);
	}
	ready(s: Stage) {
		return s.deps.every((id) => this.state.stages[id].status === "completed");
	}
	checkpoint() {
		this.state.revision++;
		this.store.save(this.state);
	}
	refresh() {
		let changed = false;
		for (const s of stages) {
			const r = this.state.stages[s.id];
			if (r.status === "running") {
				r.status = "interrupted";
				r.error = "Previous writer exited before commit";
				changed = true;
			}
			if (["completed", "rejected"].includes(r.status)) {
				if (
					!this.ready(s) ||
					this.digest(s) !== r.digest ||
					!r.outputs.length ||
					!r.outputs.every((ref) => this.store.verified(ref.sha256))
				) {
					r.status = "stale";
					changed = true;
				} else {
					if (s.id === "export") this.store.bundle(r.outputs);
					else for (const ref of r.outputs) this.store.materialise(ref);
				}
			}
		}
		if (changed) this.checkpoint();
	}
	token(s: Stage) {
		return sha256(canonical([s.id, this.digest(s), this.state.revision]));
	}
	task(s: Stage) {
		const deps = s.deps.flatMap((id) => this.state.stages[id].outputs);
		return {
			id: s.id,
			owner: s.owner,
			inputs: deps,
			inputDigest: this.digest(s),
			token: this.token(s),
			outputSchema: s.contract
				? `packages/contracts/schemas/${s.contract}.v1.json`
				: undefined,
			skill: s.skill ? `skills/${s.skill}/SKILL.md` : undefined,
		};
	}
	next(selected?: string) {
		if (selected) {
			const s = this.stage(selected);
			requireThat(
				this.ready(s) && this.state.stages[s.id].status !== "completed",
				"STAGE_UNAVAILABLE",
				selected,
				3,
			);
		}
		const s = (selected ? [this.stage(selected)] : stages).find(
			(s) => this.state.stages[s.id].status !== "completed" && this.ready(s),
		);
		if (!s) return { status: "completed", task: null };
		const r = this.state.stages[s.id];
		const blocked =
			r.status === "rejected" ||
			(s.owner === "deterministic" && !this.executors.has(s.id)) ||
			(s.owner === "agent" && !s.contract);
		const status = blocked
			? "blocked"
			: s.owner === "human"
				? "waiting_approval"
				: s.owner === "agent"
					? "waiting_agent"
					: "ready";
		return {
			status,
			task: this.task(s),
			reason: blocked
				? (r.error ??
					`No active implementation for ${s.id}. See docs/PROGRESS.md.`)
				: undefined,
		};
	}
	status() {
		return {
			project: this.project,
			revision: this.state.revision,
			next: this.next(),
			stages: stages.map((s) => ({
				...this.state.stages[s.id],
				id: s.id,
				owner: s.owner,
				deps: s.deps,
				ready: this.ready(s) && this.state.stages[s.id].status !== "completed",
				inputDigest: this.digest(s),
			})),
		};
	}
	finish(
		s: Stage,
		outputs: Outputs,
		status: StageRecord["status"] = "completed",
	) {
		requireThat(
			outputs.length > 0,
			"EMPTY_OUTPUT",
			"Stage produced no artefacts",
			4,
		);
		const refs = outputs.map((o) => ({
			path: o.path,
			sha256: this.store.put(o.bytes),
		}));
		const r = this.state.stages[s.id];
		Object.assign(r, {
			status,
			digest: this.digest(s),
			outputs: refs,
			finishedAt: new Date().toISOString(),
		});
		delete r.error;
		this.checkpoint();
		this.store.log({
			projectId: this.project.id,
			stage: s.id,
			attempt: r.attempt,
			status,
			revision: this.state.revision,
			outputs: refs,
		});
		this.refresh();
	}
	submit(token: string, value: unknown) {
		const s = stages.find(
			(s) =>
				this.token(s) === token &&
				this.ready(s) &&
				this.state.stages[s.id].status !== "completed",
		);
		requireThat(s, "STALE_TASK", "Run next to obtain a current task token", 3);
		requireThat(
			s.owner === "agent" && s.contract && s.path,
			"INVALID_OWNER",
			"Submission is for agent tasks only",
		);
		relations(s.contract, value, (id) => this.input(id));
		const outputs: Outputs = [{ path: s.path, bytes: `${canonical(value)}\n` }];
		if (s.contract === "assets" || s.contract === "thumbnail") {
			const ids = new Set<string>(),
				paths = new Set<string>();
			const assets =
				s.contract === "thumbnail"
					? [parse("thumbnail", value).asset]
					: parse("assets", value).assets;
			if (s.id === "soundtrack")
				requireThat(
					assets.filter((a) => a.role === "music").length === 1 &&
						assets.every((a) => a.role === "music" || a.role === "effect"),
					"SOUNDTRACK",
					"Supply one licensed music bed and timed effects",
				);
			for (const a of assets) {
				requireThat(
					!ids.has(a.id) && !paths.has(a.path),
					"DUPLICATE_ASSET",
					a.id,
				);
				ids.add(a.id);
				paths.add(a.path);
				requireThat(
					a.approved && a.path.startsWith("imports/"),
					"ASSET_RIGHTS",
					"Provide approved licensed files under imports/",
				);
				const path = this.store.path(a.path);
				requireThat(existsSync(path), "ASSET_MISSING", a.path, 3);
				requireThat(
					statSync(path).isFile() && statSync(path).size <= 64 * 1024 * 1024,
					"ASSET_BUDGET",
					"Expected a regular file under 64 MiB",
				);
				const bytes = readFileSync(path);
				if (s.id === "thumbnail")
					requireThat(
						bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
						"THUMBNAIL_FORMAT",
						"Provide a PNG thumbnail",
					);
				requireThat(sha256(bytes) === a.sha256, "ASSET_HASH", a.path, 3);
				outputs.push({ path: `media/${s.id}/${a.path.slice(8)}`, bytes });
			}
		}
		this.state.stages[s.id].attempt++;
		this.finish(s, outputs);
		return this.next();
	}
	configure(value: unknown) {
		const config = parse("providerProfile", value);
		if (config.assetPath) {
			requireThat(
				config.assetPath.startsWith("imports/"),
				"ASSET_PATH",
				"Import media under imports/",
			);
			const path = this.store.path(config.assetPath);
			requireThat(
				statSync(path).isFile() && statSync(path).size <= 64 * 1024 * 1024,
				"ASSET_BUDGET",
				path,
			);
			const bytes = readFileSync(path);
			requireThat(
				sha256(bytes) === config.revision,
				"ASSET_HASH",
				config.assetPath,
			);
			this.store.put(bytes);
		}
		const revision = this.store.put(canonical(config));
		if (config.kind === "tts")
			this.project.providers.tts = {
				id: config.id,
				profile: config.profile,
				revision,
			};
		else this.project.providers[config.kind] = { id: config.id, revision };
		atomic(
			this.store.path("project.json"),
			`${JSON.stringify(this.project, null, 2)}\n`,
		);
		this.checkpoint();
		this.refresh();
		return this.next();
	}

	approve(
		id: string,
		digest: string,
		reviewer: string,
		notes: string,
		reject: boolean,
	) {
		const s = this.stage(id);
		requireThat(
			s.owner === "human" &&
				s.path &&
				this.ready(s) &&
				!["completed", "rejected"].includes(this.state.stages[id].status),
			"GATE_UNAVAILABLE",
			id,
			3,
		);
		requireThat(
			this.digest(s) === digest,
			"STALE_DIGEST",
			"Read the current gate digest",
			3,
		);
		const approval = parse("approval", {
			schemaVersion: 1,
			gate: id,
			inputDigest: digest,
			reviewer,
			decision: reject ? "rejected" : "approved",
			timestamp: new Date().toISOString(),
			notes,
		});
		this.state.stages[id].attempt++;
		this.finish(
			s,
			[{ path: s.path, bytes: `${canonical(approval)}\n` }],
			reject ? "rejected" : "completed",
		);
		return this.next();
	}
	repair(id: string) {
		const s = this.stage(id),
			r = this.state.stages[s.id];
		requireThat(r.status !== "pending", "NOT_STARTED", id, 3);
		r.status = "stale";
		delete r.error;
		this.checkpoint();
		this.refresh();
		return this.next();
	}
	async execute(id: string) {
		const s = this.stage(id),
			r = this.state.stages[id];
		requireThat(
			s.owner === "deterministic" && this.ready(s),
			"MISSING_PREREQUISITE",
			id,
			3,
		);
		if (r.status === "completed") return;
		const run = this.executors.get(id);
		requireThat(
			run,
			"STAGE_UNAVAILABLE",
			`Configure the ${id} executor. See docs/PROGRESS.md`,
			3,
		);
		Object.assign(r, {
			status: "running",
			startedAt: new Date().toISOString(),
			digest: this.digest(s),
			attempt: r.attempt + 1,
		});
		this.checkpoint();
		let outputs: Outputs;
		try {
			outputs = await run(this);
			if (
				id === "technical-qa" &&
				JSON.parse(outputs[0].bytes.toString()).status === "blocked"
			) {
				this.finish(s, outputs, "failed");
				for (const ref of r.outputs) this.store.materialise(ref);
				throw new EpochError(
					"QA_BLOCKED",
					"Read qa/technical.json for evidence and repair the indicated stage",
					5,
				);
			}
		} catch (error) {
			r.status = "failed";
			r.error = error instanceof Error ? error.message : String(error);
			this.checkpoint();
			this.store.log({
				projectId: this.project.id,
				stage: id,
				status: r.status,
				attempt: r.attempt,
				error: r.error,
			});
			throw error instanceof EpochError
				? error
				: new EpochError("EXECUTION_FAILED", r.error, 4);
		}
		this.finish(s, outputs);
	}
	async resume() {
		for (const s of stages)
			if (
				s.owner === "deterministic" &&
				this.executors.has(s.id) &&
				this.ready(s) &&
				this.state.stages[s.id].status !== "completed"
			)
				await this.execute(s.id);
		return this.next();
	}
}
export function validate(contract: Contract, value: unknown) {
	parse(contract, value);
	return { status: "valid", contract };
}
