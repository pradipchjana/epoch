import { chromium } from "playwright-core";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parse, type Scene, type Captions, type Style } from "@epoch/contracts";
import { EpochError, requireThat } from "@epoch/core";

export function validateScene(value: unknown) {
	const scene = parse("scene", value);
	const names = new Set(scene.objects.map((o) => o.id));
	requireThat(
		names.size === scene.objects.length && !names.has("camera"),
		"SCENE_IDS",
		"Duplicate or reserved object ID",
	);
	names.add("camera");
	const bound = new Set<string>();
	for (const track of [...scene.tracks, ...(scene.custom?.bindings ?? [])]) {
		const key = `${track.target}.${track.property}`;
		requireThat(
			names.has(track.target) && !bound.has(key),
			"INVALID_TRACK",
			key,
		);
		requireThat(
			track.target !== "camera" || track.property.startsWith("position."),
			"INVALID_CAMERA_TRACK",
			key,
		);
		bound.add(key);
	}
	for (const track of scene.tracks)
		requireThat(
			track.keys.every((k, i) => !i || k.at > track.keys[i - 1].at),
			"KEYFRAME_ORDER",
			track.target,
		);
	requireThat(
		scene.objects.every((o) => o.scale.every((x) => x > 0)),
		"INVALID_SCALE",
		"Object scale must be positive",
	);
	return scene;
}

