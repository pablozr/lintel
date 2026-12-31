import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import { SAMPLE_RATE } from '../../../../shared/contracts';
import type { LiveEvent, LiveWord } from '../domain/live-lines';
import type { ModelFile } from './model-files';

const COMMIT = 'c2e03f26442ab2e4b9e14c3919a85eede2f86d84';
const at = (path: string) => `https://raw.githubusercontent.com/dkaraush/tinyasr/${COMMIT}/${path}`;

const MODEL: ModelFile = {
  file: 'tinyasr-en-es-it-pt.tzf.gz',
  bytes: 32_201_841,
  sha256: '7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20',
  url: at('models/en-es-it-pt.tzf.gz'),
};
const VAD: ModelFile = {
  file: 'tinyasr-silero_vad.onnx.gz',
  bytes: 1_936_861,
  sha256: '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13',
  url: at('models/silero_vad.onnx.gz'),
};
const ENGINE: ModelFile = {
  file: 'tinyasr-relaxed.wasm',
  bytes: 881_201,
  sha256: '02f5b68c069a71596817992adfdfeb1657e979b39fdb9463c48ecbef7acf1e1d',
  url: at('web/tinyasr-relaxed.wasm'),
};
/** O motor em WebAssembly, e não o binário: o Smart App Control do Windows barra executável sem assinatura. */
export const TINYASR_FILES: readonly ModelFile[] = [MODEL, VAD, ENGINE];

const LANGUAGE = 'pt';
/** Abaixo disso, o motor só desconfia que a frase acabou. */
const END_OF_UTTERANCE = 0.5;
const ERROR_BYTES = 512;

interface Exports {
  memory: { buffer: ArrayBuffer };
  tinyasr_alloc(bytes: number): number;
  tinyasr_dealloc(pointer: number, bytes: number): void;
  tinyasr_load(model: number, modelBytes: number, vad: number, vadBytes: number, error: number, errorBytes: number): number;
  tinyasr_clock(): number;
  tinyasr_session_new(model: number, language: number, clock: number, beam: number, options: number, error: number, errorBytes: number): number;
  tinyasr_session_push(session: number, samples: number, count: number): number;
}

type EngineEvent =
  | { type: 'commit'; words: LiveWord[] }
  | { type: 'partial'; open: LiveWord[]; tail: LiveWord[] }
  | { type: 'eou'; at: number; p: number }
  | { type: 'replace' };

/** Ouve uma trilha em ordem, e devolve o que mudou a cada pedaço. */
export interface TinyAsrSession {
  push(pcm: Int16Array): LiveEvent[];
}

/** Carrega o modelo uma vez e devolve quem abre as sessões, uma por trilha. O motor é síncrono. */
export async function loadTinyAsr(dir: string): Promise<() => TinyAsrSession> {
  const unpack = async (file: ModelFile) => promisify(gunzip)(await readFile(join(dir, file.file)));
  const [wasm, model, vad] = await Promise.all([readFile(join(dir, ENGINE.file)), unpack(MODEL), unpack(VAD)]);
  const { instance } = await WebAssembly.instantiate(wasm, { env: { now: () => performance.now() / 1000 } });
  const engine = instance.exports as unknown as Exports;

  // A memória muda de lugar quando cresce: a vista é refeita a cada uso.
  const bytes = () => new Uint8Array(engine.memory.buffer);
  const put = (data: Uint8Array): [pointer: number, length: number] => {
    const pointer = engine.tinyasr_alloc(data.length);
    bytes().set(data, pointer);
    return [pointer, data.length];
  };
  const text = (pointer: number) => {
    if (!pointer) return '';
    const memory = bytes();
    return Buffer.from(memory.subarray(pointer, memory.indexOf(0, pointer))).toString('utf8');
  };

  const error = put(new Uint8Array(ERROR_BYTES))[0];
  const modelAt = put(model);
  const vadAt = put(vad);
  const loaded = engine.tinyasr_load(...modelAt, ...vadAt, error, ERROR_BYTES);
  if (!loaded) throw new Error(text(error) || 'o modelo não carregou');
  engine.tinyasr_dealloc(...modelAt);
  engine.tinyasr_dealloc(...vadAt);
  const language = put(Buffer.from(`${LANGUAGE}\0`))[0];

  return () => {
    const session = engine.tinyasr_session_new(loaded, language, engine.tinyasr_clock(), 1, 0, error, ERROR_BYTES);
    if (!session) throw new Error(text(error) || 'a sessão não abriu');
    const buffer = engine.tinyasr_alloc(SAMPLE_RATE * 4);
    return {
      push(pcm) {
        const events: LiveEvent[] = [];
        for (let i = 0; i < pcm.length; i += SAMPLE_RATE) {
          const block = pcm.subarray(i, i + SAMPLE_RATE);
          const samples = new Float32Array(engine.memory.buffer, buffer, block.length);
          for (let k = 0; k < block.length; k++) samples[k] = block[k]! / 32768;
          events.push(...liveEvents(text(engine.tinyasr_session_push(session, buffer, block.length))));
        }
        return events;
      },
    };
  };
}

/** `replace` só vem com o modelo de pontuação à parte, que o app não carrega. */
export function liveEvents(json: string): LiveEvent[] {
  return (JSON.parse(json || '[]') as EngineEvent[]).flatMap((event): LiveEvent[] => {
    if (event.type === 'commit') return [{ type: 'firmes', words: event.words }];
    if (event.type === 'partial') return [{ type: 'provisorias', words: [...event.open, ...event.tail] }];
    if (event.type === 'eou' && event.p >= END_OF_UTTERANCE) return [{ type: 'fim', at: event.at }];
    return [];
  });
}
