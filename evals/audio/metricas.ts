// As métricas do bench de áudio e do bench do pipeline: WER, DER, acerto de falante e vazamento de eco.
// Funções puras; os tempos da verdade e das falas são em segundos.

/** Um trecho da verdade: quem, de quando a quando, o texto e a trilha em que a voz entra. */
export type Frase = [falante: string, inicio: number, fim: number, texto?: string, trilha?: string];

export interface Turno {
  falante: string;
  inicio: number;
  fim: number;
}

export interface SegmentoTranscrito {
  trilha: string;
  falante: string;
  texto: string;
  palavras: { inicioMs: number; fimMs: number }[];
}

/** Folga de cada lado de uma fala da verdade ao casar uma palavra com ela. */
const FOLGA_PALAVRA_S = 0.3;
/** Colar do DER: a fatia de cada lado de uma fronteira da verdade que não conta, como no NIST RT. */
export const COLAR_S = 0.25;
const PASSO_S = 0.01;

export function normalizar(texto: string): string[] {
  return texto
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Quantas vezes o termo aparece no texto, como palavras inteiras, sem olhar caixa nem pontuação. */
export function ocorrencias(texto: string, termo: string): number {
  const contar = contadorDeTermos(texto);
  return contar(termo);
}

/** Normaliza a transcrição uma única vez para consultar todo o vocabulário. */
export function contadorDeTermos(texto: string) {
  const base = ` ${normalizar(texto).join('  ')} `;
  return (termo: string) => {
    const alvo = ` ${normalizar(termo).join('  ')} `;
    return base.split(alvo).length - 1;
  };
}

/** Distância de edição por palavra: substituições, remoções e inserções custam 1. */
export function distancia(ref: readonly string[], hip: readonly string[]): number {
  // Prefixo e sufixo iguais não custam edições. Reaproveita as duas linhas do restante.
  let start = 0;
  let m = ref.length;
  let n = hip.length;
  while (start < m && start < n && ref[start] === hip[start]) start++;
  while (m > start && n > start && ref[m - 1] === hip[n - 1]) {
    m--;
    n--;
  }
  m -= start;
  n -= start;
  if (!m || !n) return m + n;
  let prev = Uint32Array.from({ length: n + 1 }, (_, j) => j);
  let cur = new Uint32Array(n + 1);
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    const word = ref[start + i - 1];
    for (let j = 1; j <= n; j++) {
      const remover = prev[j]! + 1;
      const inserir = cur[j - 1]! + 1;
      const substituir = prev[j - 1]! + (word === hip[start + j - 1] ? 0 : 1);
      cur[j] = Math.min(remover, inserir, substituir);
    }
    const tmp = prev;
    prev = cur;
    cur = tmp;
  }
  return prev[n]!;
}

/** Atribuição um para um. Em empate vale a primeira solução, na ordem original da busca. */
export function melhorAtribuicao(clusters: readonly string[], pessoas: readonly string[], pontos: (cluster: string, pessoa: string) => number) {
  let melhor = { total: -1, mapa: {} as Record<string, string> };
  const nomes = [...new Set(pessoas)];
  // Cada bit indica se a pessoa já recebeu um cluster nesta atribuição.
  const candidatos = nomes.map((pessoa, j) => ({ pessoa, bit: 1n << BigInt(j) }));
  const opcoes = clusters.map((cluster) =>
    candidatos
      .map(({ pessoa, bit }) => ({ pessoa, bit, ganho: pontos(cluster, pessoa) }))
      .filter(({ ganho }) => ganho > 0),
  );
  const visitados = clusters.map(() => new Map<bigint, number>());
  const mapa: Record<string, string> = {};
  const atribuir = (i: number, total: number, usadas = 0n) => {
    const cluster = clusters[i];
    if (cluster === undefined) {
      if (total > melhor.total) melhor = { total, mapa: { ...mapa } };
      return;
    }
    // Com as mesmas pessoas livres, o restante da busca é igual. Só vale repetir se o total subir.
    const vistos = visitados[i]!;
    if ((vistos.get(usadas) ?? -1) >= total) return;
    // Limita a memória em cenas com muitos falantes. Sem espaço, a busca continua exata.
    if (vistos.size < 4096) vistos.set(usadas, total);
    atribuir(i + 1, total, usadas);
    for (const { pessoa, bit, ganho } of opcoes[i]!) {
      if (usadas & bit) continue;
      mapa[cluster] = pessoa;
      atribuir(i + 1, total + ganho, usadas | bit);
      delete mapa[cluster];
    }
  };
  atribuir(0, 0);
  return melhor;
}

