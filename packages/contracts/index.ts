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
const hexColor = T.String({ pattern: "^#[0-9a-fA-F]{6}$" });
export const style = doc({
	captionColors: T.Optional(
		obj({ text: hexColor, active: hexColor, outline: hexColor }),
	),
	roughness: T.Optional(T.Number({ minimum: 0, maximum: 1 })),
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
		alignment: T.Optional(obj({ id: idSchema, revision: sha })),
		asr: T.Optional(obj({ id: idSchema, revision: sha })),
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
	role: T.Optional(enumOf("music", "effect", "texture", "module", "thumbnail")),
	startSample: T.Optional(nonnegative),
	gainDb: T.Optional(T.Number({ minimum: -60, maximum: 0 })),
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
const scalar = T.Number({ minimum: -10000, maximum: 10000 });
const vec = T.Tuple([scalar, scalar, scalar]);
const color = T.String({ pattern: "^#[a-fA-F0-9]{6}$" });
const unit = T.Number({ minimum: 0, maximum: 1 });
const prop = enumOf(
	"position.x",
	"position.y",
	"position.z",
	"rotation.x",
	"rotation.y",
	"rotation.z",
	"scale.x",
	"scale.y",
	"scale.z",
);
const track = obj({
	target: idSchema,
	property: prop,
	keys: list(obj({ at: unit, value: scalar })),
	ease: enumOf("linear", "smooth"),
});
export const scene = doc({
	id: idSchema,
	shotId: idSchema,
	seed: nonnegative,
	background: color,
	camera: obj({
		position: vec,
		lookAt: vec,
		fov: T.Number({ minimum: 10, maximum: 110 }),
	}),
	light: obj({
		position: vec,
		color,
		intensity: T.Number({ minimum: 0, maximum: 12 }),
		ambient: unit,
	}),
	objects: list(
		obj({
			id: idSchema,
			primitive: enumOf("box", "sphere", "cylinder", "torus", "cone"),
			color,
			position: vec,
			rotation: vec,
			scale: vec,
			textureAsset: T.Optional(idSchema),
		}),
	),
	tracks: T.Array(track, { maxItems: 256 }),
	custom: T.Optional(
		obj({
			assetId: idSchema,
			reviewer: str,
			sha256: sha,
			bindings: list(obj({ target: idSchema, property: prop })),
		}),
	),
});
export const scenes = doc({ scenes: list(scene) });
const word = obj({
	segmentId: idSchema,
	index: nonnegative,
	text: str,
	startSample: nonnegative,
	endSample: nonnegative,
	confidence: T.Optional(unit),
});
export const alignment = doc({
	sampleRate: T.Literal(48000),
	samples: nonnegative,
	words: list(word),
	provider: str,
});
export const timeline = doc({
	sampleRate: T.Literal(48000),
	fps: T.Literal(30),
	samples: nonnegative,
	totalFrames: nonnegative,
	scenes: list(
		obj({ id: idSchema, startFrame: nonnegative, endFrame: nonnegative }),
	),
});
export const captions = doc({
	phrases: list(
		obj({
			startSample: nonnegative,
			endSample: nonnegative,
			words: list(word),
		}),
	),
});
export const narration = doc({
	samples: nonnegative,
	sampleRate: T.Literal(48000),
	modelRevision: str,
	provider: str,
	profile: str,
	settings: T.Record(T.String(), T.Union([T.String(), T.Number()])),
});
export const thumbnail = doc({ asset: asset });
const reviewItem = obj({
	check: enumOf(
		"factual",
		"script",
		"visual",
		"motion",
		"clipping",
		"voice",
		"speech-completeness",
		"music-balance",
		"word-timing",
		"rights",
		"disclosure",
	),
	decision: enumOf("pass", "fail"),
	evidence: str,
	repair: str,
});
export const review = doc({
	reviewer: str,
	checks: list(reviewItem),
	resolutions: T.Array(obj({ findingId: str, evidence: str })),
	timingSamples: list(
		obj({ wordIndex: nonnegative, observedSample: nonnegative }),
	),
});
export type Scene = Static<typeof scene>;
export type Alignment = Static<typeof alignment>;
export type Timeline = Static<typeof timeline>;
export type Captions = Static<typeof captions>;

export const providerProfile = doc({
	kind: enumOf("tts", "alignment", "asr"),
	id: idSchema,
	profile: idSchema,
	revision: sha,
	origin: str,
	licence: str,
	permittedUse: str,
	speaker: T.Optional(T.String({ pattern: "^[A-Za-z_]{1,30}$" })),
	assetPath: T.Optional(str),
	scriptDigest: T.Optional(sha),
	audioDigest: T.Optional(sha),
	instructions: T.Optional(str),
});
export type ProviderProfile = Static<typeof providerProfile>;
export const schemas = {
	providerProfile,
	scene,
	scenes,
	alignment,
	timeline,
	captions,
	narration,
	thumbnail,
	review,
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
