// Prepara um modelo ONNX baixado para a placa de vídeo, sem depender de biblioteca de protobuf: fixa o
// tamanho das entradas e ensina o TitaNet a ignorar o preenchimento de um lote.
//
// O DirectML compila o grafo ao abrir. Com as dimensões livres, o ONNX Runtime refaz o plano de memória
// a cada formato novo (8,6 s no Parakeet), e o `freeDimensionOverrides` não resolve: ele só alcança
// dimensões com nome conhecido. Com o tamanho escrito no arquivo, o plano sai pronto.

// Os campos do onnx.proto que interessam aqui.
const MODEL_GRAPH = 7;
const GRAPH_NODE = 1;
const GRAPH_INITIALIZER = 5;
const GRAPH_INPUT = 11;
const GRAPH_OUTPUT = 12;
const GRAPH_VALUE_INFO = 13;
const VALUE_NAME = 1;
const VALUE_TYPE = 2;
const TYPE_TENSOR = 1;
const TENSOR_SHAPE = 2;
const DIMENSION_VALUE = 1;
const NODE_INPUT = 1;
const NODE_OUTPUT = 2;
const NODE_NAME = 3;
const NODE_OPERATION = 4;
const NODE_ATTRIBUTE = 5;
const ATTRIBUTE_NAME = 1;
const ATTRIBUTE_INT = 3;
const ATTRIBUTE_INTS = 8;
const ATTRIBUTE_TYPE = 20;
const INT_ATTRIBUTE = 2;
const TENSOR_ELEMENT = 1;
const TENSOR_TYPE = 2;
const TENSOR_NAME = 8;
const TENSOR_RAW = 9;
const FLOAT32 = 1;
const FLOAT16 = 10;

const VARINT = 0;
const FIXED64 = 1;
const BYTES = 2;
const FIXED32 = 5;

interface Field {
  number: number;
  wire: number;
  /** O campo inteiro, com a etiqueta. */
  raw: Uint8Array;
  /** Só o conteúdo, quando o campo é uma sequência de bytes. */
  body: Uint8Array;
}

function readVarint(bytes: Uint8Array, at: number): [value: number, next: number] {
  let value = 0;
  for (let scale = 1; ; scale *= 128) {
    const byte = bytes[at++];
    if (byte === undefined) throw new Error('Modelo ONNX truncado.');
    value += (byte & 0x7f) * scale;
    if (byte < 0x80) return [value, at];
  }
}

function varint(value: number): number[] {
  const out: number[] = [];
  for (; value >= 128; value = Math.floor(value / 128)) out.push((value % 128) | 0x80);
  return [...out, value];
}

function* fieldsOf(message: Uint8Array): Generator<Field> {
  for (let at = 0; at < message.length; ) {
    const start = at;
    let tag: number;
    [tag, at] = readVarint(message, at);
    const wire = tag & 7;
    let bodyStart = at;
    if (wire === VARINT) [, at] = readVarint(message, at);
    else if (wire === FIXED64) at += 8;
    else if (wire === FIXED32) at += 4;
    else if (wire === BYTES) {
      let length: number;
      [length, bodyStart] = readVarint(message, at);
      at = bodyStart + length;
    } else throw new Error(`Modelo ONNX com um campo desconhecido (${wire}).`);
    if (at > message.length) throw new Error('Modelo ONNX truncado.');
    yield { number: tag >>> 3, wire, raw: message.subarray(start, at), body: message.subarray(bodyStart, at) };
  }
}

const textOf = (field: Field | undefined) => (field ? Buffer.from(field.body).toString('utf8') : '');
const textField = (number: number, text: string) => bytesField(number, Buffer.from(text));
const numberField = (number: number, value: number) => Uint8Array.from([...varint(number * 8 + VARINT), ...varint(value)]);
const bytesField = (number: number, body: Uint8Array): Uint8Array[] => [Uint8Array.from([...varint(number * 8 + BYTES), ...varint(body.length)]), body];

/** Copia a mensagem trocando os campos `number` pelo que `change` devolver. `null` tira o campo. */
function rewrite(message: Uint8Array, number: number, change: (body: Uint8Array) => Uint8Array | null): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const field of fieldsOf(message)) {
    if (field.number !== number || field.wire !== BYTES) {
      parts.push(field.raw);
      continue;
    }
    const body = change(field.body);
    if (body) parts.push(...bytesField(number, body));
  }
  return Buffer.concat(parts);
}

