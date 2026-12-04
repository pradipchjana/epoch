import { measure } from "./audio.ts";
import { probe, runMedia } from "./tools.ts";
export interface Finding {
	code: string;
	stage: string;
	severity: "blocking" | "review";
	message: string;
	evidence: string;
	repair: string;
	timeSeconds?: number;
}
export function checkMedia(path: string, expectedFrames: number) {
	const evidence = "compose/video.mp4",
		findings: Finding[] = [];
	const issue = (
		code: string,
		stage: string,
		message: string,
		repair: string,
	) =>
		findings.push({
			code,
			stage,
			severity: "blocking",
			message,
			evidence,
			repair,
		});
	const metadata = probe(path),
		video = metadata.streams.find(
			(s: { codec_type: string }) => s.codec_type === "video",
		),
		audio = metadata.streams.find(
			(s: { codec_type: string }) => s.codec_type === "audio",
		);
	if (
		video?.width !== 1080 ||
		video?.height !== 1920 ||
		video?.codec_name !== "h264" ||
		video?.pix_fmt !== "yuv420p" ||
		video?.r_frame_rate !== "30/1" ||
		video?.avg_frame_rate !== "30/1"
	)
		issue(
			"VIDEO_FORMAT",
			"render",
			"Expected 1080×1920 H.264 yuv420p at constant 30 fps",
			"Regenerate the incorrectly configured scene clips.",
		);
	if (
		Number(video?.nb_read_frames) !== expectedFrames ||
		expectedFrames < 900 ||
		expectedFrames > 1800
	)
		issue(
			"FRAME_COUNT",
			"timeline",
			"Decoded frame count or runtime outside approved limits",
			"Check scene boundaries and source narration duration.",
		);
	if (
		audio?.codec_name !== "aac" ||
		audio?.sample_rate !== "48000" ||
		Math.abs(Number(audio?.duration) - expectedFrames / 30) > 1 / 30
	)
		issue(
			"AUDIO_STREAM",
			"compose",
			"Expected aligned 48 kHz AAC",
			"Inspect the mix length and composition inputs.",
		);
	const loudness = audio ? measure(path) : null;
	if (
		!loudness ||
		!Number.isFinite(Number(loudness.input_i)) ||
		Math.abs(Number(loudness.input_i) + 14) > 1 ||
		!Number.isFinite(Number(loudness.input_tp)) ||
		Number(loudness.input_tp) > -1
	)
		issue(
			"AUDIO_LEVEL",
			"mix",
			"Decoded audio exceeds loudness/true-peak limits",
			"Rebalance stems, normalise and remeasure decoded AAC.",
		);
	if (video) {
		const log = runMedia("ffmpeg", [
			"-i",
			path,
			"-an",
			"-vf",
			"blackdetect=d=0.10:pix_th=0.05,freezedetect=n=-55dB:d=0.70",
			"-f",
			"null",
			"-",
		]).stderr;
		for (const m of log.matchAll(/(black_start:|freeze_start:\s*)([\d.]+)/g)) {
			const t = Number(m[2]);
			findings.push({
				code: m[1].startsWith("black") ? "BLACK_INTERVAL" : "FROZEN_INTERVAL",
				stage: "render",
				severity: "review",
				timeSeconds: t,
				message:
					"Inspect the interval and document an intentional hold or repair the scene.",
				evidence,
				repair: "Review the named time against storyboard motion.",
			});
		}
	}
	return {
		schemaVersion: 1,
		status: findings.some((f) => f.severity === "blocking")
			? "blocked"
			: "measured",
		findings,
		metadata,
		loudness,
		pendingReviews: [
			"factual",
			"creative",
			"speech-completeness",
			"music-balance",
			"word-timing",
			"rights",
			"human-final-approval",
		],
	};
}
