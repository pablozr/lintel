import { expect, it, vi } from 'vitest';
import { tokenWords } from '../domain/chunks';
import { readVocabulary } from './onnx-parakeet';

vi.mock('onnxruntime-node', () => ({}));

it('o sinal que o modelo não sabe escrever não aparece no texto', () => {
  const vocabulary = readVocabulary('<unk> 0\n▁terra 1\n▁por 2\n▁ 3\n');
  const tokens = [1, 3, 0, 2].map((id) => vocabulary[id]!);
  const words = tokenWords({ tokens, timestamps: [0, 0.1, 0.2, 0.3] }, 0);
  expect(words.map((word) => word.text)).toEqual([' terra', ' por']);
});
