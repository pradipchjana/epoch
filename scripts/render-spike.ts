import { mkdtempSync, readFileSync, statSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { sha256 } from "../packages/core/index.ts";
import { capture, validateScene } from "../packages/renderer-threejs/index.ts";
import { runMedia, probe } from "../packages/media/tools.ts";
const cache = resolve(".local/render-spikes");
mkdirSync(cache, { recursive: true });
const root = mkdtempSync(join(cache, "run-"));
const scene = validateScene(
	JSON.parse(
		readFileSync(
			new URL("../fixtures/render/bead.json", import.meta.url),
			"utf8",
		),
	),
);
const start = performance.now();
const req = { scene, width: 360, height: 640, frames: 12, directory: root };
const info = await capture(req);
const sequence = [0, 6, 11].map((i) =>
	sha256(readFileSync(join(root, `${String(i).padStart(6, "0")}.png`))),
);
if (sequence[0] === sequence[1]) throw Error("Motion check failed");
await capture({ ...req, order: [11, 0, 6] });
for (const [index, frame] of [0, 6, 11].entries())
	if (
		sequence[index] !==
		sha256(readFileSync(join(root, `${String(frame).padStart(6, "0")}.png`)))
	)
		throw Error("Out-of-order frame mismatch");
const output = join(root, "fixture.mp4");
runMedia("ffmpeg", [
	"-framerate",
	"30",
	"-i",
	join(root, "%06d.png"),
	"-frames:v",
	"12",
	"-c:v",
	"libx264",
	"-pix_fmt",
	"yuv420p",
	"-crf",
	"19",
	"-movflags",
	"+faststart",
	output,
]);
const stream = probe(output).streams[0];
if (
	stream.nb_read_frames !== "12" ||
	stream.width !== 360 ||
	stream.height !== 640 ||
	stream.codec_name !== "h264"
)
	throw Error("Fixture stream validation failed");
console.log(
	JSON.stringify({
		output,
		...info,
		wallSeconds: (performance.now() - start) / 1000,
		bytes: statSync(output).size,
		sequence,
		stream: {
			codec: stream.codec_name,
			fps: stream.r_frame_rate,
			decodedFrames: stream.nb_read_frames,
		},
	}),
);
