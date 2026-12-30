import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GitRepo } from '../../../platform/git';
import { GitProjectStore } from '../adapters/git-project-store';
import { approveCurrentState, currentStateApproval } from './current-state-approval';

const store = new GitProjectStore();
const deps = { store };
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'lintel-atual-'));
  await new GitRepo(dir).init({ anonymous: true });
  await writeFile(join(dir, 'projeto.yaml'), 'nome: x\n');
  await new GitRepo(dir).commitAll('início');
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

async function write(text: string): Promise<void> {
  await mkdir(join(dir, 'atual'), { recursive: true });
  await writeFile(join(dir, 'atual', 'diagrama.mmd'), text);
}

describe('aprovação do estado atual', () => {
  it('não aprova o que não existe', async () => {
    await expect(approveCurrentState(deps, dir, 'Ana')).rejects.toThrow('ainda não foi gerado');
    expect(await currentStateApproval(deps, dir)).toBeNull();
  });

  it('marca a versão com nome, grava o que estava pendente e não cria tag de etapa', async () => {
    await write('flowchart LR\n');
    await approveCurrentState(deps, dir, '  Ana   Teste ');
    expect(await currentStateApproval(deps, dir)).toMatchObject({ version: 1, by: 'Ana Teste', upToDate: true });
    expect(await new GitRepo(dir).tags()).toEqual(['atual-aprovado-v1']);
    expect(await store.approvals(dir)).toEqual([]);
  });

  it('mudar o estado atual, mesmo sem versão, derruba a aprovação; aprovar de novo sobe o número', async () => {
    await write('flowchart LR\n');
    await approveCurrentState(deps, dir, 'Ana');
    await expect(approveCurrentState(deps, dir, 'Ana')).rejects.toThrow('já está aprovada (v1)');
    await write('flowchart TB\n');
    expect((await currentStateApproval(deps, dir))!.upToDate).toBe(false);
    await approveCurrentState(deps, dir, 'Bia');
    expect(await currentStateApproval(deps, dir)).toMatchObject({ version: 2, by: 'Bia', upToDate: true });
  });

  it('exige o nome de quem aprova', async () => {
    await write('flowchart LR\n');
    await expect(approveCurrentState(deps, dir, ' ')).rejects.toThrow('Diga quem aprovou.');
  });
});
