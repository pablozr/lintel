// Grava uma reunião montada como o app a gravaria e roda a passada final de verdade nela, pelo
// bench-pipeline (que abre o Electron).
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { qualidade, SegmentoTranscrito } from './metricas';
import type { Cena } from './cena';
import { TAXA, wav } from './sinal';

export interface Ambiente {
  raiz: string;
  cache: string;
  /** Onde ficam os resultados em JSON e o relatório. */
  saida: string;
  modelos: string;
}

export interface Reuniao {
  projeto: string;
  id: string;
}

export function gravarReuniao(projeto: string, id: string, cena: Cena, modo: 'online' | 'presencial', fone: boolean): Reuniao {
  const dir = join(projeto, 'reunioes', id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'mic.wav'), wav(cena.mic));
  if (cena.sistema) writeFileSync(join(dir, 'sistema.wav'), wav(cena.sistema));
  const inicio = '2026-01-05T13:00:00.000Z';
  writeFileSync(
    join(dir, 'meta.yaml'),
    `id: "${id}"\nmode: ${modo}\nheadphones: ${fone}\nmicLabel: bench\nstartedAt: "${inicio}"\nendedAt: "${inicio}"\ndurationSec: ${Math.round(cena.mic.length / TAXA)}\ninterrupted: false\n`,
  );
  writeFileSync(join(dir, 'verdade.json'), JSON.stringify(cena.verdade));
  return { projeto, id };
}

export interface Rodada {
  quality: ReturnType<typeof qualidade>;
  echo: boolean;
  totalMs: number;
  speechMs: number;
  transcricao: { segmentos: SegmentoTranscrito[] };
}

export function transcrever(amb: Ambiente, reuniao: Reuniao, nome: string, opcoes: string[] = []): Rodada {
  const resultado = join(amb.saida, 'rodadas', `${nome}.json`);
  mkdirSync(join(amb.saida, 'rodadas'), { recursive: true });
  const verdade = join(reuniao.projeto, 'reunioes', reuniao.id, 'verdade.json');
  console.log(`\n== Passada final: ${nome}`);
  const r = spawnSync(
    process.execPath,
    [join(amb.raiz, 'scripts', 'bench-pipeline.mjs'), reuniao.projeto, reuniao.id, '--modelos', amb.modelos, '--verdade', verdade, '--saida', resultado, ...opcoes],
    { cwd: amb.raiz, stdio: 'inherit' },
  );
  if (r.status !== 0 || !existsSync(resultado)) throw new Error(`A passada final de ${nome} falhou (código ${r.status}).`);
  return {
    ...(JSON.parse(readFileSync(resultado, 'utf8')) as Omit<Rodada, 'transcricao'>),
    transcricao: JSON.parse(readFileSync(resultado.replace(/\.json$/, '.transcricao.json'), 'utf8')) as Rodada['transcricao'],
  };
}

/** A transcrição ao lado da verdade, para quem quiser conferir uma falha. Fica no cache. */
export function guardarVerdade(amb: Ambiente, reuniao: Reuniao, nome: string): void {
  copyFileSync(join(reuniao.projeto, 'reunioes', reuniao.id, 'verdade.json'), join(amb.saida, 'rodadas', `${nome}.verdade.json`));
}
