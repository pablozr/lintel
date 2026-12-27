import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { distancia, normalizar } from '../audio/metricas.ts';
import { missingWords, vote } from './consensus.mjs';

// A referência serve só para pontuar e conferir a identidade de cada trecho.
export function compare(clip, v2, v3) {
  const { ref, plainCPU, alignGPU, turbo, pt } = clip;
  for (const words of [ref, plainCPU, alignGPU, turbo, pt]) {
    if (!Array.isArray(words) || words.length > 2000 ||
        words.some(word => typeof word !== 'string' || !word)) throw new Error('Trecho inválido');
  }
  if (!ref.length) throw new Error('Referência vazia');
  function hypothesis(run) {
    const reference = normalizar(run.ref);
    if (reference.length !== ref.length || reference.some((word, i) => word !== ref[i])) {
      throw new Error('Referências diferentes');
    }
    const words = normalizar(run.text);
    if (words.length > 2000) throw new Error('Trecho longo demais');
    return words;
  }
  const second = hypothesis(v2);
  const third = hypothesis(v3);
  const whisper = vote(turbo, second, third);
  const mixed = vote(turbo, alignGPU, third);
  return {
    words: ref.length,
    cpu: distancia(ref, plainCPU),
    turbo: distancia(ref, turbo),
    v2: distancia(ref, second),
    v3: distancia(ref, third),
    whisper: distancia(ref, whisper),
    mixed: distancia(ref, mixed),
    missing: missingWords(ref, [plainCPU, alignGPU, turbo, pt, second, third]),
  };
}

if (import.meta.main) {
  const load = async path => JSON.parse(await readFile(path, 'utf8'));
  const clips = await load(process.argv[2]);
  if (!Array.isArray(clips) || !clips.length) throw new Error('Amostra vazia');
  const scores = [];
  for (const [i, clip] of clips.entries()) {
    const v2 = await load('v2' + (i + 1) + '.json');
    const v3 = await load('large' + (i + 1) + '.json');
    scores.push(compare(clip, v2, v3));
  }
  process.stdout.write(JSON.stringify(scores) + '\n');
}
