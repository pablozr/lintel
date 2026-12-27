import process from 'node:process';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import { distancia } from '../audio/metricas.ts';

// Alinha cada hipótese ao mesmo eixo. Uma lacuna pode representar uma
// palavra ausente ou várias inserções consecutivas antes da próxima palavra.
function align(anchor, other) {
  const cost = Array.from({ length: anchor.length + 1 }, () => new Uint16Array(other.length + 1));
  for (let j = 0; j <= other.length; j++) cost[0][j] = j;
  for (let i = 1; i <= anchor.length; i++) {
    cost[i][0] = i;
    for (let j = 1; j <= other.length; j++) {
      const mismatch = Number(anchor[i - 1] !== other[j - 1]);
      cost[i][j] = Math.min(cost[i - 1][j - 1] + mismatch, cost[i - 1][j] + 1, cost[i][j - 1] + 1);
    }
  }
  const words = Array(anchor.length).fill(null);
  const gaps = Array.from({ length: anchor.length + 1 }, () => []);
  let i = anchor.length;
  let j = other.length;
  while (i || j) {
    const mismatch = Number(anchor[i - 1] !== other[j - 1]);
    if (i && j && cost[i][j] === cost[i - 1][j - 1] + mismatch) {
      words[--i] = other[--j];
    } else if (i && cost[i][j] === cost[i - 1][j] + 1) {
      i--;
    } else {
      gaps[i].push(other[--j]);
    }
  }
  for (const gap of gaps) gap.reverse();
  return { words, gaps };
}

export function vote(anchor, second, third) {
  const a = align(anchor, second);
  const b = align(anchor, third);
  const result = [];
  for (let i = 0; i <= anchor.length; i++) {
    // Só inserir quando as duas sequências extras coincidem por inteiro.
    const extra = a.gaps[i];
    if (extra.length === b.gaps[i].length && extra.every((word, j) => word === b.gaps[i][j])) {
      result.push(...extra);
    }
    const word = a.words[i] === b.words[i] ? a.words[i] : anchor[i];
    if (word) result.push(word);
  }
  return result;
}

// Limite inferior otimista. Permite até repetir e reordenar palavras do trecho.
// A referência só entra na avaliação, nunca na votação.
export function missingWords(ref, hypotheses) {
  const available = new Set(hypotheses.flat());
  return ref.filter(word => !available.has(word)).length;
}

if (import.meta.main) {
  const clips = JSON.parse(await readFile(process.argv[2], 'utf8'));
  const scores = clips.map(({ ref, plainCPU, alignGPU, turbo, pt }) => {
    for (const tokens of [ref, plainCPU, alignGPU, turbo, pt]) {
      if (!Array.isArray(tokens) || tokens.length > 2000 ||
          tokens.some(t => typeof t !== 'string' || !t)) throw new Error('Trecho inválido');
    }
    if (!ref.length) throw new Error('Referência vazia');
    const consensus = vote(turbo, alignGPU, pt);
    const errors = tokens => distancia(ref, tokens);
    return { words: ref.length, cpu: errors(plainCPU), gpu: errors(alignGPU),
      turbo: errors(turbo), pt: errors(pt), consensus: errors(consensus), missing: missingWords(ref, [plainCPU, alignGPU, turbo, pt]) };
  });
  console.log(JSON.stringify(scores));
}