function shapeOf(sizes: readonly number[]): Uint8Array {
  const dimensions = sizes.map((size) => Uint8Array.from([DIMENSION_VALUE * 8 + VARINT, ...varint(size)]));
  return Buffer.concat(dimensions.flatMap((dimension) => bytesField(1, dimension)));
}

/** O mesmo modelo, com cada entrada de `sizes` no tamanho pedido. As outras partes ficam como estão. */
export function withFixedInputs(model: Uint8Array, sizes: Readonly<Record<string, readonly number[]>>): Uint8Array {
  const missing = new Set(Object.keys(sizes));
  const fixed = rewrite(model, MODEL_GRAPH, (graph) => {
    // Os formatos intermediários gravados valiam para o tamanho livre: o ONNX Runtime calcula de novo.
    const clean = rewrite(graph, GRAPH_VALUE_INFO, () => null);
    return rewrite(clean, GRAPH_INPUT, (input) => {
      const name = textOf([...fieldsOf(input)].find((field) => field.number === VALUE_NAME));
      const wanted = sizes[name];
      if (!wanted) return input;
      missing.delete(name);
      return rewrite(input, VALUE_TYPE, (type) => rewrite(type, TYPE_TENSOR, (tensor) => rewrite(tensor, TENSOR_SHAPE, () => shapeOf(wanted))));
    });
  });
  if (missing.size) throw new Error(`O modelo não tem a entrada ${[...missing].join(', ')}.`);
  return fixed;
}

/** O valor que passa de uma metade para a outra: sai da primeira e entra na segunda. */
export const CUT_VALUE = 'lintel_cut';

/**
 * Divide um modelo em FP16 em dois, no valor `cut.value`. A segunda metade recebe esse valor em
 * `CUT_VALUE` e as mesmas entradas do modelo inteiro. O que as duas usam, como as máscaras, fica nas
 * duas. O valor viaja em FP32, porque o `onnxruntime-node` não devolve FP16; a conversão não perde nada.
 */
export function splitModel(model: Uint8Array, cut: { value: string; shape: readonly number[] }): [first: Uint8Array, second: Uint8Array] {
  const half = (change: (graph: Uint8Array) => Uint8Array) => rewrite(model, MODEL_GRAPH, change);
  const cutInfo = valueInfo(CUT_VALUE, cut.shape);
  const first = half((graph) => {
    const kept = rewrite(onlyNeeded(graph, [cut.value]), GRAPH_OUTPUT, () => null);
    const cast = bytesField(GRAPH_NODE, castNode(cut.value, CUT_VALUE, FLOAT32));
    return Buffer.concat([kept, ...cast, ...bytesField(GRAPH_OUTPUT, cutInfo)]);
  });
  const second = half((graph) => {
    const outputs = [...fieldsOf(graph)].filter((field) => field.number === GRAPH_OUTPUT).map((output) => nameIn(output, VALUE_NAME));
    // Os nós vêm na ordem em que rodam: a conversão precisa ser o primeiro.
    const cast = bytesField(GRAPH_NODE, castNode(CUT_VALUE, cut.value, FLOAT16));
    return Buffer.concat([...cast, onlyNeeded(graph, outputs, cut.value), ...bytesField(GRAPH_INPUT, cutInfo)]);
  });
  return [first, second];
}

const nameIn = (message: Field, number: number) => textOf([...fieldsOf(message.body)].find((field) => field.number === number));

/** Só os nós e os pesos de que `outputs` depende. A busca para em `given`, que já vem pronto de fora. */
function onlyNeeded(graph: Uint8Array, outputs: readonly string[], given?: string): Uint8Array {
  const fields = [...fieldsOf(graph)];
  const nodes = fields
    .filter((field) => field.number === GRAPH_NODE)
    .map((field) => {
      const parts = [...fieldsOf(field.body)];
      const names = (number: number) => parts.filter((part) => part.number === number).map(textOf);
      return { field, inputs: names(NODE_INPUT), outputs: names(NODE_OUTPUT) };
    });
  const producers = new Map(nodes.flatMap((node) => node.outputs.map((output) => [output, node] as const)));
  for (const output of outputs) if (!producers.has(output)) throw new Error(`O modelo não tem o valor ${output}.`);

  const values = new Set<string>();
  const kept = new Set<Field>();
  for (const waiting = [...outputs]; waiting.length; ) {
    const value = waiting.pop()!;
    if (values.has(value)) continue;
    values.add(value);
    const producer = value === given ? undefined : producers.get(value);
    if (!producer) continue;
    kept.add(producer.field);
    waiting.push(...producer.inputs);
  }
  const needed = (field: Field) => {
    if (field.number === GRAPH_NODE) return kept.has(field);
    return field.number !== GRAPH_INITIALIZER || values.has(nameIn(field, TENSOR_NAME));
  };
  return Buffer.concat(fields.filter(needed).map((field) => field.raw));
}

