import argparse
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
MODELS = json.loads((HERE / "models.json").read_text())


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def verify(root, expected):
    if root.is_symlink() or root.is_junction() or not root.is_dir():
        raise ValueError(root)
    actual = {}
    for path in root.rglob("*"):
        if path.is_symlink() or path.is_junction():
            raise ValueError(path)
        if not path.is_dir():
            actual[path.relative_to(root).as_posix()] = digest(path)
    if not expected or actual != expected:
        raise ValueError(f"Unexpected files or hashes in {root}")


def check_pack(manifest):
    files = json.loads(manifest.read_text(encoding="utf-8-sig"))
    required = {
        "voicebridge.node",
        "asrbridge.node",
        "encoder-mm.onnx",
        "masked.onnx",
        "half-weights.bin",
        "node_modules/sherpa-onnx-node/package.json",
    }
    base = "node_modules/sherpa-onnx-win-x64/"
    required.update(
        base + file
        for file in (
            "sherpa-onnx.node",
            "sherpa-onnx-c-api.dll",
            "onnxruntime.dll",
            "onnxruntime_providers_cuda.dll",
            "onnxruntime_providers_shared.dll",
        )
    )
    if not required.issubset(files):
        raise ValueError("Incomplete GPU manifest")
    verify(Path("pack"), files)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["cpu", "gpu"])
    parser.add_argument("--trusted-manifest", type=Path)
    parser.add_argument("--vocabulario", help="Termos separados por vírgulas. Força CPU.")
    args = parser.parse_args()
    # Decide antes de ler o manifesto, alterar PATH ou iniciar o Electron.
    gpu = args.mode == "gpu" and not args.vocabulario
    if gpu and not args.trusted_manifest:
        parser.error("GPU requires --trusted-manifest")
    verify(Path("models"), MODELS)
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Node missing")
    env = {
        k: v
        for k, v in os.environ.items()
        if k.upper()
        in {
            "SYSTEMROOT",
            "WINDIR",
            "TEMP",
            "TMP",
            "USERPROFILE",
            "LOCALAPPDATA",
            "APPDATA",
            "COMSPEC",
            "PROGRAMFILES",
            "PROCESSOR_ARCHITECTURE",
            "NUMBER_OF_PROCESSORS",
        }
    }
    system = Path(env["SYSTEMROOT"])
    paths = [system / "System32", system]
    if gpu:
        check_pack(args.trusted_manifest)
        paths.append(Path("pack/cuda").resolve())
        env.update(LEAD="1", LINTEL_PARALLEL_FEATURES="1", LINTEL_PAD_FRAMES="1000")
    provider = "cuda" if gpu else "cpu"
    env.update(
        PATH=os.pathsep.join(map(str, paths)),
        GPU10WH=str(int(gpu)),
        BENCH_NORMAL="1",
        NVIDIA_TF32_OVERRIDE="0",
        SECOND=provider,
        LINTEL_EMBED_PROVIDER=provider,
        LINTEL_SEG_PROVIDER=provider,
        ASR_PROVIDER=provider,
        SHIFT="0.3" if gpu else "0.1",
        ASR_BATCH="4" if gpu else "1",
        LINTEL_SEGMENT_BATCH="64" if gpu else "1",
        LINTEL_EMBED_BATCH="8" if gpu else "1",
    )
    fixture = (
        Path(env["LOCALAPPDATA"])
        / "lintel-bench-audio/reunioes/presencial-3p/presencial-3p"
    )
    meeting = "2026-01-05-1000"
    with tempfile.TemporaryDirectory() as tmp:
        report = Path(tmp) / "result.json"
        trace = Path(tmp) / "run.trace"
        env["LINTEL_TRACE"] = str(trace)
        subprocess.run(
            [
                node,
                "scripts/bench-pipeline.mjs",
                fixture,
                meeting,
                *(["--vocabulario", args.vocabulario] if args.vocabulario else []),
                "--modelos",
                Path("models").resolve(),
                "--threads",
                "3/2",
                "--verdade",
                fixture / "reunioes" / meeting / "verdade.json",
                "--saida",
                report,
            ],
            env=env,
            check=True,
            stdout=subprocess.DEVNULL,
        )
        result = json.loads(report.read_text("utf8"))
        if gpu and any(
            word in trace.read_text("utf8", errors="replace").lower()
            for word in ("fallback", "failed")
        ):
            raise RuntimeError("GPU trace flagged, discard trial")
        cold = result["beforePool"]
        print(
            json.dumps(
                {
                    "provider": provider,
                    "coldMs": cold["totalMs"],
                    "warmMs": result["totalMs"],
                    "equal": cold["equal"],
                    "wer": result["quality"]["wer"]["mic"]["wer"],
                    "der": result["quality"]["der"]["mic"]["der"],
                }
            )
        )


if __name__ == "__main__":
    main()
