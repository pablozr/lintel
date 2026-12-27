import { describe, expect, it } from 'vitest';
import { alignWords, carryNames, correctionsJson, correctSegment, readCorrections, reapplyCorrections, type Correction } from './corrections';
import type { Transcript, TranscriptSegment } from './transcript';

/** Uma fala com uma palavra a cada 100 ms. */
const fala = (startMs: number, speaker: string, text: string): TranscriptSegment => {
  const words = text.split(' ').map((w, i) => ({ startMs: startMs + i * 100, endMs: startMs + (i + 1) * 100, text: ` ${w}` }));
  return { startMs, endMs: words.at(-1)!.endMs, speaker, track: speaker === 'voce' ? 'mic' : 'sistema', text, words };
};
const transcript = (...segments: TranscriptSegment[]): Transcript => ({ model: 'm', segments });
const shown = (t: Transcript) => t.segments.map((s) => `${s.startMs}-${s.endMs} ${s.speaker}: ${s.text}`);

describe('corrigir uma fala', () => {
  const line = fala(1_000, 'sistema:0', 'Vamos usar o çape');

  it('guarda o original à parte e mantém os tempos', () => {
    const { segment, corrections } = correctSegment([], line, { text: 'Vamos usar o SAP', speaker: 'sistema:1' });
    expect(segment).toMatchObject({ startMs: 1_000, endMs: 1_400, speaker: 'sistema:1', text: 'Vamos usar o SAP' });
    expect(corrections).toEqual([
      { track: 'sistema', startMs: 1_000, endMs: 1_400, original: { text: line.text, speaker: 'sistema:0' }, text: 'Vamos usar o SAP', speaker: 'sistema:1' },
    ]);
    expect(readCorrections(correctionsJson(corrections))).toEqual(corrections);
  });

  it('corrigir de novo guarda o primeiro original, e voltar a ele apaga a correção', () => {
    const first = correctSegment([], line, { text: 'Vamos usar o SAPE', speaker: 'sistema:0' });
    const second = correctSegment(first.corrections, first.segment, { text: 'Vamos usar o SAP', speaker: 'sistema:0' });
    expect(second.corrections).toMatchObject([{ original: { text: line.text }, text: 'Vamos usar o SAP', speaker: null }]);
    const undone = correctSegment(second.corrections, second.segment, { text: line.text, speaker: 'sistema:0' });
    expect(undone).toEqual({ segment: line, corrections: [] });
  });

  it('arquivo estragado é diferente de arquivo que não existe', () => {
    expect(readCorrections(null)).toEqual([]);
    expect(readCorrections('{ "correcoes": [')).toBeNull();
    expect(readCorrections('{ "correcoes": [{ "trilha": "mic" }] }')).toBeNull();
  });
});

describe('os nomes dos falantes ao transcrever de novo', () => {
  const previous: Transcript = {
    ...transcript(fala(0, 'sistema:0', 'Bom dia a todos vocês.'), fala(1_000, 'sistema:1', 'Vamos usar o SAP')),
    names: { 'sistema:0': 'Ana', 'sistema:1': 'Bruno' },
  };

  it('seguem a pessoa quando a numeração muda', () => {
    const fresh = transcript(fala(0, 'sistema:1', 'Bom dia a todos vocês.'), fala(1_000, 'sistema:0', 'Vamos usar o SAP'));
    expect(carryNames(fresh, [], previous)).toEqual({ 'sistema:1': 'Ana', 'sistema:0': 'Bruno' });
  });

  it('duas pessoas juntadas em uma: fica o nome de quem falou mais', () => {
    const fresh = transcript(fala(0, 'sistema:0', 'Bom dia a todos vocês.'), fala(1_000, 'sistema:0', 'Vamos usar o SAP'));
    expect(carryNames(fresh, [], previous)).toEqual({ 'sistema:0': 'Ana' });
  });

  it('a fala que a pessoa trocou de falante conta para quem a separação tinha dado', () => {
    const { segment, corrections } = correctSegment([], previous.segments[1]!, { text: 'Vamos usar o SAP', speaker: 'sistema:0' });
    const fresh = transcript(fala(0, 'sistema:0', 'Bom dia a todos vocês.'), fala(1_000, 'sistema:1', 'Vamos usar o SAP'));
    expect(carryNames(fresh, corrections, { ...previous, segments: [previous.segments[0]!, segment] })).toEqual(previous.names);
  });

  it('sem transcrição anterior não há nomes', () => {
    expect(carryNames(previous, [], null)).toEqual({});
  });

  it('uma fala longa continua valendo depois de outras curtas que terminam antes dela', () => {
    const fresh = transcript(fala(0, 'sistema:2', 'Bom dia a todos vocês e sejam bem vindos à reunião.'), fala(200, 'voce', 'Oi'));
    const old = { ...transcript(fala(200, 'voce', 'Oi'), fala(700, 'sistema:0', 'Bem vindos')), names: previous.names };
    expect(carryNames(fresh, [], old)).toEqual({ 'sistema:2': 'Ana' });
  });

  it('fora de ordem em qualquer versão, preserva as falas anteriores e a ordem de desempate', () => {
    const fresh = transcript(fala(1_000, 'sistema:2', 'Tudo bem'), fala(200, 'sistema:3', 'Bom dia'), fala(0, 'sistema:4', 'Olá Ana'));
    expect(carryNames(fresh, [], previous)).toEqual({ 'sistema:3': 'Ana', 'sistema:2': 'Bruno' });
    const reversed = { ...previous, segments: [...previous.segments].reverse() };
    const ordered = transcript(...[...fresh.segments].reverse());
    expect(carryNames(ordered, [], reversed)).toEqual({ 'sistema:4': 'Ana', 'sistema:2': 'Bruno' });
  });
});

