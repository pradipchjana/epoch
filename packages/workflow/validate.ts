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
}