function castNode(input: string, output: string, type: number): Uint8Array {
  const attribute = [...textField(ATTRIBUTE_NAME, 'to'), numberField(ATTRIBUTE_INT, type), numberField(ATTRIBUTE_TYPE, INT_ATTRIBUTE)];
  return Buffer.concat([
    ...textField(NODE_INPUT, input),
    ...textField(NODE_OUTPUT, output),
    ...textField(NODE_OPERATION, 'Cast'),
    ...bytesField(NODE_ATTRIBUTE, Buffer.concat(attribute)),
  ]);
}

function valueInfo(name: string, shape: readonly number[]): Uint8Array {
  const tensor = Buffer.concat([numberField(TENSOR_ELEMENT, FLOAT32), ...bytesField(TENSOR_SHAPE, shapeOf(shape))]);
  return Buffer.concat([...textField(VALUE_NAME, name), ...bytesField(VALUE_TYPE, Buffer.concat(bytesField(TYPE_TENSOR, tensor)))]);
}

/** O nó que diz quais quadros são fala e quais são preenchimento, no TitaNet do sherpa-onnx. */
const VALID_FRAMES = '/encoder/encoder/encoder.0/mconv.3/Not_1';
const SILENT_FRAME = 'lintel_silent_frame';

/**
 * O TitaNet exportado só usa o comprimento em parte da rede: num lote com vozes de tamanhos diferentes,
 * o preenchimento das curtas vaza pelas convoluções e muda a voz. Zerar o preenchimento antes de cada
 * convolução larga devolve o embedding que a voz teria sozinha.
 */
export function withMaskedConvolutions(titanet: Uint8Array): Uint8Array {
  let masked = 0;
  const out = rewrite(titanet, MODEL_GRAPH, (graph) => {
    const parts: Uint8Array[] = [];
    let valid: string | null = null;
    for (const field of fieldsOf(graph)) {
      const node = field.number === GRAPH_NODE ? [...fieldsOf(field.body)] : [];
      const named = (number: number) => textOf(node.find((f) => f.number === number));
      if (named(NODE_NAME) === VALID_FRAMES) valid = named(NODE_OUTPUT);
      if (valid === null || named(NODE_OPERATION) !== 'Conv' || !isWide(node)) {
        parts.push(field.raw);
        continue;
      }
      const clean = `lintel_masked_${masked++}`;
      const where = [
        ...[valid, named(NODE_INPUT), SILENT_FRAME].flatMap((input) => textField(NODE_INPUT, input)),
        ...textField(NODE_OUTPUT, clean),
        ...textField(NODE_OPERATION, 'Where'),
      ];
      let first = true;
      const convolution = rewrite(field.body, NODE_INPUT, (input) => {
        if (!first) return input;
        first = false;
        return Buffer.from(clean);
      });
      parts.push(...bytesField(GRAPH_NODE, Buffer.concat(where)), ...bytesField(GRAPH_NODE, convolution));
    }
    const zero = [Uint8Array.from([TENSOR_TYPE * 8 + VARINT, FLOAT32]), ...textField(TENSOR_NAME, SILENT_FRAME), ...bytesField(TENSOR_RAW, new Uint8Array(4))];
    return Buffer.concat([...parts, ...bytesField(GRAPH_INITIALIZER, Buffer.concat(zero))]);
  });
  if (!masked) throw new Error('Este TitaNet não tem as camadas esperadas.');
  return out;
}

/** Uma convolução de largura 1 olha um quadro só: o preenchimento não vaza por ela. */
function isWide(node: readonly Field[]): boolean {
  const attributes = node.filter((field) => field.number === NODE_ATTRIBUTE).map((field) => [...fieldsOf(field.body)]);
  const kernel = attributes.find((fields) => textOf(fields.find((f) => f.number === ATTRIBUTE_NAME)) === 'kernel_shape');
  const sizes = kernel?.find((field) => field.number === ATTRIBUTE_INTS);
  if (!sizes) return false;
  // `ints` pode vir um campo por número (a etiqueta e o valor) ou todos num campo só.
  const [width] = sizes.wire === BYTES ? readVarint(sizes.body, 0) : readVarint(sizes.raw, 1);
  return width > 1;
}
