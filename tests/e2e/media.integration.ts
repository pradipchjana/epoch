// Engineering fixtures only. Narration and ASR content and human decisions are test doubles.
import assert from "node:assert/strict";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
	rmSync,
	copyFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
	sha256,
	Registry,
	type NarrationProvider,
} from "../../packages/core/index.ts";
import { Store, readJson } from "../../packages/store/index.ts";
import {
	initialise,
	repository,
	Workflow,
	type Executor,
} from "../../packages/workflow/index.ts";
import { mediaExecutors } from "../../packages/media/index.ts";
import { runMedia, probe } from "../../packages/media/tools.ts";

const base = mkdtempSync(join(tmpdir(), "epoch-media-integration-"));
try {
	const project = initialise(base, "Engineering fixture", {
		language: "en",
		style: "tall-tale-3d",
		duration: 30,
		audience: "test",
	});
	const store = new Store(join(base, project.id));
	mkdirSync(store.path("imports"));
	const solid = join(base, "solid.mp4"),
		wav = store.path("imports/recording.wav");
	runMedia("ffmpeg", [
		"-f",
		"lavfi",
		"-i",
		"color=c=teal:s=1080x1920:r=30:d=30",
		"-an",
		"-threads",
		"2",
		"-preset",
		"ultrafast",
		"-c:v",
		"libx264",
		"-pix_fmt",
		"yuv420p",
		solid,
	]);
	runMedia("ffmpeg", [
		"-f",
		"lavfi",
		"-i",
		"sine=frequency=410:sample_rate=48000:duration=30",
		"-c:a",
		"pcm_s16le",
		wav,
	]);
	const png = store.path("imports/poster.png");
	runMedia("ffmpeg", ["-i", solid, "-frames:v", "1", png]);
	const tasks = mediaExecutors(
		new Registry<NarrationProvider>(),
		async () => {
			throw Error("Unexpected aligner");
		},
		async () => "One.",
	);
	const clip: Executor = () => [
		{ path: "render/fixture.mp4", bytes: readFileSync(solid) },
	];
	tasks.set("render", clip);
	tasks.set("previews", () => [
		{ path: "previews/fixture.png", bytes: readFileSync(png) },
	]);
	const f = new Workflow(store, tasks);
	function submit(id: string, doc: unknown) {
		const task = f.next(id).task;
		assert(task);
		f.submit(task.token, doc);
	}
	function approve(id: string) {
		f.approve(
			id,
			f.digest(f.stage(id)),
			"fixture reviewer",
			"Synthetic test decision",
			false,
		);
	}
	const rights = {
		origin: "generated test signal",
		licence: "test-only",
		permittedUse: "test suite",
	};
	const digest = (path: string) => sha256(readFileSync(path));
	submit(
		"research",
		readJson(join(repository, "examples/moon-workshop/research.json")),
	);
	submit("script", {
		schemaVersion: 1,
		segments: [
			{
				id: "one",
				spokenText: "One.",
				direction: "even",
				claimIds: [],
				pronunciation: [],
			},
		],
	});
	submit("storyboard", {
		schemaVersion: 1,
		shots: [
			{
				id: "bench",
				kind: "declarative",
				segmentIds: ["one"],
				visualIntent: "single bead",
				cameraIntent: "fixed",
				estimatedSeconds: 30,
				assetRequirements: [],
			},
		],
	});
	approve("script-approval");
	f.configure({
		schemaVersion: 1,
		kind: "tts",
		id: "recording",
		profile: "fixture",
		revision: digest(wav),
		assetPath: "imports/recording.wav",
		scriptDigest: f.state.stages.script.outputs[0].sha256,
		...rights,
	});
	await f.execute("narration");
	approve("voice-audition");
	const aligned = store.path("imports/alignment.json");
	writeFileSync(
		aligned,
		JSON.stringify({
			schemaVersion: 1,
			samples: 1440000,
			sampleRate: 48000,
			provider: "fixture",
			words: [
				{
					index: 0,
					text: "One.",
					segmentId: "one",
					startSample: 0,
					endSample: 32000,
				},
			],
		}),
	);
	f.configure({
		schemaVersion: 1,
		kind: "alignment",
		id: "measured",
		profile: "fixture",
		revision: digest(aligned),
		assetPath: "imports/alignment.json",
		audioDigest: digest(store.path("audio/narration.wav")),
		...rights,
	});
	await f.execute("alignment");
	await f.execute("timeline");
	await f.execute("captions");
	submit("assets", { schemaVersion: 1, assets: [] });
	const bed = store.path("imports/music.wav");
	copyFileSync(wav, bed);
	const music = {
		id: "tone",
		role: "music",
		path: "imports/music.wav",
		approved: true,
		attribution: "generated for test",
		sha256: digest(bed),
		...rights,
	};
	submit("soundtrack", { schemaVersion: 1, assets: [music] });
	submit("scenes", {
		schemaVersion: 1,
		scenes: [readJson(join(repository, "fixtures/render/bead.json"))],
	});
	await f.execute("previews");
	approve("preview-review");
	submit("thumbnail", {
		schemaVersion: 1,
		asset: {
			...music,
			id: "poster",
			role: "thumbnail",
			path: "imports/poster.png",
			sha256: digest(png),
		},
	});
	submit("metadata", {
		schemaVersion: 1,
		title: "Fixture",
		description: "Engineering fixture only",
		disclosureReview: "Test",
		tags: ["test"],
	});
	await f.execute("render");
	await f.execute("mix");
	await f.execute("compose");
	await assert.rejects(f.execute("technical-qa"), /technical.json/);
	await assert.rejects(f.execute("export"), /export/);
	f.configure({
		schemaVersion: 1,
		kind: "asr",
		id: "test-double",
		profile: "fixture",
		revision: "0".repeat(64),
		...rights,
	});
	await f.execute("technical-qa");
	const qa = f.input("technical-qa") as { findings: { id: string }[] };
	const checks = [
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
	].map((check) => ({
		check,
		decision: "pass",
		evidence: "synthetic test",
		repair: "none",
	}));
	submit("creative-review", {
		schemaVersion: 1,
		reviewer: "fixture",
		checks,
		timingSamples: [{ wordIndex: 0, observedSample: 100 }],
		resolutions: qa.findings.map((x) => ({
			findingId: x.id,
			evidence: "intentional solid colour fixture",
		})),
	});
	await assert.rejects(f.execute("export"), /export/);
	approve("final-approval");
	await f.execute("export");
	const bundle = f.state.stages.export.outputs;
	const video = bundle.find((r) => r.path.endsWith("/video.mp4"));
	assert(video);
	assert.equal(probe(store.path(video.path)).streams[0].nb_read_frames, "900");
	for (const item of bundle)
		assert.equal(digest(store.path(item.path)), item.sha256);
	const render = f.state.stages.render.outputs,
		narration = f.state.stages.narration.outputs;
	f.repair("soundtrack");
	assert.equal(f.state.stages.render.status, "completed");
	assert.equal(f.state.stages.narration.status, "completed");
	assert.deepEqual(f.state.stages.render.outputs, render);
	assert.deepEqual(f.state.stages.narration.outputs, narration);
	assert.equal(f.state.stages.export.status, "stale");
	console.log(
		JSON.stringify({
			status: "fixture-passed",
			files: bundle.length,
			decodedFrames: 900,
			qaFindings: qa.findings.length,
		}),
	);
} finally {
	rmSync(base, { recursive: true, force: true });
}
