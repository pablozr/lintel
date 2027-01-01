import { expect, it } from 'vitest';
import type { ArtifactsDeps } from '../ports';
import { refreshStage } from './refresh-stage';

it('confere os cartões contra os requisitos do projeto, sem regerar nada', async () => {
  const disk = new Map<string, string>();
  const deps = { files: { read: async (_dir: string, path: string) => disk.get(path) ?? null } } as unknown as Pick<ArtifactsDeps, 'files'>;
  const check = () => refreshStage(deps, 'requisitos', 'C:/p', 'estresse');
  expect((await check()).problems).toEqual(['Falta um requisitos/requisitos.yaml válido.']);
  disk.set('requisitos/requisitos.yaml', 'projeto: Loja\nfuncionais:\n  - { id: RF-01, texto: O sistema deve abrir., criterios: [Abre.] }\n');
  expect((await check()).problems).toEqual(['Falta o requisitos/estresse.yaml.']);
  disk.set('requisitos/estresse.yaml', 'cartoes:\n  - { cenario: A luz acaba., alvo: RF-02, muda: Algo., sugestao: Algo. }\n');
  expect(await check()).toEqual({ written: [], problems: [expect.stringContaining('RF-02')], reviewFindings: null, next: null });
});
