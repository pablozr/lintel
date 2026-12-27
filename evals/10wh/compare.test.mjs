import assert from 'node:assert/strict';
import test from 'node:test';
import { compare } from './compare.mjs';

const clip = {
  ref: ['um', 'dois'], plainCPU: ['um'], alignGPU: ['um'], turbo: ['um'], pt: [],
};
const run = { ref: 'Um, dois.', text: 'um dois' };

test('confere as referências antes de pontuar', () => {
  assert.throws(() => compare(clip, run, { ...run, ref: 'dois um' }), /Referências diferentes/);
});

test('compara votos sem colocar a referência na votação', () => {
  assert.deepEqual(compare(clip, run, run), {
    words: 2, cpu: 1, turbo: 1, v2: 0, v3: 0, whisper: 0, mixed: 1, missing: 0,
  });
  const silent = { ...run, text: '' };
  assert.equal(compare(clip, silent, silent).missing, 1);
  assert.equal(compare(clip, silent, silent).whisper, 2);
});
