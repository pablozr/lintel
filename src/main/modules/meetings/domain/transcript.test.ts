import { describe, expect, it } from 'vitest';
import {
  buildTranscript,
  parseVadOutput,
  parseWhisperJson,
  planWindows,
  readTranscriptJson,
  segmentWords,
  snapWords,
  speakerFor,
  transcriptJson,
  transcriptLine,
  transcriptMarkdown,
  transcriptStatus,
  type Word,
} from './transcript';

const word = (startMs: number, endMs: number, text: string): Word => ({ startMs, endMs, text });

describe('VAD e janelas', () => {
  it('lê a saída do VAD em centésimos de segundo', () => {
    const stdout = 'whisper_vad: ...\nSpeech segment 0: start = 10.00, end = 96.50\nSpeech segment 1: start = 120.00, end = 130.00\n';
    expect(parseVadOutput(stdout)).toEqual([
      { startMs: 100, endMs: 965 },
      { startMs: 1200, endMs: 1300 },
    ]);
  });

  it('junta as falas em janelas cortadas no silêncio, com folga e sem passar do fim', () => {
    const spans = [
      { startMs: 1_000, endMs: 5_000 },
      { startMs: 6_000, endMs: 9_000 },
      { startMs: 12_000, endMs: 19_900 },
    ];
    expect(planWindows('mic', spans, 20_000, 10_000)).toEqual([
      { track: 'mic', startMs: 800, endMs: 9_200, speech: spans.slice(0, 2) },
      { track: 'mic', startMs: 11_800, endMs: 20_000, speech: spans.slice(2) },
    ]);
  });

  it('parte uma fala mais longa que a janela', () => {
    const windows = planWindows('sistema', [{ startMs: 0, endMs: 25_000 }], 25_000, 10_000);
    expect(windows.map((w) => [w.startMs, w.endMs])).toEqual([
      [0, 10_200],
      [9_800, 20_200],
      [19_800, 25_000],
    ]);
  });

  it('sem fala, sem janela: o silêncio não vai para o Whisper', () => {
    expect(planWindows('mic', [], 120_000)).toEqual([]);
  });
});

describe('palavras e falas', () => {
  it('prende na fala as palavras que o Whisper esticou por cima de um silêncio longo', () => {
    // Visto com o small: 20 s de fala, 2 min calados e mais fala, tudo numa janela só.
    const speech = [
      { startMs: 100, endMs: 20_000 },
      { startMs: 140_000, endMs: 153_500 },
    ];
    const words = [
      word(14_480, 18_510, ' volta para a'),
      word(18_510, 79_710, ' agenda.'),
      word(79_710, 140_880, ' Voltando'),
      word(140_880, 141_300, ' depois'),
      // O fim esticado até a fala seguinte não puxa a palavra para lá.
      word(152_000, 160_000, ' fim.'),
    ];
    expect(snapWords(words, speech).map((w) => [w.startMs, w.endMs])).toEqual([
      [14_480, 18_510],
      [18_510, 20_200],
      [139_800, 140_880],
      [140_880, 141_300],
      [152_000, 153_700],
    ]);
    // Com os tempos certos, o silêncio separa as falas.
    const transcript = buildTranscript('small', 'online', [{ track: 'mic', startMs: 0, endMs: 153_700, speech }], [words]);
    expect(transcript.segments.map((s) => [s.startMs, s.text])).toEqual([
      [14_480, 'volta para a agenda.'],
      [139_800, 'Voltando depois'],
      [152_000, 'fim.'],
    ]);
  });

  it('sem as falas do VAD (checkpoint antigo), as palavras ficam como vieram', () => {
    const words = [word(0, 50_000, ' oi')];
    expect(snapWords(words, [])).toEqual(words);
    expect(buildTranscript('small', 'online', [{ track: 'mic', startMs: 0, endMs: 60_000 }], [words]).segments[0]?.endMs).toBe(50_000);
  });

  it('soma o início da janela e descarta vazios e marcas', () => {
    const json = {
      transcription: [
        { offsets: { from: 0, to: 0 }, text: '' },
        { offsets: { from: 100, to: 400 }, text: ' Bom' },
        { offsets: { from: 400, to: 900 }, text: ' dia.' },
        { offsets: { from: 900, to: 2000 }, text: ' [MÚSICA]' },
      ],
    };
    expect(parseWhisperJson(json, 60_000)).toEqual([word(60_100, 60_400, ' Bom'), word(60_400, 60_900, ' dia.')]);
    expect(() => parseWhisperJson({}, 0)).toThrow('não devolveu');
  });

  it('pausa longa e ponto final fecham a fala', () => {
    const words = [
      word(0, 300, ' Bom'),
      word(300, 600, ' dia.'),
      word(700, 900, ' Tudo'),
      word(900, 1200, ' bem'),
      word(3000, 3400, ' certo'),
    ];
    const segments = segmentWords('mic', 'voce', words);
    expect(segments.map((s) => s.text)).toEqual(['Bom dia.', 'Tudo bem', 'certo']);
    expect(segments[1]).toMatchObject({ startMs: 700, endMs: 1200, speaker: 'voce', track: 'mic' });
  });

  it('o falante vem da trilha e do modo', () => {
    expect(speakerFor('online', 'mic')).toBe('voce');
    expect(speakerFor('presencial', 'mic')).toBe('sala');
    expect(speakerFor('hibrida', 'sistema')).toBe('outros');
  });

  it('mescla as trilhas pelo início e gera o json e o markdown', () => {
    const windows = [
      { track: 'mic' as const, startMs: 0, endMs: 10_000 },
      { track: 'sistema' as const, startMs: 0, endMs: 10_000 },
      { track: 'mic' as const, startMs: 20_000, endMs: 30_000 },
    ];
    const words = [[word(1_000, 1_500, ' Oi.')], [word(2_000, 2_600, ' Olá,'), word(2_600, 3_000, ' pessoal.')], [word(21_000, 21_400, ' Tchau.')]];
    const transcript = buildTranscript('small', 'online', windows, words);
    expect(transcript.segments.map((s) => [s.speaker, s.text])).toEqual([
      ['voce', 'Oi.'],
      ['outros', 'Olá, pessoal.'],
      ['voce', 'Tchau.'],
    ]);
    const json = JSON.parse(transcriptJson(transcript));
    expect(json).toMatchObject({ versao: 2, modelo: 'small' });
    expect(json.segmentos[1]).toEqual({
      inicioMs: 2_000,
      fimMs: 3_000,
      falante: 'outros',
      trilha: 'sistema',
      texto: 'Olá, pessoal.',
      palavras: [
        { inicioMs: 2_000, fimMs: 2_600, texto: 'Olá,' },
        { inicioMs: 2_600, fimMs: 3_000, texto: 'pessoal.' },
      ],
    });
    expect(transcriptMarkdown('2026-12-17-1430', transcript)).toBe(
      '# Transcrição da reunião 2026-12-17-1430\n\n**Você** `00:01`\n\nOi.\n\n**Outros** `00:02`\n\nOlá, pessoal.\n\n**Você** `00:21`\n\nTchau.\n',
    );
    expect(transcriptMarkdown('x', { model: 'small', segments: [] })).toContain('Nenhuma fala detectada');
    // A tela lê de volta só o que precisa para tocar cada fala.
    expect(readTranscriptJson(transcriptJson(transcript))?.segments.map(transcriptLine)[1]).toEqual({
      speaker: 'outros',
      start: 2,
      end: 3,
      text: 'Olá, pessoal.',
      words: [
        { start: 2, end: 2.6, text: ' Olá,' },
        { start: 2.6, end: 3, text: ' pessoal.' },
      ],
    });
    expect(readTranscriptJson('{')).toBeNull();
    expect(readTranscriptJson('{"segmentos":[{"inicioMs":0,"fimMs":1,"falante":"x","texto":"a"}]}')?.segments).toEqual([]);
  });
});

