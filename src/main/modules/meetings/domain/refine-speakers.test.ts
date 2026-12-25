import { describe, expect, it } from 'vitest';
import { refineSpeakers, voiceSpan, type VoicedTurn } from './refine-speakers';

const ANA = [1, 0, 0];
const BIA = [0, 1, 0];
/** Uma voz parecida com a da Ana: cosseno 0,5. */
const CLARA = [0.5, 0, Math.sqrt(0.75)];

/** Turnos em sequência, cada um com o grupo do clustering, a voz de verdade e a duração em segundos. */
function meeting(...list: [speaker: number, voice: number[] | null, seconds: number][]): VoicedTurn[] {
  let at = 0;
  return list.map(([speaker, voice, seconds]) => {
    const startMs = at;
    at += seconds * 1000;
    return { speaker, voice, startMs, endMs: at };
  });
}
const speakers = (turns: readonly VoicedTurn[]) => turns.map((t) => t.speaker);

describe('voiceSpan', () => {
  it('manda o turno inteiro, e só o começo de um monólogo que o modelo não aguenta', () => {
    expect(voiceSpan({ startMs: 5_000, endMs: 65_000 })).toEqual({ startMs: 5_000, endMs: 65_000 });
    expect(voiceSpan({ startMs: 97_467, endMs: 222_629 })).toEqual({ startMs: 97_467, endMs: 217_467 });
  });
});

describe('refineSpeakers', () => {
  it('devolve a fala que o clustering deu à outra pessoa', () => {
    const turns = meeting([0, ANA, 10], [1, BIA, 10], [0, BIA, 3], [0, ANA, 10], [1, BIA, 1]);
    expect(speakers(refineSpeakers(turns, false))).toEqual([0, 1, 1, 0, 1]);
  });

  it('separa duas pessoas de voz parecida que caíram no mesmo grupo', () => {
    const turns = meeting([0, ANA, 10], [0, CLARA, 10], [1, BIA, 10], [0, ANA, 10], [0, CLARA, 10]);
    expect(speakers(refineSpeakers(turns, false))).toEqual([0, 2, 1, 0, 2]);
  });

  it('não cria falante novo quando o número de pessoas foi informado', () => {
    const turns = meeting([0, ANA, 10], [0, CLARA, 10], [0, ANA, 10], [0, CLARA, 10]);
    expect(speakers(refineSpeakers(turns, true))).toEqual([0, 0, 0, 0]);
  });

  it('não separa por pouca fala: uma risada também soa como outra voz', () => {
    const turns = meeting([0, ANA, 20], [0, CLARA, 2], [0, ANA, 20], [0, CLARA, 2]);
    expect(speakers(refineSpeakers(turns, false))).toEqual([0, 0, 0, 0]);
  });

  it('não dá o turno a quem já está falando por cima dele', () => {
    const turns = meeting([0, ANA, 10], [1, BIA, 10], [0, BIA, 3]);
    const over: VoicedTurn = { speaker: 1, voice: BIA, startMs: 20_500, endMs: 22_500 };
    expect(speakers(refineSpeakers([...turns, over], false))).toEqual([0, 1, 0, 1]);
  });

  it('deixa como está o turno sem embedding e a reunião vazia', () => {
    expect(refineSpeakers([], false)).toEqual([]);
    const turns = meeting([0, ANA, 10], [1, BIA, 10], [0, null, 0.3]);
    expect(speakers(refineSpeakers(turns, false))).toEqual([0, 1, 0]);
  });
});
