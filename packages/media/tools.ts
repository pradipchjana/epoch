import { spawnSync } from "node:child_process";
import { EpochError } from "@epoch/core";
export function mediaBinary(name: "ffmpeg" | "ffprobe") {
	return (
		(name === "ffmpeg"
			? process.env.EPOCH_FFMPEG
			: process.env.EPOCH_FFPROBE) ?? name
	);
}
export function runMedia(name: "ffmpeg" | "ffprobe", args: string[]) {
	const r = spawnSync(
		mediaBinary(name),
		name === "ffmpeg" ? ["-nostdin", "-hide_banner", "-y", ...args] : args,
		{ encoding: "utf8", timeout: 300000, maxBuffer: 4 * 1024 * 1024 },
	);
	if (r.error || r.status !== 0)
		throw new EpochError(
			"MEDIA_EXECUTION",
			`${name}: ${r.error?.message ?? r.stderr.slice(-3500)}`,
			r.error && "code" in r.error && r.error.code === "ENOENT" ? 3 : 4,
		);
	return r;
}
export function probe(path: string) {
	return JSON.parse(
		runMedia("ffprobe", [
			"-v",
			"error",
			"-count_frames",
			"-show_streams",
			"-show_format",
			"-of",
			"json",
			path,
		]).stdout,
	);
}
