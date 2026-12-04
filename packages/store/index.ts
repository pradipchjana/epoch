import {
	constants,
	closeSync,
	existsSync,
	fsyncSync,
	lstatSync,
	mkdirSync,
	openSync,
	readFileSync,
	renameSync,
	writeFileSync,
	statSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join, resolve, sep } from "node:path";
import { EpochError, requireThat, sha256 } from "@epoch/core";
import { parse, type State } from "@epoch/contracts";

export function within(root: string, relative: string) {
	const parts = relative.split("/");
	requireThat(
		parts.every(
			(part) => /^[a-zA-Z0-9_.-]+$/.test(part) && part !== "." && part !== "..",
		),
		"INVALID_PATH",
		relative,
	);
	let path = resolve(root);
	for (const part of parts) {
		path = join(path, part);
		const stat = lstatSync(path, { throwIfNoEntry: false });
		requireThat(
			!stat?.isSymbolicLink(),
			"UNSAFE_PATH",
			`Symlink in ${relative}`,
		);
	}
	return path;
}
export function atomic(path: string, data: Buffer | string) {
	mkdirSync(dirname(path), { recursive: true });
	const tmp = join(dirname(path), `.tmp-${randomUUID()}`);
	const fd = openSync(tmp, "wx", 0o600);
	try {
		writeFileSync(fd, data);
		fsyncSync(fd);
	} finally {
		closeSync(fd);
	}
	renameSync(tmp, path);
	const dir = openSync(dirname(path), "r");
	try {
		fsyncSync(dir);
	} finally {
		closeSync(dir);
	}
}
export function readJson(path: string): unknown {
	requireThat(
		statSync(path).size <= 4 * 1024 * 1024,
		"JSON_BUDGET",
		`JSON exceeds 4 MiB: ${path}`,
	);
	try {
		return JSON.parse(readFileSync(path, "utf8"));
	} catch (e) {
		throw new EpochError("INVALID_JSON", `${path}: ${e}`);
	}
}
export class Store {
	readonly root: string;
	constructor(root: string) {
		this.root = root;
	}
	path(rel: string) {
		return within(this.root, rel);
	}
	object(hash: string) {
		requireThat(/^[a-f0-9]{64}$/.test(hash), "INVALID_HASH", hash);
		return this.path(`.epoch/objects/${hash}`);
	}
	put(bytes: Buffer | string) {
		const hash = sha256(bytes);
		const dest = this.object(hash);
		if (!existsSync(dest) || sha256(readFileSync(dest)) !== hash)
			atomic(dest, bytes);
		return hash;
	}
	verified(hash: string) {
		const path = this.object(hash);
		return existsSync(path) && sha256(readFileSync(path)) === hash;
	}
	materialise(ref: { path: string; sha256: string }) {
		const dest = this.path(ref.path);
		requireThat(
			!ref.path.startsWith(".") &&
				!["project.json", "state.json"].includes(ref.path),
			"RESERVED_PATH",
			ref.path,
		);
		if (!existsSync(dest) || sha256(readFileSync(dest)) !== ref.sha256)
			atomic(dest, readFileSync(this.object(ref.sha256)));
	}
	bundle(refs: { path: string; sha256: string }[]) {
		const prefix = refs[0]?.path.split("/").slice(0, 2).join("/");
		requireThat(
			prefix &&
				/^output\/[a-f0-9]{64}$/.test(prefix) &&
				refs.every((r) => r.path.startsWith(`${prefix}/`)),
			"BUNDLE_PATH",
			"Invalid export paths",
		);
		const dest = this.path(prefix);
		if (existsSync(dest)) {
			for (const ref of refs) this.materialise(ref);
			return;
		}
		const staging = this.path(`output/.bundle-${randomUUID()}`);
		mkdirSync(staging, { recursive: true });
		for (const ref of refs)
			atomic(
				within(staging, ref.path.slice(prefix.length + 1)),
				readFileSync(this.object(ref.sha256)),
			);
		renameSync(staging, dest);
	}

	state() {
		return parse("state", readJson(this.path("state.json")));
	}
	save(state: State) {
		parse("state", state);
		atomic(this.path("state.json"), `${JSON.stringify(state, null, 2)}\n`);
	}
	log(event: Record<string, unknown>) {
		const fd = openSync(
			this.path(".epoch/events.jsonl"),
			constants.O_WRONLY |
				constants.O_APPEND |
				constants.O_CREAT |
				constants.O_NOFOLLOW,
			0o600,
		);
		try {
			writeFileSync(
				fd,
				`${JSON.stringify({
					schemaVersion: 1,
					at: new Date().toISOString(),
					...event,
				})}\n`,
			);
		} finally {
			closeSync(fd);
		}
	}
}
export function projectDirectory(base: string, id: string) {
	requireThat(
		/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id),
		"INVALID_PROJECT_ID",
		"Supply the UUID returned by init",
	);
	const path = within(base, id);
	requireThat(
		path.startsWith(resolve(base) + sep) && existsSync(path),
		"UNKNOWN_PROJECT",
		id,
		3,
	);
	return path;
}
