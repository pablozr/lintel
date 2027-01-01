// PowerShell: $env:LINTEL_BENCH="60,600,3"; npm test -- transcript-reads --disableConsoleIntercept
// Reuniões, falas por reunião e repetições. Cada fala tem 12 palavras.
// Acrescente ",integral" para medir o custo de abrir todas as transcrições em cada chamada.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { stringify } from 'yaml';
import { FsArtifactFiles } from './fs-artifact-files';
import { loadCoverage } from '../usecases/load-coverage';
import { loadRoadmap } from '../usecases/load-roadmap';
import { refreshRequirements } from '../usecases/refresh-requirements';
import { loadRequirementsChange } from '../usecases/load-requirements-change';

class Files extends FsArtifactFiles {
  reads = 0;
  override async read(dir: string, path: string) {
    if (path.endsWith('transcricao.json')) this.reads++;
    return super.read(dir, path);
  }
}

const config = process.env['LINTEL_BENCH'];
it('produz os mesmos resultados da leitura integral com nenhuma, uma ou todas as reuniões citadas', async () => {
  const [count = 4, size = 2, runs = 1] = config?.split(',').slice(0, 3).map(Number) ?? [];
  const integral = config?.endsWith(',integral');
  const dir = await mkdtemp(join(tmpdir(), 'lintel-bench-'));
  const files = new Files();
  if (integral) {
    const readAll = files.meetingSegments.bind(files);
    files.meetingSegments = (root) => readAll(root);
  }
  try {
    const segmentos = Array.from({ length: size }, (_, i) => {
      const inicioMs = 3000 * i;
      const palavras = Array.from({ length: 12 }, (_, j) => ({
        inicioMs: inicioMs + j * 250, fimMs: inicioMs + j * 250 + 240, texto: ' teste',
      }));
      return { inicioMs, fimMs: inicioMs + 3000, texto: ' teste'.repeat(12), falante: 'outros', palavras };
    });
    const json = JSON.stringify({ segmentos }, null, 2);
    if (config) console.log(count, 'reuniões de', json.length, 'bytes');
    for (let i = 0; i < count; i++) await files.write(dir, `reunioes/m${i}/transcricao.json`, json);
    const all = await files.meetingSegments(dir);
    const eager = new FsArtifactFiles();
    eager.meetingSegments = async () => all;
    const versions = [{ hash: 'h', date: '', message: '', approval: { version: 1, date: '', by: 'Ana' } }];
    const deps = {
      files,
      stages: { dir: async () => dir, stage: async () => ({ dir, projectName: 'Loja', versions }) },
      commits: { tracked: async () => [], ignored: async () => [], read: async () => '{}', commit: async () => undefined },
    };
    for (const n of [0, 1, count]) {
      const funcionais = Array.from({ length: n }, (_, i) => ({
        id: `RF-${String(i + 1).padStart(2, '0')}`, texto: 'O sistema deve listar.', origem: { reuniao: `m${i}`, t: '00:00' },
      }));
      await files.write(dir, 'requisitos/requisitos.yaml', stringify({ funcionais }));
      if (n) {
        await files.write(dir, 'arquitetura/decisoes.yaml', stringify({ componentes: [], chokepoints: [], decisoes: [{
          id: 'D-01', titulo: 'Base', decisao: 'SQL', motivo: 'Busca', requisitos: funcionais.map((r) => r.id),
          nos: ['api'], alternativas: [{ opcao: 'Arquivo', descartada_porque: 'Busca' }],
          tradeoffs: ['Custo'], fontes: [{ titulo: 'Doc', url: 'https://example.org' }],
        }] }));
        await files.write(dir, 'adr/adrs.yaml', stringify({ modo: 'completo', adrs: [{ numero: '0001', decisoes: ['D-01'],
          titulo: 'Base', estado: 'aceita', data: '2026-12-22', contexto: 'Busca', decisao: 'SQL',
          alternativas: [{ opcao: 'Arquivo', porque: 'Busca' }], consequencias: ['Custo'], }] }));
      }
      const operations = { loadRoadmap, refreshRequirements, loadRequirementsChange, ...(n ? {} : { loadCoverage }) };
      for (const [name, run] of Object.entries(operations)) {
        const md = 'requisitos/requisitos.md';
        if (run === refreshRequirements) await files.write(dir, md, '');
        const expected = await run({ ...deps, files: eager }, dir);
        const markdown = await files.read(dir, md);
        const times = [];
        for (let i = 0; i < runs; i++) {
          if (run === refreshRequirements) await files.write(dir, md, '');
          files.reads = 0;
          const start = performance.now();
          const view = await run(deps, dir);
          times.push(performance.now() - start);
          expect(files.reads).toBe(integral || run === loadCoverage ? count : n);
          expect(view).toEqual(expected);
          if (run === refreshRequirements) expect(await files.read(dir, md)).toBe(markdown);
          if ('adrs' in view && n) expect(view.adrs[0]?.origins.filter((o) => o.speech)).toHaveLength(n);
          if ('ready' in view) expect(view.ready).toBe(true);
        }
        if (config) console.log(n, name, files.reads, 'leituras', times.sort((a, b) => a - b)[Math.floor(runs / 2)]?.toFixed(1), 'ms');
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 600_000);

it('confere todas as origens mesmo com IDs repetidos e só abre pastas reais com nome exato', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lintel-origens-'));
  const files = new Files();
  try {
    const fala = (texto: string) => ({ inicioMs: 0, fimMs: 500, falante: 'outros', texto });
    const json = JSON.stringify({ segmentos: [fala('primeira'), fala('segunda')] });
    for (const name of ['a', 'b', 'c', 'd', 'extra']) await files.write(dir, `reunioes/${name}/transcricao.json`, json);
    await files.write(dir, 'reunioes/erro/transcricao.json', '{');
    await files.write(dir, 'fora/transcricao.json', json);
    const item = (reuniao: string) => ({ id: 'RF-01', origem: { reuniao, t: '00:00' } });
    await files.write(dir, 'requisitos/requisitos.yaml', stringify({
      funcionais: ['a', 'b', 'a', '../fora', 'EXTRA', 'erro', 'ausente'].map(item),
      perguntas: [item('c')],
      removidos: [item('d')],
    }));
    const result = await refreshRequirements({ files }, dir);
    expect(files.reads).toBe(5);
    const md = await files.read(dir, 'requisitos/requisitos.md');
    expect(md?.match(/"primeira"/g)).toHaveLength(3);
    expect(md).not.toContain('segunda');
    const missing = result.problems.filter((p) => p.includes('não existe ou não tem transcrição'));
    expect(missing).toHaveLength(4);
    for (const name of ['../fora', 'EXTRA', 'erro', 'ausente']) expect(missing.join()).toContain(name);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