// Restrict modules to a pure function returning numeric expressions. Only the
// tokens below can appear. There are no declarations, strings or property access.
export function validateModule(source: string, arity: number) {
	const match =
		/^\s*export\s+default\s+function\s*\(\s*t\s*,\s*seed\s*\)\s*\{\s*return\s*\[([^[\]{};]+)\]\s*;?\s*\}\s*$/.exec(
			source,
		);
	requireThat(
		source.length <= 4096 && match,
		"CUSTOM_MODULE",
		"Expected export default function(t,seed){return [expressions]}",
	);
	const exprs = match[1].split(",");
	requireThat(
		exprs.length === arity,
		"CUSTOM_BINDINGS",
		"One number per binding",
	);
	for (const expr of exprs) {
		const tokens =
			expr.match(
				/Math\.(?:sin|cos|abs|PI)\b|\b(?:t|seed)\b|(?:\d+(?:\.\d+)?)|[\s()+*/%-]/g,
			) ?? [];
		requireThat(
			tokens.join("") === expr && !expr.includes("//") && !expr.includes("/*"),
			"CUSTOM_EXPRESSION",
			"Unsupported token in custom animation",
		);
	}
}
export interface CaptureRequest {
	style?: Pick<Style, "captionColors" | "roughness">;
	scene: Scene;
	width: number;
	height: number;
	frames: number;
	directory: string;
	onFrame?: (frame: number, bytes: Buffer) => void;
	startFrame?: number;
	order?: number[];
	captions?: Captions;
	textureBytes?: Map<string, Buffer>;
	moduleSource?: string;
}
const origin = "http://epoch.localhost";
const build = dirname(createRequire(import.meta.url).resolve("three"));
const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}canvas{display:block}#caption{position:absolute;left:8%;right:15%;bottom:22%;text-align:center;color:#fff4dd;font:bold 5.3vw/1.18 sans-serif;text-shadow:0 2px 4px black,0 0 5px black;overflow-wrap:anywhere}.active{color:#ffbc69}</style><script type="module" src="/boot.js"></script>`;
export async function capture(req: CaptureRequest) {
	validateScene(req.scene);
	requireThat(
		Number.isInteger(req.frames) && req.frames > 0 && req.frames <= 1800,
		"FRAME_BUDGET",
		"Expected 1–1800 frames",
	);
	requireThat(
		Number.isInteger(req.width) &&
			Number.isInteger(req.height) &&
			req.width > 0 &&
			req.height > 0 &&
			req.width <= 1080 &&
			req.height <= 1920,
		"SIZE_BUDGET",
		"Invalid frame size",
	);
	const routes = new Map<
		string,
		{ contentType: string; body: Buffer | string }
	>();
	const js = (path: string, body: string | Buffer) =>
		routes.set(path, { contentType: "application/javascript", body });
	routes.set("/", { contentType: "text/html", body: html });
	js(
		"/boot.js",
		"import * as runtime from './runtime.js'; globalThis.epochRuntime=runtime;",
	);
	routes.set("/caption.woff2", {
		contentType: "font/woff2",
		body: readFileSync(
			createRequire(import.meta.url).resolve(
				"@fontsource/barlow/files/barlow-latin-700-normal.woff2",
			),
		),
	});
	js("/runtime.js", readFileSync(new URL("./runtime.js", import.meta.url)));
	for (const file of ["three.module.js", "three.core.js"])
		js(`/${file}`, readFileSync(join(build, file)));
	const textures: Record<string, string> = {};
	for (const o of req.scene.objects)
		if (o.textureAsset) {
			const bytes = req.textureBytes?.get(o.textureAsset);
			requireThat(bytes, "TEXTURE_MISSING", o.textureAsset, 3);
			requireThat(
				bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
				"INVALID_TEXTURE_FORMAT",
				o.textureAsset,
				3,
			);
			textures[o.textureAsset] = `/asset/${o.textureAsset}`;
			routes.set(textures[o.textureAsset], {
				body: bytes,
				contentType: "image/png",
			});
		}
	if (req.scene.custom) {
		requireThat(req.moduleSource, "CUSTOM_MODULE", "Reviewed module missing");
		validateModule(req.moduleSource, req.scene.custom.bindings.length);
		js("/motion.js", req.moduleSource);
	}
	const browser = await chromium.launch({
		chromiumSandbox: true,
		headless: true,
	});
	try {
		const context = await browser.newContext({
			viewport: { width: req.width, height: req.height },
			deviceScaleFactor: 1,
			acceptDownloads: false,
			serviceWorkers: "block",
		});
		await context.route("**/*", (route) => {
			const url = new URL(route.request().url()),
				asset = routes.get(url.pathname);
			return url.origin === origin && asset
				? route.fulfill({
						...asset,
						headers: {
							"Content-Security-Policy":
								"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self'; connect-src 'none'",
						},
					})
				: route.abort();
		});
		const page = await context.newPage();
		page.setDefaultTimeout(12000);
		await page.goto(origin);
		await page.waitForFunction("Boolean(globalThis.epochRuntime)");
		const invoke = <T>(fn: string, args: unknown[]) =>
			page.evaluate<T>(
				`globalThis.epochRuntime.${fn}(...${JSON.stringify(args)})`,
			);
		const backend = await invoke<string>("setup", [
			req.scene,
			req.width,
			req.height,
			textures,
			req.scene.custom ? "/motion.js" : null,
			req.style ?? {},
		]);
		mkdirSync(req.directory, { recursive: true });
		for (const frame of req.order ??
			Array.from({ length: req.frames }, (_, i) => i)) {
			requireThat(
				Number.isInteger(frame) && frame >= 0 && frame < req.frames,
				"FRAME_RANGE",
				String(frame),
			);
			const sample = (frame + (req.startFrame ?? 0)) * 1600;
			const phrase = req.captions?.phrases.find(
				(p) => p.startSample <= sample && sample < p.endSample,
			);
			const cue = phrase
				? {
						words: phrase.words.map((w) => w.text),
						active: phrase.words.findIndex(
							(w) => w.startSample <= sample && sample < w.endSample,
						),
					}
				: null;
			try {
				const pixels = await invoke<string>("renderAt", [
					frame,
					req.frames,
					cue,
				]);
				const bytes = Buffer.from(pixels, "base64");
				writeFileSync(
					join(req.directory, `${String(frame).padStart(6, "0")}.png`),
					bytes,
				);
				req.onFrame?.(frame, bytes);
			} catch (e) {
				throw new EpochError(
					"FRAME_CAPTURE",
					`${req.scene.id} frame ${frame}: ${e}`,
					4,
				);
			}
		}
		await invoke("dispose", []);
		return {
			backend,
			browser: browser.version(),
			three: "0.180.0",
			frames: req.frames,
		};
	} finally {
		await browser.close();
	}
}
