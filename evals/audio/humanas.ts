// Cenários 4 e 5, com fala humana do MLS português (leitura de audiolivro): a segunda reunião com
// as mesmas pessoas e a calibração dos limiares. Os centroides ficam só no banco temporário.
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FsMeetingFiles } from '../../src/main/modules/meetings/adapters/fs-meeting-files';
import { SqliteVoiceStore } from '../../src/main/modules/meetings/adapters/sqlite-voice-store';
import type { MeetingsDeps } from '../../src/main/modules/meetings/ports';
import { nameSpeakers } from '../../src/main/modules/meetings/usecases/name-speakers';
import { readTranscript } from '../../src/main/modules/meetings/usecases/read-transcript';
import type { Cena } from './cena';
import { audiosMls, indiceMls, opus, type TrechoMls } from './fontes';
import type { Frase } from './metricas';
import { gravarReuniao, transcrever, type Ambiente, type Reuniao, type Rodada } from './pipeline';
import { aleatorio, comNivel, ruido, somar, TAXA, wav } from './sinal';

const SEMENTE = 4;

interface Pessoa {
  id: string;
  /** Os capítulos, do que tem mais áudio ao que tem menos, cada um com as falas em ordem. */
  capitulos: TrechoMls[][];
}

const segundos = (ts: readonly TrechoMls[]) => ts.reduce((s, t) => s + t.segundos, 0);

async function pessoas(amb: Ambiente, minimoS: number): Promise<Pessoa[]> {
  const indice = await indiceMls(amb.cache);
  const porFalante = new Map<string, Map<string, TrechoMls[]>>();
  for (const t of indice) {
    const capitulos = porFalante.get(t.falante) ?? new Map<string, TrechoMls[]>();
    capitulos.set(t.capitulo, [...(capitulos.get(t.capitulo) ?? []), t]);
    porFalante.set(t.falante, capitulos);
  }
  return [...porFalante]
    .map(([id, capitulos]) => ({
      id,
      capitulos: [...capitulos.values()]
        .filter((c) => segundos(c) >= minimoS)
        .map((c) => c.sort((a, b) => a.id.localeCompare(b.id)))
        .sort((a, b) => segundos(b) - segundos(a)),
    }))
    .filter((p) => p.capitulos.length > 0)
    .sort((a, b) => Number(a.id) - Number(b.id));
}

/** As falas do começo do capítulo até somar `ate` segundos. */
function ate(capitulo: readonly TrechoMls[], limite: number): TrechoMls[] {
  const out: TrechoMls[] = [];
  for (const t of capitulo) {
    if (segundos(out) >= limite) break;
    out.push(t);
  }
  return out;
}

