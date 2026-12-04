import {
	parse,
	type Alignment,
	type Storyboard,
	type Script,
	type Captions,
} from "@epoch/contracts";
import { requireThat } from "@epoch/core";
export const displayWords = (script: Script) =>
	script.segments.flatMap((segment) =>
		segment.spokenText
			.trim()
			.split(/\s+/)
			.map((text) => ({ segmentId: segment.id, text })),
	);
export function checkAlignment(
	value: unknown,
	script: Script,
	samples: number,
) {
	const a = parse("alignment", value),
		expected = displayWords(script);
	requireThat(
		a.samples === samples && a.words.length === expected.length,
		"WORD_COUNT",
		"Check the recording against every spoken word",
		5,
	);
	a.words.forEach((word, i) => {
		requireThat(
			word.index === i &&
				word.segmentId === expected[i].segmentId &&
				word.text === expected[i].text,
			"WORD_MISMATCH",
			`Review word ${i} against the script`,
			5,
		);
		requireThat(
			word.startSample >= (i ? a.words[i - 1].endSample : 0) &&
				word.endSample > word.startSample &&
				word.endSample <= samples,
			"WORD_BOUNDS",
			`Check timings at word ${i}`,
			5,
		);
		requireThat(
			word.confidence === undefined || word.confidence >= 0.7,
			"ALIGNMENT_CONFIDENCE",
			`Check weak boundary at word ${i}`,
			5,
		);
	});
	return a;
}
export function buildTimeline(a: Alignment, board: Storyboard) {
	const totalFrames = Math.ceil(a.samples / 1600);
	const starts = board.shots.map((shot, i) => {
		const first = a.words.find((w) => w.segmentId === shot.segmentIds[0]);
		requireThat(first, "MISSING_SEGMENT", shot.id, 5);
		return i === 0 ? 0 : Math.floor(first.startSample / 1600);
	});
	const scenes = board.shots.map((s, i) => ({
		id: s.id,
		startFrame: starts[i],
		endFrame: starts[i + 1] ?? totalFrames,
	}));
	requireThat(
		scenes.every((s) => s.endFrame > s.startFrame),
		"EMPTY_SCENE",
		"Revise sub-frame scene timing",
		5,
	);
	return parse("timeline", {
		schemaVersion: 1,
		fps: 30,
		sampleRate: 48000,
		samples: a.samples,
		totalFrames,
		scenes,
	});
}
export function buildCaptions(a: Alignment): Captions {
	const phrases: Captions["phrases"] = [];
	for (const word of a.words) {
		const last = phrases.at(-1);
		if (
			!last ||
			last.words.length >= 5 ||
			last.words[0].segmentId !== word.segmentId ||
			word.startSample - last.endSample > 16000 ||
			last.words.map((w) => w.text).join(" ").length + word.text.length > 38
		)
			phrases.push({
				startSample: word.startSample,
				endSample: word.endSample,
				words: [word],
			});
		else {
			last.words.push(word);
			last.endSample = word.endSample;
		}
	}
	return parse("captions", { schemaVersion: 1, phrases });
}
function stamp(sample: number) {
	const ms = Math.round(sample / 48);
	return new Date(ms).toISOString().slice(11, 23).replace(".", ",");
}
export function srt(c: Captions) {
	return c.phrases
		.map(
			(p, i) =>
				`${i + 1}\n${stamp(p.startSample)} --> ${stamp(p.endSample)}\n${p.words.map((w) => w.text).join(" ")}\n`,
		)
		.join("\n");
}