/** Percorre os eventos em ordem de tempo. Dois turnos da mesma pessoa podem se sobrepor. */
function atividade(turnos: readonly Turno[]) {
  const eventos = turnos.filter((x) => x.fim > x.inicio).flatMap(({ inicio, fim, falante }) => [
    { tempo: inicio, falante, delta: 1 },
    { tempo: fim, falante, delta: -1 },
  ]).sort((a, b) => a.tempo - b.tempo);
  const contagem = new Map<string, number>();
  let i = 0;
  return (t: number) => {
    while (i < eventos.length && eventos[i]!.tempo <= t) {
      const { falante, delta } = eventos[i++]!;
      const n = (contagem.get(falante) ?? 0) + delta;
      if (n) contagem.set(falante, n);
      else contagem.delete(falante);
    }
    return contagem;
  };
}

/**
 * DER = (fala perdida + fala inventada + fala com falante errado) / fala da verdade, em quadros de
 * 10 ms. O colar tira os quadros a menos de `colar` de uma fronteira da verdade; a sobreposição
 * conta. Os clusters casam com as pessoas pela atribuição que mais coincide.
 */
export function der(verdade: readonly Turno[], hipotese: readonly Turno[], colar = COLAR_S) {
  const fim = Math.max(0, ...verdade.map((t) => t.fim), ...hipotese.map((t) => t.fim));
  const fronteiras = verdade.flatMap((t) => [t.inicio, t.fim]).sort((a, b) => a - b);
  let borda = 0;
  const referencia = atividade(verdade);
  const resultado = atividade(hipotese);
  let total = 0;
  let perdida = 0;
  let inventada = 0;
  let pareadas = 0;
  const juntos = new Map<string, Map<string, number>>();
  for (let i = 0; i * PASSO_S < fim; i++) {
    const t = (i + 0.5) * PASSO_S;
    while (borda < fronteiras.length && t - fronteiras[borda]! >= colar) borda++;
    if (borda < fronteiras.length && Math.abs(t - fronteiras[borda]!) < colar) continue;
    const ref = referencia(t);
    const hip = resultado(t);
    total += ref.size;
    perdida += Math.max(0, ref.size - hip.size);
    inventada += Math.max(0, hip.size - ref.size);
    pareadas += Math.min(ref.size, hip.size);
    for (const h of hip.keys()) {
      let linha = juntos.get(h);
      if (!linha) {
        linha = new Map();
        juntos.set(h, linha);
      }
      for (const r of ref.keys()) linha.set(r, (linha.get(r) ?? 0) + 1);
    }
  }
  const clusters = [...new Set(hipotese.map((t) => t.falante))];
  const pessoas = [...new Set(verdade.map((t) => t.falante))];
  // O total da atribuição já soma os acertos de todos os quadros, inclusive nas sobreposições.
  const { mapa, total: certas } = melhorAtribuicao(clusters, pessoas, (c, p) => juntos.get(c)?.get(p) ?? 0);
  const trocada = pareadas - certas;
  const pct = (n: number) => (total ? Math.round((n / total) * 10000) / 100 : 0);
  return { der: pct(perdida + inventada + trocada), perdida: pct(perdida), inventada: pct(inventada), trocada: pct(trocada), falaS: Math.round(total * PASSO_S), mapa };
}

/** A trilha de cada falante da verdade no formato antigo do bench do pipeline (A, B, C sem trilha). */
const TRILHA_PADRAO: Record<string, string> = { A: 'mic', B: 'sistema', C: 'sistema' };

export function trilhaDe(frase: Frase, modo: string): string | undefined {
  return frase[4] ?? (modo === 'online' ? TRILHA_PADRAO[frase[0]] : 'mic');
}

/**
 * WER por trilha, acerto de falante (cada palavra, no tempo dela, contra a fala da verdade) e DER
 * dos turnos da diarização, nas trilhas diarizadas.
 */