function embaralhar<T>(lista: readonly T[], semente: number): T[] {
  const r = aleatorio(semente);
  const out = [...lista];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

// ---------------------------------------------------------------- cenário 4: segunda reunião

const GRUPOS = 4;
const POR_GRUPO = 3;
const POR_PESSOA_S = 70;
const TURNO_S = 14;
const PAUSA_S = 0.7;

/** Uma reunião em turnos alternados, cada um feito de falas seguidas do capítulo até ~14 s. */
function reuniaoHumana(amb: Ambiente, quem: { nome: string; falas: TrechoMls[] }[], audios: Map<string, Float32Array>, modo: 'online' | 'presencial', semente: number): Cena {
  const filas = quem.map((q) => {
    const turnos: TrechoMls[][] = [];
    for (const t of q.falas) {
      const ultimo = turnos.at(-1);
      if (ultimo && segundos(ultimo) < TURNO_S) ultimo.push(t);
      else turnos.push([t]);
    }
    return { nome: q.nome, turnos };
  });
  const partes: { nome: string; audio: Float32Array; texto: string; em: number }[] = [];
  let em = 1;
  for (let rodada = 0; filas.some((f) => f.turnos[rodada]); rodada++) {
    for (const f of filas) {
      for (const t of f.turnos[rodada] ?? []) {
        const audio = comNivel(audios.get(t.id)!, modo === 'online' ? -22 : -25);
        partes.push({ nome: f.nome, audio, texto: t.texto, em });
        em += audio.length / TAXA;
      }
      if (f.turnos[rodada]) em += PAUSA_S;
    }
  }
  const n = Math.ceil((em + 1) * TAXA);
  const trilha = modo === 'online' ? 'sistema' : 'mic';
  const falada = new Float32Array(n);
  for (const p of partes) somar(falada, p.audio, Math.round(p.em * TAXA));
  const verdade: Frase[] = partes.map((p) => [p.nome, p.em, p.em + p.audio.length / TAXA, p.texto, trilha]);
  const mic = ruido(n, -55, semente);
  if (modo === 'online') return { mic, sistema: opus(falada, amb.cache), verdade };
  somar(mic, falada, 0);
  return { mic, verdade };
}

interface Contagem {
  /** Voltaram à segunda reunião com a voz salva. */
  voltaram: number;
  preenchidoCerto: number;
  perguntaCerta: number;
  preenchidoErrado: number;
  perguntaErrada: number;
  semSugestao: number;
  /** A pessoa nova recebendo o nome de outra: preenchido (acima do limiar alto) ou perguntado. */
  novoPreenchido: number;
  novoPerguntado: number;
  novos: number;
  /** Clusters a mais, sem pessoa da verdade, que receberam um nome. */
  extraPreenchido: number;
  extraPerguntado: number;
  porApresentacao: number;
}

export async function segundaReuniao(amb: Ambiente) {
  const lista = await pessoas(amb, 60);
  const comDois = embaralhar(lista.filter((p) => p.capitulos.length >= 2), SEMENTE);
  const usados = comDois.slice(0, GRUPOS * POR_GRUPO);
  if (usados.length < GRUPOS * POR_GRUPO) throw new Error(`Só ${comDois.length} falantes com dois capítulos de 60 s.`);
  const novatos = embaralhar(lista.filter((p) => !usados.includes(p)), SEMENTE + 1).slice(0, GRUPOS);
  const falasDe = (p: Pessoa, capitulo: number) => ate(p.capitulos[capitulo]!, POR_PESSOA_S);
  const audios = await audiosMls(
    amb.cache,
    [...usados.flatMap((p) => [...falasDe(p, 0), ...falasDe(p, 1)]), ...novatos.flatMap((p) => falasDe(p, 0))],
    amb.cache,
  );

  const banco = join(amb.cache, 'tmp-vozes');
  rmSync(banco, { recursive: true, force: true });
  mkdirSync(banco, { recursive: true });
  const grupos = [];
  try {
    for (let g = 0; g < GRUPOS; g++) {
      const modo = g % 2 === 0 ? 'online' : 'presencial';
      const trio = usados.slice(g * POR_GRUPO, (g + 1) * POR_GRUPO);
      const novo = novatos[g]!;
      const projeto = join(amb.cache, 'reunioes', 'segunda-reuniao', `grupo-${g + 1}`);
      rmSync(projeto, { recursive: true, force: true });
      const arquivo = join(banco, `grupo-${g + 1}.sqlite`);
      const montar = (id: string, quem: { p: Pessoa; capitulo: number }[], semente: number) => {
        const cena = reuniaoHumana(amb, quem.map(({ p, capitulo }) => ({ nome: p.id, falas: falasDe(p, capitulo) })), audios, modo, semente);
        const reuniao = gravarReuniao(projeto, id, cena, modo, modo === 'online');
        const rodada = transcrever(amb, reuniao, `segunda-reuniao-g${g + 1}-${id}`, ['--vozes', arquivo]);
        // As chamadas da tela leem do projeto sintético. O benchmark trabalha em uma cópia.
        writeFileSync(join(projeto, 'reunioes', id, 'transcricao.json'), JSON.stringify(rodada.transcricao));
        return { reuniao, rodada };
      };
      const primeira = montar('2026-01-05-1000', trio.map((p) => ({ p, capitulo: 0 })), SEMENTE + g);
      const nomeados = await nomear(arquivo, primeira.reuniao, primeira.rodada);
      const segunda = montar('2026-01-12-1000', [...trio.map((p) => ({ p, capitulo: 1 })), { p: novo, capitulo: 0 }], SEMENTE + 10 + g);
      const conta = await conferir(arquivo, segunda.reuniao, segunda.rodada, new Set(nomeados), novo.id, trio.map((p) => p.id));
      grupos.push({
        grupo: g + 1,
        modo,
        primeira: { nomeados: nomeados.length, falante: primeira.rodada.quality.speakers, der: primeira.rodada.quality.der },
        segunda: { falante: segunda.rodada.quality.speakers, der: segunda.rodada.quality.der },
        ...conta,
      });
    }
  } finally {
    // Embedding de voz é biométrico: não sobrevive à medição.
    rmSync(banco, { recursive: true, force: true });
  }
  const total = grupos.reduce(
    (t, g) => {
      for (const k of Object.keys(t) as (keyof Contagem)[]) t[k] += g.contagem[k];
      return t;
    },
    zerada(),
  );
  return { grupos, total };
}

const zerada = (): Contagem => ({ voltaram: 0, preenchidoCerto: 0, perguntaCerta: 0, preenchidoErrado: 0, perguntaErrada: 0, semSugestao: 0, novoPreenchido: 0, novoPerguntado: 0, novos: 0, extraPreenchido: 0, extraPerguntado: 0, porApresentacao: 0 });

/** O pedaço de `MeetingsDeps` que ler a transcrição e dar nome usam. */
function deps(arquivo: string, projeto: string): { deps: MeetingsDeps; fechar: () => void } {
  const voices = new SqliteVoiceStore(arquivo);
  return {
    deps: {
      files: new FsMeetingFiles(),
      git: { commit: async () => {} },
      clock: { now: () => new Date() },
      diarizer: { model: 'nemo_en_titanet_small' },
      voices,
      projectDir: () => projeto,
    } as unknown as MeetingsDeps,
    // O armazenamento não tem `close`, e no Windows o arquivo aberto não se apaga.
    fechar: () => (voices as unknown as { db: { close(): void } }).db.close(),
  };
}

/** A pessoa de cada cluster pela verdade: o maior cluster de cada uma. */
function clustersDaVerdade(rodada: Rodada): Record<string, string> {
  return Object.assign({}, ...Object.values(rodada.quality.speakers).map((s) => s.map)) as Record<string, string>;
}

/** Dá nome pela mesma chamada da tela. O `projectDir` da passada é o que entra na chave da reunião. */
async function nomear(arquivo: string, reuniao: Reuniao, rodada: Rodada): Promise<string[]> {
  const d = deps(arquivo, reuniao.projeto);
  try {
    const nomes = clustersDaVerdade(rodada);
    await nameSpeakers(d.deps, { projectId: 'bench', meetingId: reuniao.id, names: nomes });
    return [...new Set(d.deps.voices.voices().map((v) => v.name))];
  } finally {
    d.fechar();
  }
}

async function conferir(arquivo: string, reuniao: Reuniao, rodada: Rodada, salvos: Set<string>, novo: string, trio: string[]) {
  const d = deps(arquivo, reuniao.projeto);
  try {
    const verdade = clustersDaVerdade(rodada);
    const { speakers } = await readTranscript(d.deps, 'bench', reuniao.id);
    const contagem = zerada();
    const clusterDe = (pessoa: string) => speakers.find((s) => verdade[s.id] === pessoa);
    for (const pessoa of trio.filter((p) => salvos.has(p))) {
      contagem.voltaram++;
      const s = clusterDe(pessoa)?.suggestion;
      if (!s || s.source !== 'voz') contagem.semSugestao++;
      else if (s.name === pessoa) contagem[s.sure ? 'preenchidoCerto' : 'perguntaCerta']++;
      else contagem[s.sure ? 'preenchidoErrado' : 'perguntaErrada']++;
    }
    contagem.novos = 1;
    const doNovo = clusterDe(novo)?.suggestion;
    if (doNovo?.source === 'voz') contagem[doNovo.sure ? 'novoPreenchido' : 'novoPerguntado']++;
    for (const s of speakers)
      if (s.nameable && !verdade[s.id] && s.suggestion?.source === 'voz') contagem[s.suggestion.sure ? 'extraPreenchido' : 'extraPerguntado']++;
    contagem.porApresentacao = speakers.filter((s) => s.suggestion?.source === 'apresentacao').length;
    return { contagem, clusters: speakers.filter((s) => s.nameable).length };
  } finally {
    d.fechar();
  }
}

// ---------------------------------------------------------------- cenário 5: calibração

const TRECHO_S = 20;
const TRECHOS_POR_PESSOA = 3;

export async function vozes(amb: Ambiente) {
  const lista = await pessoas(amb, 15);
  const escolha = lista.map((p) => ({ id: p.id, takes: p.capitulos.slice(0, TRECHOS_POR_PESSOA).map((c) => ate(c, TRECHO_S)) }));
  const audios = await audiosMls(amb.cache, escolha.flatMap((p) => p.takes.flat()), amb.cache);
  const pasta = join(amb.cache, 'tmp-vozes', 'calibracao');
  rmSync(pasta, { recursive: true, force: true });
  try {
    for (const p of escolha) {
      for (const canal of ['microfone', 'sistema']) mkdirSync(join(pasta, p.id, canal), { recursive: true });
      for (const [i, take] of p.takes.entries()) {
        const partes = take.map((t) => audios.get(t.id)!);
        const junto = new Float32Array(partes.reduce((s, x) => s + x.length, 0));
        partes.reduce((em, x) => (junto.set(x, em), em + x.length), 0);
        const voz = comNivel(junto, -23);
        writeFileSync(join(pasta, p.id, 'microfone', `${i + 1}.wav`), wav(voz));
        writeFileSync(join(pasta, p.id, 'sistema', `${i + 1}.wav`), wav(opus(voz, amb.cache)));
      }
    }
    const relatorio = join(amb.saida, 'calibracao.md');
    const r = spawnSync(process.execPath, [join(amb.raiz, 'scripts', 'calibrar-vozes.mjs'), pasta, '--modelos', amb.modelos, '--relatorio', relatorio], { cwd: amb.raiz, stdio: 'inherit' });
    if (r.status !== 0) throw new Error(`A calibração falhou (código ${r.status}).`);
    return {
      pessoas: escolha.length,
      comDoisCapitulos: escolha.filter((p) => p.takes.length >= 2).length,
      trechosPorCanal: escolha.reduce((s, p) => s + p.takes.length, 0),
      relatorio: readFileSync(relatorio, 'utf8'),
    };
  } finally {
    rmSync(join(amb.cache, 'tmp-vozes'), { recursive: true, force: true });
  }
}
