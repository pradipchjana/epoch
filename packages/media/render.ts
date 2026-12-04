import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse, type Captions } from "@epoch/contracts";
import { canonical, requireThat, sha256 } from "@epoch/core";
import { capture } from "@epoch/renderer-threejs";
import { atomic, readJson, within } from "@epoch/store";
import type { Workflow } from "@epoch/workflow";
import { probe, runMedia } from "./tools.ts";

export async function renderShot(flow: Workflow, id: string, preview: boolean) {
	const scenes = parse("scenes", flow.input("scenes")).scenes;
	const scene = scenes.find((s) => s.id === id);
	requireThat(scene, "UNKNOWN_SCENE", id);
	const timing = parse("timeline", flow.input("timeline")).scenes.find(
		(s) => s.id === scene.shotId,
	);
	requireThat(timing, "MISSING_SHOT", id);
	const count = timing.endFrame - timing.startFrame;
	const { assets } = parse("assets", flow.input("assets"));
	const textures = new Map<string, Buffer>(),
		used: string[] = [];
	for (const o of scene.objects)
		if (o.textureAsset) {
			const a = assets.find((a) => a.id === o.textureAsset);
			requireThat(a, "TEXTURE_MISSING", o.textureAsset);
			textures.set(a.id, readFileSync(flow.store.object(a.sha256)));
			used.push(a.sha256);
		}
	const moduleSource = scene.custom
		? readFileSync(flow.store.object(scene.custom.sha256), "utf8")
		: undefined;
	let captions: Captions | undefined;
	if (!preview) {
		const all = parse("captions", flow.input("captions"));
		captions = {
			...all,
			phrases: all.phrases.filter(
				(p) =>
					p.endSample > timing.startFrame * 1600 &&
					p.startSample < timing.endFrame * 1600,
			),
		};
	}
	const width = preview ? 360 : flow.project.width,
		height = preview ? 640 : flow.project.height;
	const key = sha256(
		canonical([
			"three-0.180-browser1228-barlow5.2.8-v1",
			scene,
			used,
			timing,
			width,
			height,
			captions,
			flow.project.style.digest,
		]),
	);
	const cache = flow.store.path(`.epoch/render/${key}`);
	mkdirSync(cache, { recursive: true });
	const clip = within(cache, "scene.mp4"),
		report = within(cache, "capture.json");
	if (existsSync(clip) && existsSync(report)) {
		const meta = readJson(report) as { sha256: string };
		if (sha256(readFileSync(clip)) === meta.sha256)
			return { clip, key, report, reused: true };
	}
	// A frame is reusable only after its sidecar hash has been committed.
	const framePath = (frame: number) =>
		within(cache, `${String(frame).padStart(6, "0")}.png`);
	const order = Array.from({ length: count }, (_, i) => i).filter((i) => {
		const path = framePath(i),
			sum = within(cache, `${String(i)}.sha256`);
		return (
			!existsSync(path) ||
			!existsSync(sum) ||
			sha256(readFileSync(path)) !== readFileSync(sum, "utf8")
		);
	});
	const info = await capture({
		scene,
		style: parse(
			"style",
			readJson(flow.store.object(flow.project.style.digest)),
		),
		width,
		height,
		frames: count,
		directory: cache,
		order,
		startFrame: timing.startFrame,
		captions,
		textureBytes: textures,
		moduleSource,
		onFrame: (frame, bytes) =>
			atomic(within(cache, `${String(frame)}.sha256`), sha256(bytes)),
	});
	runMedia("ffmpeg", [
		"-framerate",
		"30",
		"-i",
		join(cache, "%06d.png"),
		"-frames:v",
		String(count),
		"-c:v",
		"libx264",
		"-crf",
		"19",
		"-pix_fmt",
		"yuv420p",
		"-movflags",
		"+faststart",
		clip,
	]);
	requireThat(
		Number(probe(clip).streams[0]?.nb_read_frames) === count,
		"ENCODED_FRAME_COUNT",
		id,
		5,
	);
	atomic(
		report,
		JSON.stringify({
			schemaVersion: 1,
			...info,
			width,
			height,
			rendered: order.length,
			sha256: sha256(readFileSync(clip)),
		}),
	);
	return { clip, key, report, reused: false };
}
export async function renderSequence(flow: Workflow, preview: boolean) {
	const stage = preview ? "previews" : "render";
	const outputs = [];
	for (const scene of parse("scenes", flow.input("scenes")).scenes) {
		const r = await renderShot(flow, scene.id, preview);
		outputs.push(
			{ path: `${stage}/${scene.id}.mp4`, bytes: readFileSync(r.clip) },
			{ path: `${stage}/${scene.id}.json`, bytes: readFileSync(r.report) },
		);
	}
	return outputs;
}
