#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { accessSync, constants, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { EpochError, requireThat } from "@epoch/core";
import { ContractError, schemas, type Contract } from "@epoch/contracts";
import { projectDirectory, readJson, Store } from "@epoch/store";
import { initialise, repository, validate, Workflow } from "@epoch/workflow";

const names = [
	"project",
	"style",
	"duration",
	"audience",
	"language",
	"task",
	"file",
	"gate",
	"digest",
	"reviewer",
	"notes",
	"stage",
	"schema",
	"scene",
];
const commands = [
	"doctor",
	"init",
	"next",
	"status",
	"submit",
	"approve",
	"reject",
	"repair",
	"validate",
	"resume",
	"narration",
	"preview",
	"render",
	"qa",
	"export",
];
function result(data: object) {
	process.stdout.write(
		`${JSON.stringify({ protocolVersion: 1, issues: [], ...data })}\n`,
	);
}
async function main() {
	const args = parseArgs({
		allowPositionals: true,
		options: {
			...Object.fromEntries(names.map((n) => [n, { type: "string" as const }])),
			json: { type: "boolean" },
			all: { type: "boolean" },
			help: { type: "boolean" },
		},
	});
	const flags: Record<string, unknown> = args.values;
	const value = (name: string, fallback?: string) => {
		const value = flags[name] ?? fallback;
		requireThat(
			typeof value === "string" && value.trim().length,
			"MISSING_ARGUMENT",
			`Supply --${name}`,
		);
		return value;
	};
	const [command, ...rest] = args.positionals;
	if (args.values.help || !command)
		return {
			status: "ok",
			commands,
			usage:
				"epoch init TOPIC or epoch COMMAND --project UUID --json. See README.md",
		};
	requireThat(commands.includes(command), "UNKNOWN_COMMAND", command);
	const base = resolve(
		process.env.EPOCH_PROJECTS ?? join(repository, "projects"),
	);
	if (command === "doctor") {
		const binary = (name: string, flag: string) => {
			const r = spawnSync(name, [flag], { encoding: "utf8", timeout: 5000 });
			return {
				available: r.status === 0,
				detail: r.error?.message ?? (r.stdout || r.stderr).split("\n")[0],
			};
		};
		let writable = true;
		try {
			accessSync(existsSync(base) ? base : resolve(base, ".."), constants.W_OK);
		} catch {
			writable = false;
		}
		return {
			status: "ok",
			node: process.version,
			platform: process.platform,
			arch: process.arch,
			projects: base,
			writable,
			runtime: {
				python: binary("python3", "--version"),
				ffmpeg: binary("ffmpeg", "-version"),
				ffprobe: binary("ffprobe", "-version"),
			},
			narration: {
				available: false,
				detail:
					"No benchmarked voice profile configured. See docs/PROGRESS.md.",
			},
		};
	}
	if (command === "init") {
		requireThat(
			rest.length === 1,
			"INVALID_ARGUMENT",
			"Supply a single quoted topic",
		);
		return {
			status: "created",
			project: initialise(base, rest[0], {
				audience: value("audience", "general"),
				language: value("language", "en"),
				duration: Number(value("duration", "45")),
				style: value("style", "tall-tale-3d"),
			}),
		};
	}
	if (command === "validate" && flags.schema) {
		const key = value("schema");
		requireThat(Object.hasOwn(schemas, key), "UNKNOWN_SCHEMA", key);
		return validate(key as Contract, readJson(value("file")));
	}
	const project = value("project");
	const store = new Store(projectDirectory(base, project));
	if (
		process.argv[1] !== fileURLToPath(new URL("./worker.ts", import.meta.url))
	) {
		const r = spawnSync(
			"python3",
			[
				join(repository, "packages/store/locked.py"),
				store.path(".epoch/lock"),
				process.execPath,
				fileURLToPath(new URL("./worker.ts", import.meta.url)),
				...process.argv.slice(2),
			],
			{ stdio: "inherit" },
		);
		if (r.error || r.status === null)
			throw new EpochError(
				"LOCK_RUNTIME",
				r.error?.message ?? "Writer interrupted",
				4,
			);
		process.exitCode = r.status;
		return;
	}
	const flow = new Workflow(store);
	switch (command) {
		case "next":
			return flow.next();
		case "status":
			return { status: "ok", ...flow.status() };
		case "validate": {
			const invalid = Object.entries(flow.state.stages).filter(([, r]) =>
				["stale", "interrupted", "failed"].includes(r.status),
			);
			requireThat(
				!invalid.length,
				"INVALID_ARTEFACT",
				`Repair stages ${invalid.map(([id]) => id).join(", ")}`,
				3,
			);
			return { status: "valid", next: flow.next() };
		}
		case "submit":
			return flow.submit(value("task"), readJson(value("file")));
		case "approve":
		case "reject":
			return flow.approve(
				value("gate"),
				value("digest"),
				value("reviewer"),
				value(
					"notes",
					command === "approve"
						? "Reviewed current inputs"
						: "Revision requested",
				),
				command === "reject",
			);
		case "repair":
			return flow.repair(value("stage"));
		case "resume":
			return flow.resume();
		default: {
			const stage = {
				preview: "previews",
				qa: "technical-qa",
				narration: "narration",
				render: "render",
				export: "export",
			}[command];
			requireThat(stage, "UNKNOWN_COMMAND", command);
			if (command === "narration")
				requireThat(
					rest[0] === "generate",
					"INVALID_ARGUMENT",
					"Use narration generate",
				);
			await flow.execute(stage);
			return flow.next();
		}
	}
}
try {
	const data = await main();
	if (data) result(data);
} catch (error) {
	const err = error instanceof Error ? error : new Error(String(error));
	const argError =
		"code" in err && String(err.code).startsWith("ERR_PARSE_ARGS");
	const missing = "code" in err && err.code === "ENOENT";
	const issue =
		err instanceof EpochError
			? err
			: new EpochError(
					err instanceof ContractError
						? "INVALID_SCHEMA"
						: argError
							? "INVALID_ARGUMENT"
							: missing
								? "MISSING_FILE"
								: "IO_ERROR",
					err.message,
					err instanceof ContractError || argError ? 2 : missing ? 3 : 4,
				);
	result({
		status: "error",
		issues: [{ code: issue.code, message: issue.message }],
	});
	process.exitCode = issue.exit;
}
