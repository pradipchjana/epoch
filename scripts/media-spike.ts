import { mkdirSync, mkdtempSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { runMedia, probe } from "../packages/media/tools.ts";
import { mix } from "../packages/media/audio.ts";
import { checkMedia } from "../packages/media/qa.ts";
const cache = resolve(".local/media-spikes");
mkdirSync(cache, { recursive: true });
const root = mkdtempSync(join(cache, "run-"));
const tone = (name: string, hz: number, duration: number) => {
	const path = join(root, `${name}.wav`);
	runMedia("ffmpeg", [
		"-f",
		"lavfi",
		"-i",
		`sine=frequency=${hz}:duration=${duration}:sample_rate=48000`,
		"-c:a",
		"pcm_s24le",
		path,
	]);
	return path;
};
const result = mix(
	tone("signal", 370, 3),
	tone("bed", 127, 1),
	[{ path: tone("cue", 1900, 0.1), startSample: 12000, gainDb: -15 }],
	90,
	root,
);
const video = join(root, "defects.mp4");
runMedia("ffmpeg", [
	"-f",
	"lavfi",
	"-i",
	"color=black:s=160x90:r=30:d=3",
	"-i",
	result.path,
	"-c:v",
	"libx264",
	"-c:a",
	"aac",
	"-b:a",
	"192k",
	video,
]);
const qa = checkMedia(video, 90),
	codes = qa.findings.map((f) => f.code);
for (const code of [
	"VIDEO_FORMAT",
	"FRAME_COUNT",
	"BLACK_INTERVAL",
	"FROZEN_INTERVAL",
])
	if (!codes.includes(code)) throw Error(`Missed seeded defect ${code}`);
if (codes.includes("AUDIO_LEVEL"))
	throw Error("Decoded mix outside release target");
const samples = Number(probe(result.path).streams[0].duration_ts);
if (samples !== 144000) throw Error(`Unexpected mix duration ${samples}`);
console.log(
	JSON.stringify({
		root,
		codes,
		samples,
		loudness: qa.loudness,
		bytes: statSync(video).size,
	}),
);