describe('transcrever de novo', () => {
  const old = transcript(fala(0, 'sistema:0', 'Bom dia.'), fala(1_000, 'sistema:1', 'Vamos usar o çape'));
  const fix = (change: { text?: string; speaker?: string }): { corrections: Correction[]; previous: Transcript } => {
    const line = old.segments[1]!;
    const { segment, corrections } = correctSegment([], line, { text: change.text ?? line.text, speaker: change.speaker ?? line.speaker });
    return { corrections, previous: transcript(old.segments[0]!, segment) };
  };

  it('em intervalos sobrepostos vale a primeira correção, salvo coincidência exata', () => {
    const base = fix({ text: 'corrigida' }).corrections[0]!;
    const long = { ...base, startMs: 0, endMs: 600 };
    const short = { ...base, startMs: 100, endMs: 200 };
    const fresh = transcript(fala(0, 'sistema:0', 'um dois três quatro'), fala(100, 'sistema:0', 'outro'));
    const apply = (list: Correction[]) => reapplyCorrections(fresh, list, null).corrections.map((c) => c.original.text);
    expect(apply([long, short])).toEqual(['um dois três quatro', 'outro']);
    expect(apply([short, long])).toEqual(['dois outro', 'um três quatro']);
  });

  it('a mesma transcrição volta com a correção no lugar', () => {
    const { corrections, previous } = fix({ text: 'Vamos usar o SAP' });
    const result = reapplyCorrections(old, corrections, previous);
    expect(shown(result.transcript)).toEqual(['0-200 sistema:0: Bom dia.', '1000-1400 sistema:1: Vamos usar o SAP']);
    expect(result.corrections).toEqual(corrections);
  });

  it('fala cortada em outros pontos: a corrigida mantém o tempo e o resto não se perde nem repete', () => {
    const { corrections, previous } = fix({ text: 'Vamos usar o SAP' });
    // Agora a fala vem grudada na seguinte e partida em duas.
    const fresh = transcript(fala(0, 'sistema:0', 'Bom dia.'), fala(1_000, 'sistema:1', 'Vamos usar'), fala(1_200, 'sistema:1', 'o zap e depois migrar'));
    const result = reapplyCorrections(fresh, corrections, previous);
    expect(shown(result.transcript)).toEqual([
      '0-200 sistema:0: Bom dia.',
      '1000-1400 sistema:1: Vamos usar o SAP',
      '1400-1700 sistema:1: e depois migrar',
    ]);
    // Desfazer passa a devolver o que o modelo escreveu agora.
    expect(result.corrections[0]?.original.text).toBe('Vamos usar o zap');
  });

  it('sem nenhuma palavra nova no trecho, a fala corrigida continua', () => {
    const { corrections, previous } = fix({ text: 'Vamos usar o SAP' });
    const result = reapplyCorrections(transcript(old.segments[0]!), corrections, previous);
    expect(shown(result.transcript).at(-1)).toBe('1000-1400 sistema:1: Vamos usar o SAP');
  });

  it('com os falantes numerados de outro jeito, a troca segue a pessoa', () => {
    const { corrections, previous } = fix({ speaker: 'sistema:0' });
    const fresh = transcript(fala(0, 'sistema:1', 'Bom dia.'), fala(1_000, 'sistema:0', 'Vamos usar o çape'));
    const result = reapplyCorrections(fresh, corrections, previous);
    expect(shown(result.transcript)).toEqual(['0-200 sistema:1: Bom dia.', '1000-1400 sistema:1: Vamos usar o çape']);
    expect(result.corrections).toMatchObject([{ speaker: 'sistema:1', original: { speaker: 'sistema:0' } }]);
    expect(result.lostSpeakers).toBe(0);
  });

  it('a pessoa da troca sumiu: a troca não entra e é contada, o texto fica', () => {
    const { corrections, previous } = fix({ speaker: 'sistema:0', text: 'Vamos usar o SAP' });
    const result = reapplyCorrections(transcript(fala(1_000, 'sistema:0', 'Vamos usar o çape')), corrections, previous);
    expect(shown(result.transcript)).toEqual(['1000-1400 sistema:0: Vamos usar o SAP']);
    expect(result.lostSpeakers).toBe(1);
    expect(result.corrections).toMatchObject([{ speaker: null, text: 'Vamos usar o SAP' }]);
  });

  it('não pega palavras da outra trilha, que fala ao mesmo tempo', () => {
    const { corrections, previous } = fix({ text: 'Vamos usar o SAP' });
    const mic = fala(1_050, 'voce', 'Isso mesmo');
    const result = reapplyCorrections(transcript(old.segments[1]!, mic), corrections, previous);
    expect(result.transcript.segments).toContainEqual(mic);
  });
});

describe('tempo das palavras corrigidas', () => {
  const times = (words: { startMs: number; endMs: number; text: string }[]) => words.map((w) => `${w.text.trim()} ${w.startMs}-${w.endMs}`);
  const { words } = fala(0, 'voce', 'usar o es a pe hoje');

  it('a que não mudou fica com o tempo dela, e a trocada ocupa o das que saíram', () => {
    expect(times(alignWords(words, 'usar o SAP hoje'))).toEqual(['usar 0-100', 'o 100-200', 'SAP 200-500', 'hoje 500-600']);
    expect(times(alignWords(words, 'nós vamos'))).toEqual(['nós 0-300', 'vamos 300-600']);
  });

  it('palavra acrescentada não empurra as outras', () => {
    expect(times(alignWords(words, 'usar o es a pe só hoje'))).toEqual([
      'usar 0-100', 'o 100-200', 'es 200-300', 'a 300-400', 'pe 400-500', 'só 500-500', 'hoje 500-600',
    ]);
  });
});
