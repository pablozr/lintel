import { expect, it } from 'vitest';
import { splitModel, withFixedInputs, withMaskedConvolutions } from './onnx-edit';

// Mensagens protobuf pequenas, montadas à mão: tamanhos abaixo de 128 cabem em um byte.
const bytes = (number: number, body: Uint8Array | string) => {
  const content = Buffer.from(body);
  return Buffer.concat([Buffer.from(content.length < 128 ? [number * 8 + 2, content.length] : [number * 8 + 2, (content.length & 127) | 128, content.length >> 7]), content]);
};
const int = (number: number, value: number) => Buffer.from([number * 8, value]);
const join = (...parts: Uint8Array[]) => Buffer.concat(parts);

const freeInput = (name: string) => bytes(11, join(bytes(1, name), bytes(2, bytes(1, join(int(1, 1), bytes(2, join(bytes(1, bytes(2, 'N')), bytes(1, bytes(2, 'T')))))))));
const fixedInput = (name: string, dims: Uint8Array[]) => bytes(11, join(bytes(1, name), bytes(2, bytes(1, join(int(1, 1), bytes(2, join(...dims.map((d) => bytes(1, d)))))))));

it('escreve o tamanho da entrada pedida, tira os formatos antigos e não mexe no resto', () => {
  const model = join(int(1, 8), bytes(7, join(freeInput('audio'), freeInput('outra'), bytes(13, 'formato antigo'))));
  const expected = join(int(1, 8), bytes(7, join(fixedInput('audio', [int(1, 4), Buffer.from([8, 0x86, 0x08])]), freeInput('outra'))));
  expect(Buffer.from(withFixedInputs(model, { audio: [4, 1_030] })).equals(expected)).toBe(true);
});

it('recusa um modelo sem a entrada ou cortado no meio', () => {
  const model = bytes(7, freeInput('audio'));
  expect(() => withFixedInputs(model, { length: [4] })).toThrow('não tem a entrada length');
  expect(() => withFixedInputs(model.subarray(0, -3), { audio: [4] })).toThrow('truncado');
});

it('zera o preenchimento antes de cada convolução larga, e só dela', () => {
  const conv = (input: string, output: string, width: number) =>
    bytes(1, join(bytes(1, input), bytes(1, 'pesos'), bytes(2, output), bytes(4, 'Conv'), bytes(5, join(bytes(1, 'kernel_shape'), int(8, width)))));
  const valid = bytes(1, join(bytes(1, 'fala'), bytes(2, 'vale'), bytes(3, '/encoder/encoder/encoder.0/mconv.3/Not_1'), bytes(4, 'Not')));
  const model = bytes(7, join(valid, conv('x', 'y', 7), conv('y', 'z', 1)));
  const out = Buffer.from(withMaskedConvolutions(model)).toString('latin1');
  expect(out.match(/Where/g)).toHaveLength(1);
  expect(out).toContain('lintel_masked_0');
  expect(out).not.toContain('lintel_masked_1');
  expect(() => withMaskedConvolutions(bytes(7, conv('x', 'y', 7)))).toThrow('camadas esperadas');
});

it('divide o modelo no corte: cada metade só com os seus nós e pesos, e o que é das duas nas duas', () => {
  const node = (output: string, ...inputs: string[]) => bytes(1, join(...inputs.map((input) => bytes(1, input)), bytes(2, output), bytes(4, 'Op')));
  const weight = (name: string) => bytes(5, bytes(8, name));
  const model = bytes(7, join(
    node('mascara', 'tamanho'), node('meio', 'audio', 'mascara', 'peso_a'), node('saida', 'meio', 'mascara', 'peso_b'),
    weight('peso_a'), weight('peso_b'), freeInput('audio'), freeInput('tamanho'), bytes(12, bytes(1, 'saida')),
  ));
  const [first, second] = splitModel(model, { value: 'meio', shape: [1, 2] }).map((half) => Buffer.from(half).toString('latin1'));
  expect(first).toContain('peso_a');
  expect(first).not.toContain('peso_b');
  expect(first).not.toContain('saida');
  expect(second).toContain('peso_b');
  expect(second).not.toContain('peso_a');
  for (const half of [first, second]) expect(half).toMatch(/mascara[^]*lintel_cut|lintel_cut[^]*mascara/);
  expect(() => splitModel(model, { value: 'sumiu', shape: [1] })).toThrow('não tem o valor sumiu');
});