describe('leitura do transcricao.json', () => {
  it('devolve o espaço antes de cada palavra, sem abrir as que o modelo cola', () => {
    const windows = [{ track: 'mic' as const, startMs: 0, endMs: 10_000 }];
    const words = [[word(0, 300, ' O'), word(300, 600, ' guarda'), word(600, 900, '-chuva'), word(900, 1_200, ' é'), word(1_200, 1_500, ' o'), word(1_500, 1_800, ' meu.')]];
    const saved = transcriptJson(buildTranscript('small', 'online', windows, words));
    const [segment] = readTranscriptJson(saved)!.segments;
    expect(segment!.words.map((w) => w.text).join('').trim()).toBe('O guarda-chuva é o meu.');
    expect(transcriptJson(readTranscriptJson(saved)!)).toBe(saved);
  });
});

describe('estado da transcrição', () => {
  it('vem do job e, sem job, do arquivo', () => {
    expect(transcriptStatus(null, false)).toBeNull();
    expect(transcriptStatus(null, true)).toEqual({ state: 'pronta', progress: 1, error: null });
    const job = { progress: 0.4, error: null, checkpoint: { stage: 'modelo' } };
    expect(transcriptStatus({ ...job, state: 'rodando' }, false)?.state).toBe('baixando');
    expect(transcriptStatus({ ...job, state: 'rodando', checkpoint: { stage: 'medindo' } }, false)?.state).toBe('medindo');
    expect(transcriptStatus({ ...job, state: 'rodando', checkpoint: null }, false)?.state).toBe('transcrevendo');
    expect(transcriptStatus({ ...job, state: 'pausado' }, false)?.state).toBe('na-fila');
    expect(transcriptStatus({ ...job, state: 'falhou', error: 'x' }, false)).toEqual({ state: 'falhou', progress: 0.4, error: 'x' });
  });
});

it('preserva a primeira fala no limite da folga e aceita palavras e fins fora de ordem', () => {
  const first = { startMs: 0, endMs: 1000 };
  const second = { startMs: 1200, endMs: 2000 };
  const words = [word(1201, 1500, 'b'), word(1200, 1500, 'a')];
  expect(snapWords(words, [first, second])).toEqual([words[0], word(1200, 1200, 'a')]);
  expect(snapWords(words, [second, first])).toEqual(words);
});
