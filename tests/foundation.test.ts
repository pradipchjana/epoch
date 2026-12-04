import { afterEach, describe, expect, it } from "vitest";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Registry } from "../packages/core/index.ts";
import { Store, readJson } from "../packages/store/index.ts";
import {
	initialise,
	repository,
	Workflow,
} from "../packages/workflow/index.ts";
import { order, type Stage } from "../packages/workflow/graph.ts";
import { schemas } from "../packages/contracts/index.ts";

const dirs: string[] = [];
afterEach(() => {
	for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function setup() {
	const base = mkdtempSync(join(tmpdir(), "epoch-test-"));
	dirs.push(base);
	const p = initialise(base, "Lunar phases", {
		style: "tall-tale-3d",
		language: "en",
		duration: 45,
		audience: "general",
	});
	const store = new Store(join(base, p.id)),
		flow = new Workflow(store);
	const cli = (...args: string[]) =>
		spawnSync(
			process.execPath,
			[
				join(repository, "packages/cli/index.ts"),
				...args,
				"--project",
				p.id,
				"--json",
			],
			{ encoding: "utf8", env: { ...process.env, EPOCH_PROJECTS: base } },
		);
	return { flow, store, cli };
}
const fixture = (name: string) =>
	readJson(join(repository, "examples/moon-workshop", `${name}.json`));
function nextTask(flow: Workflow) {
	const task = flow.next().task;
	if (!task) throw new Error("Expected a pending task");
	return task;
}
function author(flow: Workflow) {
	for (const name of ["research", "script", "storyboard"])
		flow.submit(nextTask(flow).token, fixture(name));
}
describe("foundation", () => {
	it("exports exactly the compiled versioned schemas", () => {
		for (const [name, schema] of Object.entries(schemas)) {
			const file = readJson(
				join(repository, "packages/contracts/schemas", `${name}.v1.json`),
			);
			expect(file).toEqual(
				JSON.parse(
					JSON.stringify({
						$schema: "http://json-schema.org/draft-07/schema#",
						...schema,
					}),
				),
			);
		}
	});
	it("resumes in a new process, rejects a repeated token and preserves hashes", () => {
		const { cli } = setup();
		for (const name of ["research", "script", "storyboard"]) {
			const task = JSON.parse(cli("next").stdout).task;
			expect(task.id).toBe(name);
			const args = [
				"submit",
				"--task",
				task.token,
				"--file",
				join(repository, "examples/moon-workshop", `${name}.json`),
			];
			expect(cli(...args).status).toBe(0);
			expect(cli(...args).status).toBe(3);
		}
		const before = JSON.parse(cli("status").stdout);
		expect(JSON.parse(cli("resume").stdout).status).toBe("waiting_approval");
		expect(JSON.parse(cli("status").stdout)).toEqual(before);
		expect(cli("export").status).toBe(3);
	}, 15000);
	it("recovers either side of state commit and materialises a lost convenience copy", () => {
		const { flow, store } = setup();
		const oldState = readFileSync(store.path("state.json"));
		flow.submit(nextTask(flow).token, fixture("research"));
		const committed = readFileSync(store.path("state.json"));
		unlinkSync(store.path("research/evidence.json"));
		expect(new Workflow(store).next().task?.id).toBe("script");
		expect(existsSync(store.path("research/evidence.json"))).toBe(true);
		writeFileSync(store.path("state.json"), oldState);
		expect(new Workflow(store).next().task?.id).toBe("research");
		writeFileSync(store.path("state.json"), committed);
		const r = store.state();
		r.stages.script.status = "running";
		store.save(r);
		expect(new Workflow(store).state.stages.script.status).toBe("interrupted");
	});
	it("invalidates dependent approvals and retains independent evidence", () => {
		const { flow } = setup();
		author(flow);
		const gate = nextTask(flow);
		flow.approve(
			gate.id,
			gate.inputDigest,
			"test reviewer",
			"fixture approval",
			false,
		);
		const saved = flow.state.stages.research.outputs;
		flow.repair("script");
		const script = structuredClone(fixture("script")) as {
			segments: { spokenText: string }[];
		};
		script.segments[0].spokenText = "Look up at the Moon.";
		flow.submit(nextTask(flow).token, script);
		flow.submit(nextTask(flow).token, fixture("storyboard"));
		expect(() =>
			flow.approve(gate.id, gate.inputDigest, "test", "fixture", false),
		).toThrow();
		expect(flow.state.stages.research.outputs).toEqual(saved);
	});
	it("reports missing evidence, schema violations, invalid shot coverage and corrupt objects", () => {
		const { flow, store } = setup();
		const token = nextTask(flow).token;
		const research = fixture("research") as {
			claims: { sourceIds: string[] }[];
		};
		research.claims[0].sourceIds = ["absent"];
		expect(() => flow.submit(token, research)).toThrow("absent");
		expect(() => flow.submit(token, { extra: 1 })).toThrow("research.v1");
		flow.submit(token, fixture("research"));
		flow.submit(nextTask(flow).token, fixture("script"));
		const storyboard = fixture("storyboard") as { shots: unknown[] };
		storyboard.shots.pop();
		expect(() => flow.submit(nextTask(flow).token, storyboard)).toThrow(
			"Cover each",
		);
		writeFileSync(
			store.object(flow.state.stages.script.outputs[0].sha256),
			"corrupt",
		);
		expect(new Workflow(store).next().task?.id).toBe("script");
	});
	it("recovers a terminated writer, rejects a competing command, traversal and symlinks", () => {
		const { cli, store } = setup();
		const program =
			"import fcntl,os,subprocess,sys; f=open(sys.argv[1],'w'); fcntl.flock(f,fcntl.LOCK_EX); r=subprocess.run(sys.argv[2:]); os._exit(r.returncode)";
		const r = spawnSync(
			"python3",
			[
				"-c",
				program,
				store.path(".epoch/lock"),
				process.execPath,
				join(repository, "packages/cli/index.ts"),
				"next",
				"--project",
				store.state().projectId,
			],
			{
				encoding: "utf8",
				env: { ...process.env, EPOCH_PROJECTS: join(store.root, "..") },
			},
		);
		expect(r.status).toBe(6);
		expect(cli("next").status).toBe(0);
		expect(() => store.path("../outside")).toThrow();
		symlinkSync(tmpdir(), store.path("escape"));
		expect(() => store.path("escape/file")).toThrow();
	});
	it("reopens after actual writer death on either side of registry replacement", () => {
		for (const point of ["before", "after"]) {
			const { store, cli } = setup();
			const killed = spawnSync("python3", [
				join(repository, "packages/store/locked.py"),
				store.path(".epoch/lock"),
				process.execPath,
				join(repository, "tests/crash-writer.ts"),
				store.root,
				point,
			]);
			expect(killed.signal).toBe("SIGKILL");
			const next = cli("next");
			expect(next.status).toBe(0);
			expect(JSON.parse(next.stdout).task.id).toBe(
				point === "before" ? "research" : "script",
			);
		}
	});
	it("rejects DAG cycles, missing dependencies and unsupported provider controls", () => {
		const s: Stage = { id: "s", owner: "agent", version: 1, deps: ["s"] };
		expect(() => order([s])).toThrow("Cycle");
		expect(() => order([{ ...s, deps: ["other"] }])).toThrow("unknown");
		const registry = new Registry();
		registry.register({ id: "fixture", capabilities: ["english"] });
		expect(registry.resolve("fixture", ["english"]).id).toBe("fixture");
		expect(() => registry.resolve("fixture", ["voice-cloning"])).toThrow();
		expect(() => registry.resolve("absent")).toThrow();
	});
	it("executes prepared deterministic work without an agent and reuses committed output", async () => {
		const { flow, store } = setup();
		author(flow);
		const gate = nextTask(flow);
		flow.approve(gate.id, gate.inputDigest, "test", "fixture", false);
		let calls = 0;
		const runner = new Map([
			[
				"narration",
				() => {
					calls++;
					return [{ path: "test-provider.txt", bytes: "contract fixture" }];
				},
			],
		]);
		await new Workflow(store, runner).resume();
		await new Workflow(store, runner).resume();
		expect(calls).toBe(1);
	});
});
