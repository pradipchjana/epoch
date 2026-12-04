import { parse, type Contract } from "@epoch/contracts";
import { requireThat } from "@epoch/core";

function unique(ids: string[], label: string) {
	requireThat(
		new Set(ids).size === ids.length,
		"DUPLICATE_ID",
		`${label} must be unique`,
	);
}
export function relations(
	contract: Contract,
	value: unknown,
	input: (stage: string) => unknown,
) {
	parse(contract, value);
	if (contract === "research") {
		const { claims, sources } = parse("research", value);
		unique(
			sources.map((s) => s.id),
			"Source IDs",
		);
		unique(
			claims.map((c) => c.id),
			"Claim IDs",
		);
		for (const claim of claims) {
			requireThat(
				claim.status === "verified",
				"UNRESOLVED_CLAIM",
				`Resolve disputed claim ${claim.id}`,
			);
			for (const id of claim.sourceIds)
				requireThat(
					sources.some((s) => s.id === id),
					"UNKNOWN_SOURCE",
					`${claim.id} references ${id}`,
				);
		}
	}
	if (contract === "script") {
		const { segments } = parse("script", value);
		const { claims } = parse("research", input("research"));
		unique(
			segments.map((s) => s.id),
			"Segment IDs",
		);
		for (const s of segments)
			for (const id of s.claimIds)
				requireThat(
					claims.some((c) => c.id === id),
					"UNKNOWN_CLAIM",
					`${s.id} references ${id}`,
				);
	}
	if (contract === "storyboard") {
		const { shots } = parse("storyboard", value);
		const { segments } = parse("script", input("script"));
		unique(
			shots.map((s) => s.id),
			"Shot IDs",
		);
		const covered = shots.flatMap((s) => s.segmentIds);
		requireThat(
			JSON.stringify(covered) === JSON.stringify(segments.map((s) => s.id)),
			"SEGMENT_COVERAGE",
			"Cover each spoken segment exactly once, in script order",
		);
	}
	if (contract === "scenes") {
		const bundle = parse("scenes", value),
			board = parse("storyboard", input("storyboard")),
			assets = parse("assets", input("assets")).assets;
		unique(
			bundle.scenes.map((s) => s.id),
			"Scene IDs",
		);
		requireThat(
			JSON.stringify(board.shots.map((s) => s.id)) ===
				JSON.stringify(bundle.scenes.map((s) => s.shotId)),
			"SHOT_COVERAGE",
			"Supply scenes in shot order",
		);
		for (const s of bundle.scenes) {
			requireThat(
				Boolean(s.custom) ===
					(board.shots.find((shot) => shot.id === s.shotId)?.kind === "custom"),
				"SCENE_KIND",
				s.id,
			);
			for (const o of s.objects)
				if (o.textureAsset)
					requireThat(
						assets.some((a) => a.id === o.textureAsset && a.role === "texture"),
						"UNKNOWN_TEXTURE",
						o.textureAsset,
					);
			if (s.custom)
				requireThat(
					assets.some(
						(a) =>
							a.id === s.custom?.assetId &&
							a.role === "module" &&
							a.sha256 === s.custom.sha256,
					),
					"MODULE_REVIEW",
					"Review the exact module hash",
				);
		}
	}
	if (contract === "review") {
		const review = parse("review", value),
			a = parse("alignment", input("alignment"));
		const required = [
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
		];
		requireThat(
			required.every((id) => review.checks.some((c) => c.check === id)) &&
				review.checks.every((c) => c.decision === "pass"),
			"REVIEW_BLOCKED",
			"Resolve every required review with evidence",
			5,
		);
		const tech = input("technical-qa") as {
			status: string;
			findings: { id: string; severity: string }[];
		};
		requireThat(
			tech.status === "measured" &&
				tech.findings.every(
					(f) =>
						f.severity === "review" &&
						review.resolutions.some((r) => r.findingId === f.id),
				),
			"OPEN_FINDING",
			"Resolve each flagged interval or recognition difference with evidence",
			5,
		);
		const indices = review.timingSamples.map((s) => s.wordIndex);
		requireThat(
			new Set(indices).size === indices.length &&
				indices.length >= Math.min(20, a.words.length),
			"TIMING_SAMPLE",
			"Sample at least 20 distinct words or all words in a shorter clip",
			5,
		);
		requireThat(
			indices.every((i) => a.words[i]) &&
				review.timingSamples.filter(
					(s) =>
						Math.abs(a.words[s.wordIndex].startSample - s.observedSample) <=
						7200,
				).length /
					indices.length >=
					0.95,
			"CAPTION_SYNC",
			"At least 95% of sampled word starts must fall within 150 ms",
			5,
		);
	}
}
