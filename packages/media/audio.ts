import { join } from "node:path";
import { requireThat } from "@epoch/core";
import { runMedia } from "./tools.ts";
export function measure(path: string) {
	const log = runMedia("ffmpeg", [
		"-i",
		path,
		"-vn",
		"-af",
		"loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json",
		"-f",
		"null",
		"-",
	]).stderr;
	const m = log.match(/\{\s*"input_i"[\s\S]*?\}/g)?.at(-1);
	requireThat(m, "LOUDNESS_MEASUREMENT", "FFmpeg did not report loudness", 4);
	return JSON.parse(m) as Record<string, string>;
}
export function mix(
	narration: string,
	music: string,
	effects: { path: string; startSample: number; gainDb: number }[],
	frames: number,
	dir: string,
) {
	const raw = join(dir, "premix.wav"),
		out = join(dir, "mix.wav");
	const inputs = ["-i", narration, "-stream_loop", "-1", "-i", music];
	const graph = [
		"[0:a]aresample=48000,aformat=channel_layouts=stereo,asplit=2[voice][key]",
		"[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=-15dB[bed]",
		"[bed][key]sidechaincompress=threshold=0.025:ratio=8:attack=12:release=220[duck]",
	];
	const duration = frames / 30;
	const buses = ["[voice]", "[duck]"];
	for (const [i, e] of effects.entries()) {
		requireThat(e.startSample < frames * 1600, "SFX_OUTSIDE_TIMELINE", e.path);
		inputs.push("-i", e.path);
		graph.push(
			`[${i + 2}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${e.gainDb}dB,adelay=${e.startSample}S:all=1[e${i}]`,
		);
		buses.push(`[e${i}]`);
	}
	graph.push(
		`${buses.join("")}amix=inputs=${buses.length}:normalize=0:duration=longest,atrim=end_sample=${frames * 1600}[out]`,
	);
	runMedia("ffmpeg", [
		...inputs,
		"-filter_complex",
		graph.join(";"),
		"-map",
		"[out]",
		"-t",
		String(duration),
		"-ar",
		"48000",
		"-ac",
		"2",
		"-c:a",
		"pcm_f32le",
		raw,
	]);
	const m = measure(raw);
	for (const key of [
		"input_i",
		"input_tp",
		"input_lra",
		"input_thresh",
		"target_offset",
	])
		requireThat(
			Number.isFinite(Number(m[key])),
			"INVALID_LOUDNESS",
			"Check for silence or invalid stems",
			5,
		);
	const filter = `loudnorm=I=-14:TP=-1.5:LRA=11:linear=true:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}`;
	runMedia("ffmpeg", [
		"-i",
		raw,
		"-af",
		filter,
		"-ar",
		"48000",
		"-ac",
		"2",
		"-c:a",
		"pcm_s24le",
		out,
	]);
	return { path: out, graph, normalisation: filter, measurement: measure(out) };
}
