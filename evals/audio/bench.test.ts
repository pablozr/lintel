import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, win32 } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { cacheExterno } from './cache';

const script = '../../scripts/bench-pipeline.mjs';
const helper = './electron.mjs';
const { prepareMeeting, transcriptPath, trackOf, measureFixedCosts } = await import(script);
const { withWorkspace } = await import(helper);

describe('benchmark de áudio', () => {
  it('aceita outra unidade e distingue .. de um prefixo de pasta', () => {
    for (const caminho of ['C:/repo', 'C:/repo/..cache', 'c:/REPO/cache']) expect(cacheExterno('C:/repo', caminho, win32)).toBe(false);
    for (const caminho of ['C:/cache', 'D:/cache']) expect(cacheExterno('C:/repo', caminho, win32)).toBe(true);
  });

  it('separa a transcrição do relatório e identifica a trilha pelo arquivo', () => {
    for (const nome of ['teste', 'teste.json', 'teste.JSON']) expect(transcriptPath(nome)).toBe('teste.transcricao.json');
    expect(trackOf(join('sistema', 'mic-sem-eco.wav'))).toBe('mic');
    expect(trackOf(join('teste', 'sistema.wav'))).toBe('sistema');
  });

  it('isola rodadas simultâneas, preserva a reunião e retoma o WAV limpo', async () => {
    const pastas: string[] = [];
    await withWorkspace(async (work: string, origem: string) => {
      const dir = join(origem, 'reunioes', 'r');
      mkdirSync(dir, { recursive: true });
      const meta = 'id: r\nstartedAt: hoje\nspeakers: { sistema: 2 }\nheadphones: true\n';
      writeFileSync(join(dir, 'meta.yaml'), meta);
      const arquivos = ['mic.wav', 'mic-sem-eco.wav', 'transcricao.json', 'transcricao.md', 'correcoes.json'];
      for (const arquivo of arquivos) writeFileSync(join(dir, arquivo), arquivo);
      const salvo = join(origem, 'resultado.json');
      writeFileSync(salvo, JSON.stringify({ meeting: 'r', checkpoint: { echo: true, windows: [{ track: 'mic' }], words: [[]] } }));
      await withWorkspace(async (outro: string, copia: string) => {
        expect(outro).not.toBe(work);
        expect(copia).not.toBe(origem);
        pastas.push(work, origem, outro, copia);
        const config = { sourceProject: origem, projectDir: copia, meetingId: 'r', speakers: 'mic=3', speakersOnly: salvo };
        expect(() => prepareMeeting({ ...config, meetingId: '..' })).toThrow();
        expect(() => prepareMeeting({ ...config, out: join(dir, 'transcricao.json') })).toThrow();
        const destino = prepareMeeting(config);
        expect(parse(readFileSync(join(destino, 'meta.yaml'), 'utf8'))).toMatchObject({ speakers: { sistema: 2, mic: 3 }, headphones: true });
        expect(readFileSync(join(destino, 'mic-sem-eco.wav'), 'utf8')).toBe('mic-sem-eco.wav');
        expect(existsSync(join(destino, 'transcricao.json'))).toBe(false);
        expect(existsSync(join(destino, 'correcoes.json'))).toBe(false);
        const semEco = { ...config, noEcho: true, projectDir: join(copia, 'sem') };
        expect(existsSync(join(prepareMeeting(semEco), 'mic-sem-eco.wav'))).toBe(false);
        expect(semEco).toMatchObject({ checkpoint: { echo: false } });
      });
      expect(readFileSync(join(dir, 'meta.yaml'), 'utf8')).toBe(meta);
      for (const arquivo of arquivos) expect(readFileSync(join(dir, arquivo), 'utf8')).toBe(arquivo);
    });
    expect(pastas.filter((p) => existsSync(p))).toEqual([]);
  });

  it.each([{ windows: [] }, { windows: [{ track: 'mic' }] }])('mede o processo sem chamar o Whisper com Parakeet ou silêncio (%j)', async ({ windows }) => {
    const fork = () => {
      const events = new EventEmitter();
      const child = Object.assign(events, { postMessage: () => events.emit('message'), kill: () => {} });
      queueMicrotask(() => child.emit('spawn'));
      return child;
    };
    const detalhe = await measureFixedCosts({ model: 'parakeet', workerDir: '.' }, { fork }, { windows }, '.', { WHISPER_MODELS: {} });
    expect(detalhe.utilityRoundTripMs).toBeGreaterThanOrEqual(0);
    expect(detalhe.whisper).toBeUndefined();
  });
});
