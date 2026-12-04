import { mkdirSync, writeFileSync } from "node:fs";
import { schemas } from "./index.ts";
const dir = new URL("./schemas/", import.meta.url);
mkdirSync(dir, { recursive: true });
for (const [key, schema] of Object.entries(schemas))
	writeFileSync(
		new URL(`${key}.v1.json`, dir),
		`${JSON.stringify(
			{ $schema: "http://json-schema.org/draft-07/schema#", ...schema },
			null,
			2,
		)}\n`,
	);