export function qualidade(
  transcricao: { segmentos: readonly SegmentoTranscrito[] },
  verdade: readonly Frase[],
  modo: string,
  turnos: Partial<Record<string, readonly { speaker: number; startMs: number; endMs: number }[]>> = {},
) {
  const wer: Record<string, { wer: number; refWords: number; hypWords: number }> = {};
  const speakers: Record<string, { accuracy: number | null; words: number; clusters: number; truthSpeakers: number; map: Record<string, string>; unmatched: number }> = {};
  const diarizacao: Record<string, ReturnType<typeof der>> = {};
  for (const trilha of ['mic', 'sistema']) {
    const frases = verdade.filter((f) => trilhaDe(f, modo) === trilha);
    const segs = transcricao.segmentos.filter((s) => s.trilha === trilha);
    if (!frases.length && !segs.length) continue;
    const ref = frases.flatMap((f) => normalizar(f[3] ?? ''));
    const hip = segs.flatMap((s) => normalizar(s.texto));
    if (ref.length) wer[trilha] = { wer: Math.round((distancia(ref, hip) / ref.length) * 10000) / 100, refWords: ref.length, hypWords: hip.length };
    const hipTurnos = turnos[trilha]?.map((t) => ({ falante: `${trilha}:${t.speaker}`, inicio: t.startMs / 1000, fim: t.endMs / 1000 }));
    if (hipTurnos && frases.length) diarizacao[trilha] = der(frases.map((f) => ({ falante: f[0], inicio: f[1], fim: f[2] })), hipTurnos);

    const palavras = segs
      .filter((s) => /:\d+$/.test(s.falante))
      .flatMap((s) => s.palavras.map((w) => ({ at: (w.inicioMs + w.fimMs) / 2000, falante: s.falante })));
    if (!palavras.length) continue;
    const juntos = new Map<string, number>();
    let cobertas = 0;
    for (const w of palavras) {
      // A folga só desempata palavras nas pausas. Na fronteira vale a fala que começa ali.
      let frase: Frase | undefined;
      let menor = Infinity;
      for (const f of frases) {
        if (w.at >= f[1] && w.at < f[2]) {
          frase = f;
          break;
        }
        const distancia = Math.max(f[1] - w.at, w.at - f[2]);
        if (distancia <= FOLGA_PALAVRA_S && distancia < menor) {
          frase = f;
          menor = distancia;
        }
      }
      if (!frase) continue;
      cobertas++;
      const chave = `${w.falante}|${frase[0]}`;
      juntos.set(chave, (juntos.get(chave) ?? 0) + 1);
    }
    const clusters = [...new Set(palavras.map((w) => w.falante))];
    const pessoas = [...new Set(frases.map((f) => f[0]))];
    const { total, mapa } = melhorAtribuicao(clusters, pessoas, (c, p) => juntos.get(`${c}|${p}`) ?? 0);
    speakers[trilha] = {
      accuracy: cobertas ? Math.round((total / cobertas) * 10000) / 100 : null,
      words: cobertas,
      clusters: clusters.length,
      truthSpeakers: pessoas.length,
      map: mapa,
      unmatched: palavras.length - cobertas,
    };
  }
  return { wer, speakers, der: diarizacao };
}

/**
 * Quanto da fala dos outros sai como "Você": as palavras do usuário na transcrição que caem num
 * tempo em que outra pessoa falava e ele não, sobre o total de palavras dos outros.
 */
export function vazamentoDeEco(transcricao: { segmentos: readonly SegmentoTranscrito[] }, verdade: readonly Frase[], usuario: string) {
  const dentro = (f: Frase, at: number) => at >= f[1] - FOLGA_PALAVRA_S && at <= f[2] + FOLGA_PALAVRA_S;
  const vazadas = transcricao.segmentos
    .filter((s) => s.falante === 'voce')
    .flatMap((s) => s.palavras)
    .filter((w) => {
      const at = (w.inicioMs + w.fimMs) / 2000;
      return !verdade.some((f) => f[0] === usuario && dentro(f, at)) && verdade.some((f) => f[0] !== usuario && dentro(f, at));
    }).length;
  const dosOutros = verdade.filter((f) => f[0] !== usuario).reduce((n, f) => n + normalizar(f[3] ?? '').length, 0);
  return { vazadas, dosOutros, pct: dosOutros ? Math.round((vazadas / dosOutros) * 10000) / 100 : 0 };
}
