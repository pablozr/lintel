import { beforeEach, expect, it } from 'vitest';
import type { ArtifactsDeps } from '../ports';
import { decideCoverage } from './decide-coverage';
import { loadCoverage } from './load-coverage';
import { refreshStage } from './refresh-stage';

const M = '2026-12-10-1400';
const origin = (t: string, falante = 'Helena') => `origem: { reuniao: ${M}, t: "${t}", falante: ${falante} }`;
const item = (id: string, t: string) => `  - { id: ${id}, texto: O sistema deve ajudar., criterios: [Ajuda.], ${origin(t)} }\n`;
const REQUIREMENTS = `projeto: Loja\nfuncionais:\n${item('RF-01', '00:10')}`;
const COVERAGE = `falas:
  - { pedido: Avisar de pedido parado., ${origin('1:01:05')} }
  - { pedido: Mandar a lista do mês., ${origin('00:40')} }
`;
const DECISIONS = 'projeto/falas-sem-requisito.yaml';

let disk: Map<string, string>;
let commits: string[][];
let deps: ArtifactsDeps;

beforeEach(() => {
  disk = new Map([['requisitos/requisitos.yaml', REQUIREMENTS], ['requisitos/cobertura.yaml', COVERAGE]]);
  commits = [];
  deps = {
    stages: { stage: async () => ({ dir: 'C:/p' }) },
    files: {
      read: async (_dir: string, path: string) => disk.get(path) ?? null,
      write: async (_dir: string, path: string, text: string) => void disk.set(path, text),
      meetingSegments: async () =>
        new Map([[M, ['00:10', '00:40', '1:01:05'].map((clock) => ({ clock, speaker: 'Helena', text: `Fala de ${clock}.` }))]]),
    },
    commits: { commit: async (_dir: string, paths: string[]) => void commits.push(paths) },
  } as unknown as ArtifactsDeps;
});

const load = () => loadCoverage(deps, 'C:/p');
const speech = (time: string) => ({ meeting: M, time });
const times = (gaps: readonly { time: string }[]) => gaps.map((g) => g.time);

it('lista as falas na ordem da reunião, com o que foi dito', async () => {
  const view = await load();
  expect(view).toMatchObject({ ready: true, searched: true, problems: [], dismissed: [] });
  expect(times(view.gaps)).toEqual(['00:40', '1:01:05']);
  expect(view.gaps[0]).toEqual({ meeting: M, time: '00:40', speaker: 'Helena', quote: 'Fala de 00:40.', request: 'Mandar a lista do mês.', asked: false });
});

it('sem requisitos não há o que comparar, e sem procurar a lista é vazia', async () => {
  disk.delete('requisitos/cobertura.yaml');
  expect(await load()).toMatchObject({ ready: true, searched: false, gaps: [], problems: [] });
  disk.delete('requisitos/requisitos.yaml');
  expect((await load()).ready).toBe(false);
});

it('fala que não existe ou se repete volta ao agente e não aparece', async () => {
  disk.set('requisitos/cobertura.yaml', `${COVERAGE}  - { pedido: Outro., ${origin('09:99')} }\n  - { pedido: De novo., ${origin('00:40')} }\n`);
  expect(times((await load()).gaps)).toEqual(['00:40', '1:01:05']);
  const { problems } = await refreshStage(deps, 'requisitos', 'C:/p', 'cobertura');
  expect(problems).toHaveLength(2);
  expect(problems[0]).toContain('09:99');
  expect(problems[1]).toContain('duas vezes');
});

it('entrada sem origem diz o que falta', async () => {
  disk.set('requisitos/cobertura.yaml', 'falas:\n  - { pedido: Algo. }\n');
  expect((await load()).problems[0]).toContain('falta a origem');
});

it('descartar tira da lista num commit só da decisão, e continua valendo quando o agente procura de novo', async () => {
  const view = await decideCoverage(deps, 'p', [speech('00:40')], 'nao');
  expect(times(view.gaps)).toEqual(['1:01:05']);
  expect(times(view.dismissed)).toEqual(['00:40']);
  expect(commits).toEqual([[DECISIONS]]);

  disk.set('requisitos/cobertura.yaml', 'falas: []');
  expect(times((await load()).dismissed)).toEqual(['00:40']);
  disk.set('requisitos/cobertura.yaml', COVERAGE);
  expect(times((await decideCoverage(deps, 'p', [speech('00:40')], null)).gaps)).toEqual(['00:40', '1:01:05']);
});

it('repetir a decisão depois de um commit que falhou tenta o commit de novo', async () => {
  const { commit } = deps.commits;
  deps.commits.commit = async () => Promise.reject(new Error('index.lock'));
  await expect(decideCoverage(deps, 'p', [speech('00:40')], 'nao')).rejects.toThrow('index.lock');
  deps.commits.commit = commit;
  await decideCoverage(deps, 'p', [speech('00:40')], 'nao');
  expect(commits).toEqual([[DECISIONS]]);
});

it('a fala pedida fica marcada até um item novo citá-la', async () => {
  expect((await decideCoverage(deps, 'p', [speech('00:40')], 'criar')).gaps.map((g) => g.asked)).toEqual([true, false]);
  disk.set('requisitos/requisitos.yaml', REQUIREMENTS + item('RF-02', '00:40'));
  expect(times((await load()).gaps)).toEqual(['1:01:05']);
});

it('fala que já tinha um item, com um segundo pedido, só sai quando ganha outro item', async () => {
  disk.set('requisitos/requisitos.yaml', REQUIREMENTS + item('RF-02', '00:40'));
  expect(times((await load()).gaps)).toContain('00:40');
  expect(times((await decideCoverage(deps, 'p', [speech('00:40')], 'criar')).gaps)).toContain('00:40');
  disk.set('requisitos/requisitos.yaml', REQUIREMENTS + item('RF-02', '00:40') + item('RF-03', '00:40'));
  expect(times((await load()).gaps)).not.toContain('00:40');
});

it('não grava por cima de um arquivo de decisões quebrado, nem decide fala fora da lista', async () => {
  await expect(decideCoverage(deps, 'p', [speech('00:10')], 'nao')).rejects.toThrow('não está mais na lista');
  disk.set(DECISIONS, 'falas: [');
  await expect(decideCoverage(deps, 'p', [speech('00:40')], 'nao')).rejects.toThrow('está com erro');
  expect(disk.get(DECISIONS)).toBe('falas: [');
  expect(commits).toEqual([]);
});
