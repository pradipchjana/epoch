"""Compare installed CustomVoice candidates with an explicitly supplied audition WAV."""
import argparse
import hashlib
import json
from pathlib import Path
import platform
import secrets
import shutil
import subprocess
import sys
import tempfile
import time

def benchmark(args):
    root = Path(tempfile.mkdtemp(prefix="audition-", dir=args.output))
    worker = Path(__file__).resolve().parents[1] / "providers/tts-qwen/worker.py"
    text = args.script.read_text().strip()
    results, files = [], []
    for label, model in [("1.7B BF16", args.large), ("0.6B 8-bit", args.small)]:
        revision = invoke(worker, dict(action="digest", model=str(model)))["revision"]
        folder = Path(tempfile.mkdtemp(dir=root))
        start = time.monotonic()
        result = invoke(worker, dict(action="tts", model=str(model), revision=revision,
                                     speaker=args.speaker, text=text, output=str(folder)))
        results.append(dict(label=label, revision=revision, settings=result["effectiveSettings"],
                            wallIncludingLoadAndHash=time.monotonic()-start,
                            samples=result["samples"], sampleRate=result["sampleRate"]))
        files.append((label, Path(result["wav"])))
    files.append(("alternative", args.alternative))
    secrets.SystemRandom().shuffle(files)
    key = {}
    for i, (label, source) in enumerate(files):
        name = f"sample-{chr(65+i)}.wav"
        shutil.copyfile(source, root / name)
        key[name] = label
    (root / "reviewer-key.json").write_text(json.dumps(key, indent=2))
    (root / "benchmark.json").write_text(json.dumps(dict(schemaVersion=1, platform=platform.platform(),
        reportedHardware=dict(chip=args.chip, unifiedMemoryGB=args.memory_gb),
        scriptSha256=hashlib.sha256(text.encode()).hexdigest(), speaker=args.speaker, results=results), indent=2))
    print(root)

def invoke(worker, request):
    completed = subprocess.run([sys.executable, str(worker)], input=json.dumps(request), text=True,
                               stdout=subprocess.PIPE, check=True, timeout=600)
    return json.loads(completed.stdout)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ["large", "small", "alternative", "script", "output"]:
        parser.add_argument("--"+flag, type=Path, required=True)
    parser.add_argument("--chip", help="Operator-reported chip model")
    parser.add_argument("--memory-gb", type=int, help="Installed unified memory in GB")
    parser.add_argument("--speaker", default="Ryan")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    benchmark(args)
