"""Offline MLX subprocess used for production and the benchmark."""
import contextlib
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import resource
import sys
import time
import wave

RUNTIME = "0.6.9"

def model_digest(directory):
    root = Path(directory).resolve(strict=True)
    digest = hashlib.sha256()
    for path in sorted(root.rglob("*")):
        if ".cache" in path.parts or not path.is_file():
            continue
        if path.suffix in {".py", ".pkl", ".pt", ".bin"}:
            raise ValueError("Use a local safetensors model without executable files")
        data = hashlib.sha256()
        with path.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                data.update(chunk)
        digest.update(path.relative_to(root).as_posix().encode() + b"\0" + data.digest())
    return digest.hexdigest()

def execute(req):
    if req["action"] == "digest":
        return {"revision": model_digest(req["model"])}
    version = importlib.metadata.version("mlx-audio")
    if version != RUNTIME:
        raise ValueError("Expected mlx-audio " + RUNTIME + ", found " + version)
    import mlx.core as mx
    import numpy as np
    if req["action"] == "probe":
        return {"available": mx.metal.is_available(), "runtime": version}
    root = Path(req["model"]).resolve(strict=True)
    if model_digest(root) != req["revision"]:
        raise ValueError("Installed model bytes differ from the configured revision")
    started = time.monotonic()
    if req["action"] == "asr":
        from mlx_audio.stt import load
        result = load(str(root)).generate(req["wav"], language="English")
        return {"text": result.text}
    if req["action"] == "align":
        from mlx_audio.stt import load
        items = load(str(root)).generate(req["wav"], text=req["text"], language="English")
        return {"words": [{"text": item.text, "start": item.start_time, "end": item.end_time} for item in items]}
    from mlx_audio.tts.utils import load_model
    config = json.loads((root / "config.json").read_text())
    if req.get("instructions") and str(config.get("tts_model_size", "")).lower() != "1.7b":
        raise ValueError("Instruction control requires a verified 1.7B CustomVoice profile")
    model = load_model(str(root))
    kwargs = dict(text=req["text"], speaker=req["speaker"], language="English")
    if req.get("instructions"):
        kwargs["instruct"] = req["instructions"]
    parts, rate = [], None
    for item in model.generate_custom_voice(**kwargs):
        if rate is not None and rate != item.sample_rate:
            raise ValueError("Inconsistent sample rates")
        rate = int(item.sample_rate)
        parts.append(np.asarray(item.audio).reshape(-1))
    audio = np.concatenate(parts)
    if not np.isfinite(audio).all() or np.max(np.abs(audio)) > 1:
        raise ValueError("Nonfinite samples or clipping in generated narration")
    path = Path(req["output"]) / "original.wav"
    with wave.open(str(path), "wb") as out:
        out.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        out.writeframes(np.round(audio * 32767).astype("<i2").tobytes())
    elapsed = time.monotonic() - started
    return dict(wav=str(path), sampleRate=rate, samples=len(audio), modelRevision=req["revision"],
                effectiveSettings=dict(speaker=req["speaker"],runtime=version,wallSeconds=elapsed,
                                       realTimeFactor=elapsed/(len(audio)/rate),
                                       peakRssBytes=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss))

if __name__ == "__main__":
    os.environ.update(HF_HUB_OFFLINE="1",TRANSFORMERS_OFFLINE="1",HF_HUB_DISABLE_TELEMETRY="1")
    request = json.load(sys.stdin)
    with contextlib.redirect_stdout(sys.stderr):
        result = execute(request)
    print(json.dumps(result))
