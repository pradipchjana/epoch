import { readFileSync } from "node:fs";
import { requireThat } from "@epoch/core";
import { schemas, type Contract } from "@epoch/contracts";
export interface Stage {
	id: string;
	owner: "agent" | "deterministic" | "human";
	deps: string[];
	version: number;
	skill?: string;
	contract?: Contract;
	path?: string;
}
export function order(stages: Stage[]) {
	const map = new Map(stages.map((s) => [s.id, s]));
	requireThat(map.size === stages.length, "INVALID_DAG", "Duplicate stage IDs");
	const ordered: Stage[] = [];
	const seen = new Set<string>(),
		active = new Set<string>();
	function visit(s: Stage) {
		if (seen.has(s.id)) return;
		requireThat(!active.has(s.id), "INVALID_DAG", `Cycle at ${s.id}`);
		active.add(s.id);
		for (const id of s.deps) {
			const dep = map.get(id);
			requireThat(dep, "INVALID_DAG", `${s.id} references unknown ${id}`);
			visit(dep);
		}
		active.delete(s.id);
		seen.add(s.id);
		ordered.push(s);
	}
	stages.forEach(visit);
	return ordered;
}
const definition = JSON.parse(
	readFileSync(
		new URL("../../workflows/youtube-short.json", import.meta.url),
		"utf8",
	),
);
requireThat(
	definition.schemaVersion === 1,
	"WORKFLOW_VERSION",
	"Unsupported workflow version",
);
export const stages = order(definition.stages);
for (const stage of stages)
	requireThat(
		!stage.contract || Object.hasOwn(schemas, stage.contract),
		"INVALID_DAG",
		stage.id,
	);
