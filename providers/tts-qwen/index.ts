import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
	EpochError,
	requireThat,
	type ExecutionContext,
	type NarrationRequest,
	type NarrationResult,
	type NarrationProvider,
} from "@epoch/core";
const worker = fileURLToPath(new URL("./worker.py", import.meta.url));
export async function invoke<T>(
	request: object,
	signal?: AbortSignal,
): Promise<T> {
	const python = process.env.EPOCH_MLX_PYTHON;
	requireThat(
		python,
		"MLX_RUNTIME",
		"Configure EPOCH_MLX_PYTHON with the project-local MLX environment",
		3,
	);
	return new Promise((resolve, reject) => {
		const child = spawn(python, [worker], {
			stdio: "pipe",
			detached: true,
			env: {
				PATH: process.env.PATH,
				HF_HUB_OFFLINE: "1",
				PYTHONDONTWRITEBYTECODE: "1",
				PYTHONNOUSERSITE: "1",
			},
		});
		let stdout = "",
			stderr = "";
		const stop = () => {
			if (child.pid) {
				try {
					process.kill(-child.pid, "SIGKILL");
				} catch {
					/* already exited */
				}
			}
		};
		const timer = setTimeout(stop, 300000);
		signal?.addEventListener("abort", stop, { once: true });
		if (signal?.aborted) stop();
		child.stdout.on("data", (chunk) => {
			stdout += chunk;
			if (stdout.length > 1024 * 1024) stop();
		});
		child.stderr.on("data", (chunk) => {
			stderr = (stderr + chunk).slice(-3000);
		});
		child.on("error", (e) =>
			reject(new EpochError("MLX_RUNTIME", e.message, 3)),
		);
		child.on("close", (code) => {
			clearTimeout(timer);
			signal?.removeEventListener("abort", stop);
			if (code !== 0)
				return reject(
					new EpochError(
						"MLX_EXECUTION",
						stderr || "MLX worker interrupted",
						4,
					),
				);
			try {
				resolve(JSON.parse(stdout) as T);
			} catch {
				reject(new EpochError("MLX_PROTOCOL", "Invalid worker output", 4));
			}
		});
		child.stdin.on("error", () => {});
		child.stdin.end(JSON.stringify(request));
	});
}
export class Qwen implements NarrationProvider {
	id = "qwen-mlx";
	version = "0.6.9";
	capabilities = ["en", "preset-voice"];
	async probe() {
		try {
			const r = await invoke<{ available: boolean; runtime: string }>({
				action: "probe",
			});
			return { available: r.available, detail: r.runtime };
		} catch (e) {
			return { available: false, detail: String(e) };
		}
	}
	async execute(
		req: NarrationRequest,
		ctx: ExecutionContext,
	): Promise<NarrationResult> {
		const model = process.env.EPOCH_TTS_MODEL;
		requireThat(
			model,
			"MODEL_UNAVAILABLE",
			"Set EPOCH_TTS_MODEL to the authorised local CustomVoice model directory",
			3,
		);
		requireThat(req.language === "en", "UNSUPPORTED_LANGUAGE", req.language, 3);
		return invoke<NarrationResult>(
			{
				action: "tts",
				model,
				revision: req.modelRevision,
				text: req.text,
				speaker: req.voiceProfile,
				instructions: req.instructions,
				output: ctx.scratchDir,
			},
			ctx.signal,
		);
	}
}
