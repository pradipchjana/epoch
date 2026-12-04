import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "../packages/contracts/index.ts";
import {
	buildCaptions,
	buildTimeline,
	checkAlignment,
	srt,
} from "../packages/media/timing.ts";
import {
	validateModule,
	validateScene,
} from "../packages/renderer-threejs/index.ts";

const board = parse("storyboard", {
	schemaVersion: 1,
	shots: ["one", "two"].map((id, i) => ({
		id,
		segmentIds: [id],
		visualIntent: "bead",
		cameraIntent: "look down",
		estimatedSeconds: i + 1,
		assetRequirements: [],
		kind: "declarative",
	})),
});
const script = parse("script", {
	schemaVersion: 1,
	segments: ["one", "two"].map((id) => ({
		id,
		spokenText: id,
		claimIds: [],
		direction: "clearly",
		pronunciation: [],
	})),
});
const a = parse("alignment", {
	schemaVersion: 1,
	samples: 8001,
	sampleRate: 48000,
	provider: "measured",
	words: [
		{
			index: 0,
			segmentId: "one",
			text: "one",
			startSample: 0,
			endSample: 2300,
		},
		{
			index: 1,
			segmentId: "two",
			text: "two",
			startSample: 3201,
			endSample: 7801,
		},
	],
});
it("quantises shared boundaries once and preserves measured caption spelling and intervals", () => {
	expect(checkAlignment(a, script, 8001)).toEqual(a);
	expect(buildTimeline(a, board).scenes).toEqual([
		{ id: "one", startFrame: 0, endFrame: 2 },
		{ id: "two", startFrame: 2, endFrame: 6 },
	]);
	const text = srt(buildCaptions(a));
	expect(text).toContain("00:00:00,067 --> 00:00:00,163\ntwo");
});
it("blocks missing, overlapping, weak or out-of-bounds spoken words", () => {
	for (const edit of [
		{ startSample: 100 },
		{ endSample: 9000 },
		{ text: "different" },
		{ confidence: 0.1 },
	]) {
		const copy = structuredClone(a);
		Object.assign(copy.words[1], edit);
		expect(() => checkAlignment(copy, script, 8001)).toThrow();
	}
	expect(() =>
		checkAlignment({ ...a, words: a.words.slice(1) }, script, 8001),
	).toThrow();
});
it("validates reusable scene targets, resource budgets and pure custom poses", () => {
	const scene = validateScene(
		JSON.parse(
			readFileSync(
				new URL("../fixtures/render/bead.json", import.meta.url),
				"utf8",
			),
		),
	);
	expect(() =>
		validateScene({
			...scene,
			tracks: [{ ...scene.tracks[0], target: "missing" }],
		}),
	).toThrow();
	expect(() =>
		validateScene({ ...scene, objects: [...scene.objects, ...scene.objects] }),
	).toThrow();
	expect(() =>
		validateModule(
			"export default function(t,seed){return [Math.sin(t * 2),seed % 2]}",
			2,
		),
	).not.toThrow();
	expect(() =>
		validateModule("export default function(t,seed){return [fetch(t)]}", 1),
	).toThrow();
	expect(() =>
		validateModule(
			"export default function(t,seed){return [Math.random()]}",
			1,
		),
	).toThrow();
});
