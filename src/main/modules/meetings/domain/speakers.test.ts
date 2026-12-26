import { describe, expect, it } from 'vitest';
import {
  assignSpeakers,
  blendCentroid,
  diarizedTracks,
  introNames,
  matchClusters,
  meetingKey,
  nameKey,
  packSpans,
  renumberSpeakers,
  unpackTurns,
  type SavedVoice,
  type SpeakerTurn,
} from './speakers';

const word = (startMs: number, endMs: number, text = 'x') => ({ startMs, endMs, text });

describe('trilhas com várias vozes', () => {
  it('online separa a chamada, presencial o microfone, híbrida as duas', () => {
    expect(diarizedTracks('online', ['mic', 'sistema'])).toEqual(['sistema']);
    expect(diarizedTracks('presencial', ['mic'])).toEqual(['mic']);
    expect(diarizedTracks('hibrida', ['mic', 'sistema'])).toEqual(['mic', 'sistema']);
    expect(diarizedTracks('online', ['mic'])).toEqual([]);
  });
});

describe('alinhamento por palavra', () => {
  const turns = [
    { speaker: 0, startMs: 0, endMs: 1_000 },
    { speaker: 1, startMs: 900, endMs: 2_000 },
    { speaker: 0, startMs: 3_000, endMs: 4_000 },
  ];

  it('cada palavra vai para quem mais fala por cima dela, e a sobreposição fica marcada', () => {
    const out = assignSpeakers([word(100, 500), word(850, 1_300), word(1_500, 1_900)], turns);
    expect(out.map((w) => [w.speaker, w.overlap])).toEqual([
      [0, false],
      [1, true],
      [1, false],
    ]);
  });

  it('a palavra num buraco vai para o turno mais próximo; sem turnos, tudo é do falante 0', () => {
    expect(assignSpeakers([word(2_700, 2_900)], turns)[0]?.speaker).toBe(0);
    expect(assignSpeakers([word(2_050, 2_200)], turns)[0]?.speaker).toBe(1);
    expect(assignSpeakers([word(0, 100)], [])).toEqual([{ ...word(0, 100), speaker: 0, overlap: false }]);
  });

  it('soma trechos do mesmo falante e desempata pela primeira ocorrência, inclusive no silêncio', () => {
    const nested = [
      { speaker: 3, startMs: 0, endMs: 5 },
      { speaker: 1, startMs: 1, endMs: 11 },
      { speaker: 3, startMs: 5, endMs: 10 },
      { speaker: 2, startMs: 15, endMs: 20 },
    ];
    expect(assignSpeakers([word(0, 11), word(12, 14)], nested)).toEqual([
      { ...word(0, 11), speaker: 3, overlap: true },
      { ...word(12, 14), speaker: 1, overlap: false },
    ]);
  });

  it('equivale à busca completa com tempos aleatórios, inclusive fora de ordem e com duração zero', () => {
    let seed = 42;
    const random = (limit: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 2 ** 32) * limit);
    };
    const span = () => {
      const startMs = random(100);
      return { startMs, endMs: startMs + random(15) };
    };
    for (let n = 0; n < 200; n++) {
      const sample: SpeakerTurn[] = Array.from({ length: 20 }, () => ({ ...span(), speaker: random(4) }));
      const words = Array.from({ length: 30 }, () => ({ ...span(), text: 'x' }));
      if (n % 4 !== 1) sample.sort((a, b) => a.startMs - b.startMs);
      if (n % 4 !== 2) words.sort((a, b) => a.startMs - b.startMs);
      const expected = words.map((w) => {
        const totals = new Map<number, number>();
        const gap = (t: SpeakerTurn) => Math.max(0, t.startMs - w.endMs, w.startMs - t.endMs);
        for (const t of sample) {
          const ms = Math.min(t.endMs, w.endMs) - Math.max(t.startMs, w.startMs);
          if (ms > 0) totals.set(t.speaker, (totals.get(t.speaker) ?? 0) + ms);
        }
        const winner = [...totals].sort((a, b) => b[1] - a[1])[0];
        const speaker = winner?.[0] ?? sample.reduce((a, b) => (gap(b) < gap(a) ? b : a)).speaker;
        return { ...w, speaker, overlap: totals.size > 1 };
      });
      expect(assignSpeakers(words, sample)).toEqual(expected);
    }
  });
});

describe('só a fala vai para a diarização', () => {
  it('cola os trechos com um silêncio curto, junta os que se tocam e devolve os turnos ao relógio da trilha', () => {
    const packed = packSpans(
      [
        { startMs: 10_000, endMs: 12_000 },
        { startMs: 0, endMs: 1_000 },
        { startMs: 11_500, endMs: 13_000 },
      ],
      500,
    );
    expect(packed).toEqual([
      { sourceMs: 0, packedMs: 0, lengthMs: 1_000 },
      { sourceMs: 10_000, packedMs: 1_500, lengthMs: 3_000 },
    ]);
    // Um turno que atravessa o silêncio colado se parte nos dois trechos.
    expect(unpackTurns([{ speaker: 2, startMs: 500, endMs: 2_000 }], packed)).toEqual([
      { speaker: 2, startMs: 500, endMs: 1_000 },
      { speaker: 2, startMs: 10_000, endMs: 10_500 },
    ]);
  });
});

