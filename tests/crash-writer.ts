// Test-only process. The operating system releases the inherited project lock on SIGKILL.
import { Store, readJson } from "../packages/store/index.ts";
import { Workflow, repository } from "../packages/workflow/index.ts";
import type { State } from "../packages/contracts/index.ts";
import { join } from "node:path";
const [root, point] = process.argv.slice(2);
class InterruptedStore extends Store {
	override save(state: State) {
		if (point === "before") process.kill(process.pid, "SIGKILL");
		super.save(state);
		if (point === "after") process.kill(process.pid, "SIGKILL");
	}
}
const f = new Workflow(new InterruptedStore(root)),
	task = f.next().task;
if (!task) throw Error("Expected research task");
f.submit(
	task.token,
	readJson(join(repository, "examples/moon-workshop/research.json")),
);
