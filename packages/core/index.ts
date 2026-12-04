import { createHash } from "node:crypto";

export class EpochError extends Error {
	readonly code: string;
	readonly exit: number;
	constructor(code: string, message: string, exit = 2) {
		super(message);
		this.code = code;
		this.exit = exit;
	}
}

export function requireThat(
	value: unknown,
	code: string,
	message: string,
	exit = 2,
): asserts value {
	if (!value) throw new EpochError(code, message, exit);
}
export function sha256(bytes: string | Buffer) {
	return createHash("sha256").update(bytes).digest("hex");
}
export function canonical(value: unknown): string {
	return JSON.stringify(value, (_key, item) =>
		item && typeof item === "object" && !Array.isArray(item)
			? Object.fromEntries(
					Object.keys(item)
						.sort()
						.map((k) => [k, item[k]]),
				)
			: item,
	);
}
export interface ExecutionContext {
	scratchDir: string;
	signal: AbortSignal;
}
export interface Provider<Request, Result> {
	id: string;
	version: string;
	capabilities: readonly string[];
	probe(): Promise<{ available: boolean; detail: string }>;
	execute(request: Request, context: ExecutionContext): Promise<Result>;
}
export interface NarrationRequest {
	text: string;
	language: string;
	voiceProfile: string;
	modelRevision: string;
	instructions?: string;
	pronunciation: Record<string, string>;
}
export interface NarrationResult {
	wav: string;
	samples: number;
	sampleRate: number;
	modelRevision: string;
	effectiveSettings: Record<string, string | number>;
}
export type NarrationProvider = Provider<NarrationRequest, NarrationResult>;
export type AlignmentProvider = Provider<
	{ wav: string; words: string[] },
	{ startSample: number; endSample: number; confidence: number }[]
>;
export type RenderProvider = Provider<
	{ scene: string; startFrame: number; endFrame: number },
	{ frames: string[] }
>;
export class Registry<
	T extends { id: string; capabilities: readonly string[] },
> {
	private providers = new Map<string, T>();
	register(provider: T) {
		requireThat(
			!this.providers.has(provider.id),
			"DUPLICATE_PROVIDER",
			provider.id,
		);
		this.providers.set(provider.id, provider);
	}
	resolve(id: string, required: string[] = []): T {
		const provider = this.providers.get(id);
		requireThat(
			provider,
			"PROVIDER_UNAVAILABLE",
			`Install and configure provider ${id}`,
			3,
		);
		for (const capability of required)
			requireThat(
				provider.capabilities.includes(capability),
				"UNSUPPORTED_CAPABILITY",
				`${id} requires support for ${capability}`,
				3,
			);
		return provider;
	}
}
