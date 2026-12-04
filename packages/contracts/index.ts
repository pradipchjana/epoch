import {
	Type as T,
	type Static,
	type TProperties,
	type TSchema,
} from "@sinclair/typebox";
import { Ajv } from "ajv";
import { createRequire } from "node:module";

const obj = <P extends TProperties>(p: P) =>
	T.Object(p, { additionalProperties: false });
const doc = <P extends TProperties>(p: P) =>
	obj({ schemaVersion: T.Literal(1), ...p });
const str = T.String({ minLength: 1, maxLength: 8192, pattern: "\\S" });
export const idSchema = T.String({ pattern: "^[a-z][a-z0-9-]{0,63}$" });
const ids = T.Array(idSchema, { uniqueItems: true, maxItems: 150 });
const list = <I extends TSchema>(item: I) =>
	T.Array(item, { minItems: 1, maxItems: 200 });
const sha = T.String({ pattern: "^[a-f0-9]{64}$" });
const date = T.String({ format: "date" });
const nonnegative = T.Integer({ minimum: 0 });
const enumOf = <A extends readonly string[]>(...values: A) =>
	T.Unsafe<A[number]>({ type: "string", enum: values });
export const style = doc({
	id: idSchema,
	version: T.String({ pattern: "^[0-9]+\\.[0-9]+\\.[0-9]+$" }),
	renderer: T.Literal("three"),
	palette: list(T.String({ pattern: "^#[0-9a-fA-F]{6}$" })),
	background: T.String({ pattern: "^#[0-9a-fA-F]{6}$" }),
	characters: str,
	materials: str,
	lighting: str,
	camera: str,
	motion: str,
	story: str,
	narrator: str,
	captions: str,
	music: str,
	effects: str,
	assets: T.Array(str),
	quality: list(str),
});
export const project = doc({
	id: T.String({ format: "uuid" }),
	topic: str,
	audience: str,
	language: T.Literal("en"),
	targetDurationSec: T.Integer({ minimum: 30, maximum: 60 }),
	format: T.Literal("short"),
	width: T.Literal(1080),
	height: T.Literal(1920),
	fps: T.Literal(30),
	style: obj({ id: idSchema, version: str, digest: sha }),
	workflowVersion: T.Literal(1),
	providers: obj({
		tts: obj({ id: idSchema, profile: idSchema, revision: T.Optional(str) }),
	}),
});
const source = obj({
	id: idSchema,
	url: T.String({ format: "uri", pattern: "^https?://" }),
	title: str,
	publisher: str,
	accessedAt: date,
	publishedAt: T.Optional(date),
	locator: str,
	evidence: str,
});
const claim = obj({
	id: idSchema,
	text: str,
	sourceIds: list(idSchema),
	confidence: enumOf("high", "medium", "low"),
	status: enumOf("verified", "disputed"),
	uncertainty: str,
});
export const research = doc({ sources: list(source), claims: list(claim) });
export const script = doc({
	segments: list(
		obj({
			id: idSchema,
			spokenText: str,
			claimIds: ids,
			direction: str,
			pronunciation: T.Array(obj({ word: str, spokenAs: str })),
		}),
	),
});
export const storyboard = doc({
	shots: list(
		obj({
			id: idSchema,
			segmentIds: list(idSchema),
			visualIntent: str,
			cameraIntent: str,
			estimatedSeconds: T.Number({ exclusiveMinimum: 0, maximum: 60 }),
			assetRequirements: T.Array(str),
			kind: enumOf("declarative", "custom"),
		}),
	),
});
export const approval = doc({
	gate: idSchema,
	inputDigest: sha,
	reviewer: str,
	decision: enumOf("approved", "rejected"),
	timestamp: T.String({ format: "date-time" }),
	notes: str,
});
export const metadata = doc({
	title: str,
	description: str,
	tags: list(str),
	disclosureReview: str,
});
const asset = obj({
	id: idSchema,
	path: T.String({
		pattern: "^[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*\\.[a-zA-Z0-9]+$",
	}),
	sha256: sha,
	origin: str,
	licence: str,
	attribution: str,
	permittedUse: str,
	approved: T.Boolean(),
});
export const assets = doc({ assets: T.Array(asset, { maxItems: 100 }) });
const ref = obj({ path: str, sha256: sha });
export const record = obj({
	status: enumOf(
		"pending",
		"running",
		"completed",
		"stale",
		"interrupted",
		"failed",
		"rejected",
	),
	attempt: nonnegative,
	digest: T.Optional(sha),
	outputs: T.Array(ref),
	error: T.Optional(str),
	startedAt: T.Optional(str),
	finishedAt: T.Optional(str),
});
export const state = doc({
	projectId: T.String({ format: "uuid" }),
	revision: nonnegative,
	stages: T.Record(idSchema, record, { additionalProperties: false }),
});
export const schemas = {
	project,
	research,
	script,
	storyboard,
	approval,
	style,
	state,
	metadata,
	assets,
};
export type Contract = keyof typeof schemas;
export type Project = Static<typeof project>;
export type State = Static<typeof state>;
export type StageRecord = Static<typeof record>;
export type Research = Static<typeof research>;
export type Script = Static<typeof script>;
export type Storyboard = Static<typeof storyboard>;
export type AssetManifest = Static<typeof assets>;
export type Style = Static<typeof style>;
const ajv = new Ajv({ allErrors: true, strict: true, ownProperties: true });
createRequire(import.meta.url)("ajv-formats")(ajv);
const compiled = Object.fromEntries(
	Object.entries(schemas).map(([key, schema]) => [key, ajv.compile(schema)]),
);
export function parse<K extends Contract>(
	key: K,
	value: unknown,
): Static<(typeof schemas)[K]> {
	const check = compiled[key];
	if (!check(value))
		throw new ContractError(
			`${key}.v1: ${ajv.errorsText(check.errors, { separator: ", " })}`,
		);
	return value as Static<(typeof schemas)[K]>;
}
export class ContractError extends Error {}
