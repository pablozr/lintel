// Monta as trilhas de uma reunião a partir de um clipe de voz por fala, e a verdade com os tempos
// do áudio montado. Puro: o codec da chamada entra como função.
import type { Frase } from './metricas';
import { amplitude, comNivel, convoluir, naoLinear, respostaDaSala, ruido, somar, TAXA } from './sinal';

export interface Fala {
  falante: string;
  trilha: 'mic' | 'sistema';
  texto: string;
  /** A pausa depois da fala anterior, em segundos. */
  pausa: number;
  /** Começa antes de a anterior acabar. */
  sobrepoe: boolean;
}

export interface Cena {
  mic: Float32Array;
  sistema?: Float32Array;
  verdade: Frase[];
}

interface Referencia {
  falantes: Record<string, string>;
  segmentos: { inicioMs: number; fimMs: number; falante: string; trilha: string; texto: string }[];
}

/** Quanto uma fala sobreposta entra na anterior. */
const SOBREPOSICAO_S = 1.2;

/** As falas da `transcricao-ref.json`: a ordem, o texto e as pausas. Os tempos estimados dela não são a verdade. */
export function lerFalas(referencia: Referencia, usuario: string): Fala[] {
  return referencia.segmentos.map((s, i) => {
    const anterior = referencia.segmentos[i - 1];
    const pausa = anterior ? (s.inicioMs - anterior.fimMs) / 1000 : 1;
    const falante = s.falante === 'voce' ? usuario : referencia.falantes[s.falante];
    if (!falante) throw new Error(`Falante sem nome na referência: ${s.falante}`);
    return { falante, trilha: s.trilha === 'sistema' ? 'sistema' : 'mic', texto: s.texto, pausa: Math.max(0, pausa), sobrepoe: pausa < 0 };
  });
}

export interface Posta {
  fala: Fala;
  clipe: Float32Array;
  inicio: number;
  fim: number;
}

export function linhaDoTempo(falas: readonly Fala[], clipes: readonly Float32Array[]): Posta[] {
  const postas: Posta[] = [];
  let fimAte = 0;
  for (const [i, fala] of falas.entries()) {
    const clipe = clipes[i]!;
    const anterior = postas[i - 1];
    const inicio = fala.sobrepoe && anterior ? Math.max(anterior.inicio, anterior.fim - SOBREPOSICAO_S) : fimAte + fala.pausa;
    const fim = inicio + clipe.length / TAXA;
    fimAte = Math.max(fimAte, fim);
    postas.push({ fala, clipe, inicio, fim });
  }
  return postas;
}

const verdadeDe = (postas: readonly Posta[]): Frase[] => postas.map((p) => [p.fala.falante, p.inicio, p.fim, p.fala.texto, p.fala.trilha]);
const tamanho = (postas: readonly Posta[]) => Math.ceil((Math.max(...postas.map((p) => p.fim)) + 1) * TAXA);

/** Nível da fala na chamada e no microfone perto da boca, e o ruído de fundo, em dBFS. */
const NIVEL_SISTEMA_DB = -22;
const NIVEL_MIC_DB = -25;
const RUIDO_MIC_DB = -55;
/** O eco no notebook: atraso de saída mais entrada, e quanto o alto-falante chega atenuado ao microfone. */
export const ECO = { atrasoMs: 80, ganhoDb: -12, rt60: 0.25, reflexoesDb: -6, reflexoes: 40 };

export function montarOnline(postas: readonly Posta[], opcoes: { eco: boolean; semente: number; codec: (x: Float32Array) => Float32Array }): Cena {
  const n = tamanho(postas);
  const limpo = new Float32Array(n);
  const mic = ruido(n, RUIDO_MIC_DB, opcoes.semente);
  for (const p of postas) {
    const noSistema = p.fala.trilha === 'sistema';
    somar(noSistema ? limpo : mic, comNivel(p.clipe, noSistema ? NIVEL_SISTEMA_DB : NIVEL_MIC_DB), Math.round(p.inicio * TAXA));
  }
  const sistema = opcoes.codec(limpo);
  if (opcoes.eco) {
    const sala = respostaDaSala({ rt60: ECO.rt60, reflexoesDb: ECO.reflexoesDb, reflexoes: ECO.reflexoes, semente: opcoes.semente + 1 });
    somar(mic, convoluir(naoLinear(sistema), sala), Math.round((ECO.atrasoMs / 1000) * TAXA), amplitude(ECO.ganhoDb));
  }
  return { mic, sistema, verdade: verdadeDe(postas) };
}

/** Um microfone na mesa: cada pessoa a uma distância, com a sala e o ruído dela. */
export const PRESENCIAL = { distanciasM: [0.6, 1.2, 1.8, 2.4], rt60: 0.5, ruidoDb: -50 };

export function montarPresencial(postas: readonly Posta[], semente: number): Cena {
  const n = tamanho(postas);
  const mic = ruido(n, PRESENCIAL.ruidoDb, semente);
  const pessoas = [...new Set(postas.map((p) => p.fala.falante))];
  const salas = new Map(
    pessoas.map((pessoa, i) => {
      const distancia = PRESENCIAL.distanciasM[i % PRESENCIAL.distanciasM.length]!;
      // Mais longe, o som direto cai e as reflexões pesam mais em relação a ele.
      const reflexoesDb = -12 + 20 * Math.log10(distancia / 0.6);
      return [pessoa, { nivel: NIVEL_MIC_DB - 20 * Math.log10(distancia / 0.6), resposta: respostaDaSala({ rt60: PRESENCIAL.rt60, reflexoesDb, reflexoes: 80, semente: semente + 1 + i }) }];
    }),
  );
  for (const p of postas) {
    const sala = salas.get(p.fala.falante)!;
    somar(mic, convoluir(comNivel(p.clipe, sala.nivel), sala.resposta), Math.round(p.inicio * TAXA));
  }
  return { mic, verdade: verdadeDe(postas) };
}
