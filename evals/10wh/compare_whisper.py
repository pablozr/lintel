"""Compara dois modelos locais sem salvar fala ou referências no relatório."""

import argparse
import json
from pathlib import Path
import subprocess
from multiprocessing import get_context
import tempfile
import wave

import numpy as np

RANGES = [(0, 94), (94, 250), (250, 400), (400, 650), (650, 800), (800, 1000)]
RATE = 16000


def chunks(samples):
    # Procura o menor nível de energia entre 18 e 28 segundos.
    while len(samples) > 28 * RATE:
        start = 18 * RATE
        frames = samples[start : 28 * RATE].reshape(-1, 1600)
        quietest = np.mean(frames ** 2, axis=1).argmin()
        cut = start + int(quietest) * 1600 + 800
        yield samples[:cut]
        samples = samples[cut:]
    yield samples


def decode(model_path, meeting, output, prefix):
    from faster_whisper import WhisperModel

    model = WhisperModel(str(model_path.resolve(strict=True)), device="cuda",
                         compute_type="float16", local_files_only=True)
    truth = json.loads((meeting / "verdade.json").read_bytes())
    with wave.open(str(meeting / "sistema.wav")) as audio:
        if (audio.getframerate(), audio.getnchannels(), audio.getsampwidth()) != (RATE, 1, 2):
            raise ValueError("A trilha precisa ser PCM mono de 16 bits a 16 kHz")
        for index, (lo, hi) in enumerate(RANGES, 1):
            rows = [row for row in truth if row[1] >= lo and row[2] <= hi]
            if not rows:
                raise ValueError("Grupo sem referência")
            start = max(0, round(rows[0][1] * 1000) - 150) * 16
            end = (round(rows[-1][2] * 1000) + 150) * 16
            audio.setpos(start)
            samples = np.frombuffer(audio.readframes(end - start), "<i2").astype("f") / 32768
            words = []
            for part in chunks(samples):
                segments, _ = model.transcribe(
                    part, language="pt", beam_size=5,
                    condition_on_previous_text=False, temperature=0.0,
                )
                words.extend(segment.text for segment in segments)
            result = {"ref": " ".join(row[3] for row in rows), "text": " ".join(words)}
            (output / f"{prefix}{index}.json").write_text(json.dumps(result), encoding="utf8")


def main():
    parser = argparse.ArgumentParser()
    for name in ("meeting", "clips", "v2", "v3"):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    scorer = Path(__file__).resolve().with_name("compare.mjs")
    # Cada processo libera a memória da GPU antes de carregar o próximo modelo.
    with tempfile.TemporaryDirectory() as tmp:
        context = get_context("spawn")
        for prefix, model in [("v2", args.v2), ("large", args.v3)]:
            worker = context.Process(target=decode, args=(model, args.meeting, Path(tmp), prefix))
            worker.start()
            try:
                worker.join()
                if worker.exitcode != 0:
                    raise RuntimeError(f"Falha na transcrição com {prefix}")
            finally:
                if worker.is_alive():
                    worker.terminate()
                    worker.join()
                worker.close()
        subprocess.run(["node", scorer, args.clips.resolve(strict=True)], cwd=tmp, check=True)


if __name__ == "__main__":
    main()
