// Cenários 1 a 3: os roteiros do dataset falados por vozes sintéticas, pela chamada ou na sala.
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { lerFalas, linhaDoTempo, montarOnline, montarPresencial, type Posta } from './cena';
import { opus, prepararVozes, sintetizar, VOZES, type VozId } from './fontes';
import { vazamentoDeEco } from './metricas';
import { gravarReuniao, guardarVerdade, transcrever, type Ambiente, type Rodada } from './pipeline';

const SEMENTE = 1;
const CASOS_ONLINE = ['online-2p', 'online-3p'];

interface Meta {
  modo: 'online' | 'presencial';
  participantes: { nome: string; trilha: 'mic' | 'sistema' }[];
}

export interface Caso {
  caso: string;
  usuario: string;
  vozes: Record<string, VozId>;
  postas: Posta[];
}

/** O roteiro do caso, com uma voz por participante, na ordem do `meta.yaml`. */
export async function falarCaso(amb: Ambiente, caso: string): Promise<Caso> {
  await prepararVozes(amb.cache);
  const pasta = join(amb.raiz, 'evals', 'dataset', caso);
  const meta = parse(readFileSync(join(pasta, 'meta.yaml'), 'utf8')) as Meta;
  if (meta.participantes.length > VOZES.length) throw new Error(`${caso}: mais participantes que vozes.`);
  const usuario = meta.participantes.find((p) => p.trilha === 'mic')!.nome;
  const vozes = Object.fromEntries(meta.participantes.map((p, i) => [p.nome, VOZES[i]!.id]));
  const falas = lerFalas(JSON.parse(readFileSync(join(pasta, 'transcricao-ref.json'), 'utf8')) as Parameters<typeof lerFalas>[0], usuario);
  console.log(`${caso}: sintetizando ${falas.length} falas`);
  const clipes = sintetizar(amb.cache, amb.raiz, falas.map((f) => ({ voz: vozes[f.falante]!, texto: f.texto })));
  return { caso, usuario, vozes, postas: linhaDoTempo(falas, clipes) };
}

const minutos = (postas: readonly Posta[]) => Math.round((postas.at(-1)!.fim / 60) * 10) / 10;

function resumo(r: Rodada) {
  return { wer: r.quality.wer, falante: r.quality.speakers, der: r.quality.der, eco: r.echo, segundosDeProcessamento: Math.round(r.totalMs / 1000) };
}

function pasta(amb: Ambiente, cenario: string, caso: string): string {
  const dir = join(amb.cache, 'reunioes', cenario, caso);
  rmSync(dir, { recursive: true, force: true });
  return dir;
}

export async function onlineFone(amb: Ambiente) {
  const casos = [];
  for (const nome of CASOS_ONLINE) {
    const c = await falarCaso(amb, nome);
    const cena = montarOnline(c.postas, { eco: false, semente: SEMENTE, codec: (x) => opus(x, amb.cache) });
    const reuniao = gravarReuniao(pasta(amb, 'online-fone', nome), '2026-01-05-1000', cena, 'online', true);
    const r = transcrever(amb, reuniao, `online-fone-${nome}`);
    guardarVerdade(amb, reuniao, `online-fone-${nome}`);
    casos.push({ caso: nome, minutos: minutos(c.postas), vozes: c.vozes, ...resumo(r), vazamento: vazamentoDeEco(r.transcricao, cena.verdade, c.usuario) });
  }
  return { casos };
}

export async function onlineSemFone(amb: Ambiente) {
  const casos = [];
  for (const nome of CASOS_ONLINE) {
    const c = await falarCaso(amb, nome);
    const cena = montarOnline(c.postas, { eco: true, semente: SEMENTE, codec: (x) => opus(x, amb.cache) });
    const reuniao = gravarReuniao(pasta(amb, 'online-sem-fone', nome), '2026-01-05-1000', cena, 'online', false);
    const medir = (r: Rodada) => ({ ...resumo(r), vazamento: vazamentoDeEco(r.transcricao, cena.verdade, c.usuario) });
    const com = medir(transcrever(amb, reuniao, `online-sem-fone-${nome}`));
    const sem = medir(transcrever(amb, reuniao, `online-sem-fone-${nome}-sem-cancelar`, ['--sem-eco']));
    guardarVerdade(amb, reuniao, `online-sem-fone-${nome}`);
    casos.push({ caso: nome, minutos: minutos(c.postas), comCancelamento: com, semCancelamento: sem });
  }
  return { casos };
}

export async function presencial(amb: Ambiente) {
  const c = await falarCaso(amb, 'presencial-3p');
  const cena = montarPresencial(c.postas, SEMENTE);
  const reuniao = gravarReuniao(pasta(amb, 'presencial-3p', 'presencial-3p'), '2026-01-05-1000', cena, 'presencial', false);
  const r = transcrever(amb, reuniao, 'presencial-3p');
  guardarVerdade(amb, reuniao, 'presencial-3p');
  return { casos: [{ caso: 'presencial-3p', minutos: minutos(c.postas), vozes: c.vozes, ...resumo(r) }] };
}
