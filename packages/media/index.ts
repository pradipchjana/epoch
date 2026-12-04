import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { parse, type Contract, type ProviderProfile } from "@epoch/contracts";
import {
	canonical,
	requireThat,
	type NarrationProvider,
	type Registry,
	sha256,
} from "@epoch/core";
import { readJson } from "@epoch/store";
import type { Executor, Outputs, Workflow } from "@epoch/workflow";
import {
	buildCaptions,
	buildTimeline,
	checkAlignment,
	displayWords,
	srt,
} from "./timing.ts";
import { probe, runMedia } from "./tools.ts";
import { mix } from "./audio.ts";
import { renderSequence } from "./render.ts";
import { checkMedia } from "./qa.ts";

function scratch(f: Workflow, stage: string) {
	const root = f.store.path(".epoch/tmp");
	mkdirSync(root, { recursive: true });
	return mkdtempSync(join(root, `${stage}-`));
}
function document(path: string, value: unknown) {
	return { path, bytes: `${JSON.stringify(value, null, 2)}\n` };
}
function get<K extends Contract>(flow: Workflow, id: string, type: K) {
	return parse(type, flow.input(id));
}
function ref(f: Workflow, id: string, path: string) {
	const item = f.state.stages[id].outputs.find((r) => r.path === path);
	requireThat(
		item && f.state.stages[id].status === "completed",
		"MISSING_INPUT",
		path,
		3,
	);
	return f.store.object(item.sha256);
}
function profile(f: Workflow, kind: "alignment" | "tts" | "asr") {
	const config = f.project.providers[kind];
	requireThat(
		config?.revision && f.store.verified(config.revision),
		"PROVIDER_CONFIGURATION",
		`Configure the ${kind} provider using configure --file PROFILE.json`,
		3,
	);
	const p = parse("providerProfile", readJson(f.store.object(config.revision)));
	requireThat(
		p.kind === kind && p.id === config.id,
		"PROVIDER_CONFIGURATION",
		"Provider profile mismatch",
		3,
	);
	return p;
}
export type Align = (
	profile: ProviderProfile,
	wav: string,
	text: string,
) => Promise<{ text: string; start: number; end: number }[]>;
export function mediaExecutors(
	providers: Registry<NarrationProvider>,
	align: Align,
	transcribe: (profile: ProviderProfile, wav: string) => Promise<string>,
) {
	const tasks = new Map<string, Executor>();
	tasks.set("narration", async (f) => {
		const p = profile(f, "tts"),
			dir = scratch(f, "narration"),
			script = get(f, "script", "script");
		let source: string, settings: Record<string, string | number>;
		if (p.id === "recording") {
			requireThat(
				p.scriptDigest === f.state.stages.script.outputs[0].sha256 &&
					p.assetPath &&
					f.store.verified(p.revision),
				"RECORDING_MISMATCH",
				"Import authorised narration for this exact script digest",
				3,
			);
			source = f.store.object(p.revision);
			settings = { origin: p.origin };
		} else {
			const provider = providers.resolve(p.id, ["en"]);
			const probe = await provider.probe();
			requireThat(probe.available, "PROVIDER_UNAVAILABLE", probe.detail, 3);
			const text = script.segments
				.map((s) => {
					let text = s.spokenText;
					for (const hint of s.pronunciation) {
						requireThat(text.includes(hint.word), "PRONUNCIATION", hint.word);
						text = text.replaceAll(hint.word, hint.spokenAs);
					}
					return text;
				})
				.join("\n\n");
			requireThat(
				p.speaker,
				"VOICE_PROFILE",
				"Supply the selected preset speaker",
			);
			const result = await provider.execute(
				{
					text,
					language: "en",
					voiceProfile: p.speaker,
					modelRevision: p.revision,
					instructions: p.instructions,
					pronunciation: {},
				},
				{ scratchDir: dir, signal: AbortSignal.timeout(300000) },
			);
			requireThat(
				result.modelRevision === p.revision,
				"MODEL_REVISION",
				"Narration worker used different weights",
				4,
			);
			source = result.wav;
			settings = result.effectiveSettings;
		}
		const original = readFileSync(source);
		requireThat(
			original.toString("ascii", 0, 4) === "RIFF" &&
				original.toString("ascii", 8, 12) === "WAVE",
			"INVALID_WAV",
			"Expected a RIFF/WAVE recording",
			4,
		);
		const wav = join(dir, "normalised.wav");
		runMedia("ffmpeg", [
			"-i",
			source,
			"-map",
			"0:a:0",
			"-ar",
			"48000",
			"-ac",
			"1",
			"-c:a",
			"pcm_s24le",
			wav,
		]);
		const stream = probe(wav).streams[0];
		const samples = Number(stream.duration_ts);
		requireThat(
			stream.time_base === "1/48000" &&
				samples >= 1440000 &&
				samples <= 2880000,
			"NARRATION_DURATION",
			"Revise and reapprove the script to reach 30–60 seconds",
			5,
		);
		const info = parse("narration", {
			schemaVersion: 1,
			samples,
			sampleRate: 48000,
			modelRevision: p.revision,
			provider: p.id,
			profile: p.profile,
			settings,
		});
		return [
			document("audio/narration.json", info),
			{ path: "audio/narration.wav", bytes: readFileSync(wav) },
			{ path: "audio/original.wav", bytes: original },
		];
	});
	tasks.set("alignment", async (f) => {
		const p = profile(f, "alignment"),
			script = get(f, "script", "script"),
			info = get(f, "narration", "narration"),
			wav = ref(f, "narration", "audio/narration.wav");
		let value: unknown;
		if (p.id === "measured") {
			requireThat(
				p.audioDigest ===
					f.state.stages.narration.outputs.find(
						(r) => r.path === "audio/narration.wav",
					)?.sha256 &&
					p.assetPath &&
					f.store.verified(p.revision),
				"ALIGNMENT_SOURCE",
				"Import measured timing for this exact WAV",
				3,
			);
			value = readJson(f.store.object(p.revision));
		} else {
			const words = displayWords(script);
			const aligned = await align(p, wav, words.map((w) => w.text).join(" "));
			const norm = (s: string) =>
				s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
			requireThat(
				aligned.length === words.length,
				"WORD_COUNT",
				"Forced aligner returned different tokenisation. Review measured alignment.",
				5,
			);
			value = {
				schemaVersion: 1,
				provider: p.id,
				sampleRate: 48000,
				samples: info.samples,
				words: words.map((w, i) => {
					requireThat(
						norm(w.text) === norm(aligned[i].text),
						"WORD_MISMATCH",
						w.text,
						5,
					);
					return {
						...w,
						index: i,
						startSample: Math.round(aligned[i].start * 48000),
						endSample: Math.round(aligned[i].end * 48000),
					};
				}),
			};
		}
		return [
			document(
				"audio/alignment.json",
				checkAlignment(value, script, info.samples),
			),
		];
	});
	tasks.set("timeline", (f) => [
		document(
			"timeline.json",
			buildTimeline(
				get(f, "alignment", "alignment"),
				get(f, "storyboard", "storyboard"),
			),
		),
	]);
	tasks.set("captions", (f) => {
		const c = buildCaptions(get(f, "alignment", "alignment"));
		return [
			document("captions/words.json", c),
			{ path: "captions/captions.srt", bytes: srt(c) },
		];
	});
	tasks.set("mix", (f) => {
		const { assets } = get(f, "soundtrack", "assets"),
			bed = assets.find((a) => a.role === "music");
		requireThat(bed, "MISSING_MUSIC", "Supply a licensed music bed");
		const effects = assets
			.filter((a) => a.role === "effect")
			.map((a) => ({
				path: f.store.object(a.sha256),
				startSample: a.startSample ?? 0,
				gainDb: a.gainDb ?? -12,
			}));
		const result = mix(
			ref(f, "narration", "audio/narration.wav"),
			f.store.object(bed.sha256),
			effects,
			get(f, "timeline", "timeline").totalFrames,
			scratch(f, "mix"),
		);
		return [
			{ path: "audio/mix.wav", bytes: readFileSync(result.path) },
			document("audio/mix-settings.json", {
				schemaVersion: 1,
				graph: result.graph,
				normalisation: result.normalisation,
				measurement: result.measurement,
			}),
		];
	});
	tasks.set("previews", (f) => renderSequence(f, true));
	tasks.set("render", (f) => renderSequence(f, false));
	tasks.set("compose", (f) => {
		const dir = scratch(f, "compose"),
			list = join(dir, "clips.txt");
		const clips = f.state.stages.render.outputs.filter((r) =>
			r.path.endsWith(".mp4"),
		);
		const lines = clips.map((r, i) => {
			const name = `${i}.mp4`;
			copyFileSync(f.store.object(r.sha256), join(dir, name));
			return `file '${name}'`;
		});
		writeFileSync(list, `${lines.join("\n")}\n`);
		const path = join(dir, "video.mp4");
		runMedia("ffmpeg", [
			"-f",
			"concat",
			"-safe",
			"1",
			"-i",
			list,
			"-i",
			ref(f, "mix", "audio/mix.wav"),
			"-map",
			"0:v:0",
			"-map",
			"1:a:0",
			"-c:v",
			"copy",
			"-c:a",
			"aac",
			"-b:a",
			"192k",
			"-ar",
			"48000",
			"-movflags",
			"+faststart",
			path,
		]);
		return [{ path: "compose/video.mp4", bytes: readFileSync(path) }];
	});
	tasks.set("technical-qa", async (f) => {
		const qa = checkMedia(
			ref(f, "compose", "compose/video.mp4"),
			get(f, "timeline", "timeline").totalFrames,
		);
		let speech: {
			status: string;
			expected: string;
			heard?: string;
			detail?: string;
		} = {
			status: "not-run",
			expected: get(f, "script", "script")
				.segments.map((s) => s.spokenText)
				.join(" "),
		};
		try {
			const p = profile(f, "asr");
			const heard = await transcribe(
				p,
				ref(f, "narration", "audio/narration.wav"),
			);
			const norm = (s: string) =>
				s
					.toLowerCase()
					.normalize("NFKC")
					.replace(/[^\p{L}\p{N}\s]/gu, "")
					.trim()
					.replace(/\s+/g, " ");
			const matches = norm(speech.expected) === norm(heard);
			speech = { ...speech, status: matches ? "matched" : "review", heard };
			if (!matches)
				qa.findings.push({
					code: "SPEECH_DIFFERENCE",
					stage: "narration",
					severity: "review",
					message: "Compare ASR transcript and script against the WAV.",
					evidence: "audio/narration.wav",
					repair:
						"Resolve mispronunciations or document recognition discrepancies.",
				});
		} catch (error) {
			speech.detail = String(error);
			qa.status = "blocked";
			qa.findings.push({
				code: "SPEECH_CHECK_UNAVAILABLE",
				stage: "technical-qa",
				severity: "blocking",
				message: speech.detail,
				evidence: "audio/narration.wav",
				repair: "Configure the pinned offline ASR provider and rerun QA.",
			});
		}
		return [
			document("qa/technical.json", {
				...qa,
				speech,
				findings: qa.findings.map((x, i) => ({ ...x, id: `finding-${i}` })),
			}),
		];
	});
	tasks.set("export", (f) => {
		const tech = f.input("technical-qa") as ReturnType<typeof checkMedia>;
		requireThat(
			tech.status === "measured",
			"QA_BLOCKED",
			"Resolve technical failures before export",
			5,
		);
		const research = get(f, "research", "research"),
			licences = ["assets", "soundtrack"].flatMap(
				(id) => get(f, id, "assets").assets,
			);
		const thumb = get(f, "thumbnail", "thumbnail").asset;
		const out: Outputs = [
			{
				path: "video.mp4",
				bytes: readFileSync(ref(f, "compose", "compose/video.mp4")),
			},
			{
				path: "thumbnail.png",
				bytes: readFileSync(f.store.object(thumb.sha256)),
			},
			{
				path: "narration.wav",
				bytes: readFileSync(ref(f, "narration", "audio/narration.wav")),
			},
			{
				path: "captions.srt",
				bytes: readFileSync(ref(f, "captions", "captions/captions.srt")),
			},
			document("words.json", f.input("captions")),
			document("metadata.json", f.input("metadata")),
			document("research.json", research),
			{
				path: "sources.md",
				bytes: `${research.sources.map((s) => `- ${s.title}, ${s.publisher}. Accessed ${s.accessedAt}. ${s.locator}. ${s.url}`).join("\n")}\n`,
			},
			document("asset-licences.json", {
				schemaVersion: 1,
				assets: [...licences, thumb],
				narrator: profile(f, "tts"),
				alignment: profile(f, "alignment"),
				font: {
					name: "Barlow Bold",
					source: "@fontsource/barlow@5.2.8",
					licence: "OFL-1.1",
				},
			}),
			document("qa-report.json", {
				schemaVersion: 1,
				technical: tech,
				creative: f.input("creative-review"),
				approvals: Object.fromEntries(
					[
						"script-approval",
						"voice-audition",
						"preview-review",
						"final-approval",
					].map((id) => [id, f.input(id)]),
				),
			}),
		];
		out.push(
			document("build-manifest.json", {
				schemaVersion: 1,
				project: f.project,
				node: process.version,
				ffmpeg: runMedia("ffmpeg", ["-version"]).stdout.split("\n")[0],
				ffprobe: runMedia("ffprobe", ["-version"]).stdout.split("\n")[0],
				stages: f.status().stages.filter((s) => s.status === "completed"),
				hashes: Object.fromEntries(out.map((o) => [o.path, sha256(o.bytes)])),
				settings: {
					render: "three-0.180.0",
					chromium: "149.0.7827.55",
					voice: get(f, "narration", "narration"),
					mix: readJson(ref(f, "mix", "audio/mix-settings.json")),
				},
			}),
		);
		const digest = sha256(canonical(f.input("final-approval")));
		return out.map((o) => ({ ...o, path: `output/${digest}/${o.path}` }));
	});
	return tasks;
}

export { mediaBinary } from "./tools.ts";
export { renderShot } from "./render.ts";