describe('numeração e vozes salvas', () => {
  it('o primeiro a falar vira o falante 0, com o centroide junto', () => {
    const out = renumberSpeakers({
      turns: [
        { speaker: 4, startMs: 500, endMs: 900 },
        { speaker: 7, startMs: 0, endMs: 400 },
      ],
      centroids: { 4: [1, 0], 7: [0, 1] },
    });
    expect(out.turns.map((t) => t.speaker)).toEqual([1, 0]);
    expect(out.centroids).toEqual({ 0: [0, 1], 1: [1, 0] });
  });

  const voice = (id: string, name: string, centroid: number[], channel: 'sistema' | 'microfone' = 'sistema'): SavedVoice => ({
    id,
    name,
    channel,
    model: 'm',
    centroid,
  });

  it('acima do limiar alto o nome é certo, na faixa de dúvida é pergunta, abaixo dela é pessoa nova', () => {
    const ana = voice('1', 'Ana', [1, 0]);
    const match = (centroid: number[], model: string, voices: SavedVoice[]) =>
      matchClusters([{ id: 'sistema:0', channel: 'sistema', model, centroid }], voices).get('sistema:0');
    expect(match([1, 0.1], 'm', [ana])?.sure).toBe(true);
    expect(match([1, 1.2], 'm', [ana])).toMatchObject({ sure: false });
    expect(match([0.2, 1], 'm', [ana])).toBeUndefined();
    // A voz do microfone de mesa não serve para a chamada (ADR-0019).
    expect(match([1, 0], 'm', [voice('2', 'Ana', [1, 0], 'microfone')])).toBeUndefined();
    // Nem a de outro modelo de embedding: os vetores não se comparam (ADR-0028).
    expect(match([1, 0], 'outro', [ana])).toBeUndefined();
  });

  it('a mesma pessoa não vai para dois falantes: o par mais parecido escolhe primeiro', () => {
    const matches = matchClusters(
      [
        { id: 'sistema:0', channel: 'sistema', model: 'm', centroid: [1, 0.3] },
        { id: 'sistema:1', channel: 'sistema', model: 'm', centroid: [1, 0] },
      ],
      [voice('1', 'Ana', [1, 0]), voice('2', 'Bruno', [0, 1])],
    );
    expect(matches.get('sistema:1')?.voice.name).toBe('Ana');
    expect(matches.has('sistema:0')).toBe(false);
  });

  it('o centroide confirmado puxa o salvo como a média das reuniões', () => {
    expect(blendCentroid([1, 0], 3, [0, 1])).toEqual([0.75, 0.25]);
  });
});

describe('nomes', () => {
  it('pega o nome dito na rodada de apresentação, não o citado depois', () => {
    const names = introNames([
      { speaker: 'sistema:0', startMs: 0, text: 'Bom dia, eu sou a Ana, do financeiro.' },
      { speaker: 'sistema:1', startMs: 4_000, text: 'Aqui é o Bruno.' },
      { speaker: 'sistema:1', startMs: 5_000, text: 'Meu nome é Carlos.' },
      { speaker: 'sistema:2', startMs: 6_000, text: 'Sou eu que vou anotar.' },
      { speaker: 'sistema:3', startMs: 6 * 60_000, text: 'Eu sou a Diana.' },
    ]);
    expect([...names]).toEqual([
      ['sistema:0', 'Ana'],
      ['sistema:1', 'Bruno'],
    ]);
  });

  it('o mesmo nome sem caixa, acento nem espaço sobrando, e a chave da reunião sem barra nem caixa', () => {
    expect(nameKey('  Ána  Maria ')).toBe('ana maria');
    expect(nameKey('JOÃO')).toBe(nameKey('joao'));
    expect(meetingKey('C:\\Projetos\\Agenda\\', '2026-12-17-1430')).toBe(meetingKey('c:/projetos/agenda', '2026-12-17-1430'));
  });
});

it('volta no áudio colado com turnos sobrepostos e ignora blocos que só tocam a borda', () => {
  const packed = packSpans([{ startMs: 100, endMs: 200 }, { startMs: 500, endMs: 600 }], 0);
  const turns = [{ speaker: 1, startMs: 100, endMs: 120 }, { speaker: 0, startMs: 90, endMs: 110 }];
  const expected = [
    { speaker: 0, startMs: 190, endMs: 200 },
    { speaker: 1, startMs: 500, endMs: 520 },
    { speaker: 0, startMs: 500, endMs: 510 },
  ];
  expect(unpackTurns(turns, packed)).toEqual(expected);
  expect(unpackTurns(turns, packed.reverse())).toEqual(expected);
});
