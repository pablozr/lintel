import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { BrowserWindow } from 'electron';
import { recoverRecordings } from '../modules/meetings';
import { GitRepo } from '../platform/git';
import type { Services } from './container';
import { approvePrevious, meeting, silence } from './smoke-fixture';
import { smokeUi } from './smoke-ui';

const MEETING = '2026-01-05-1000';

/**
 * Aprova, manda para um remoto local, clona, tira o original da frente e abre o clone pela tela,
 * num índice vazio, como em outra máquina. `pick` diz o que o seletor de pastas devolve.
 */
export async function cloneThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  services: Services,
  project: { id: string; dir: string },
  pick: (dir: string) => void,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click, text } = smokeUi(win, js, waitForInRenderer);
  const files: Record<string, string> = {
    ...meeting(MEETING, [{ inicioMs: 0, fimMs: 4000, falante: 'sistema:0', trilha: 'sistema', texto: 'Fala que veio pelo git', palavras: [] }]),
    // Ficha que foi para o git no meio de uma gravação.
    'reunioes/2026-01-06-1000/meta.yaml': 'id: 2026-01-06-1000\nmode: online\nstartedAt: 2026-01-06T10:00:00.000Z\nendedAt: null\n',
    'ata/ata.md': '# Ata\n\nPedidos com confirmação.\n',
    'requisitos/requisitos.md': '# Requisitos\n\nO pedido pede confirmação.\n',
  };
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(project.dir, path)), { recursive: true });
    writeFileSync(join(project.dir, path), content);
  }
  writeFileSync(join(project.dir, 'reunioes', MEETING, 'mic.wav'), silence(5));
  await new GitRepo(project.dir).commitAll('ata: documentos do smoke');
  await approvePrevious(js, project, 'arquitetura');

  const read = () =>
    js<{ versions: unknown[]; documents: string }>(`(async () => {
      const id = ${JSON.stringify(project.id)};
      const versions = [], documents = [];
      for (const stage of ['ata', 'requisitos']) {
        versions.push(await window.api.projects.history(id, stage));
        documents.push(await window.api.projects.documents(id, stage));
      }
      return { versions, documents: JSON.stringify(documents).replaceAll('\\\\r\\\\n', '\\\\n') };
    })()`);
  const before = await read();

  const base = dirname(dirname(project.dir));
  const remote = join(base, 'remoto.git');
  const clone = join(base, 'clonados', 'projeto');
  const git = (...args: string[]) => execFileSync('git', args, { cwd: base, stdio: 'pipe' });
  git('init', '-q', '--bare', '-b', 'main', remote);
  git('-C', project.dir, 'push', '-q', '--follow-tags', remote, 'main');
  git('clone', '-q', '-c', 'core.autocrlf=true', remote, clone);
  renameSync(project.dir, join(base, 'original'));
  services.db.exec('DELETE FROM stages; DELETE FROM projects');
  const loaded = new Promise<void>((resolve) => win.webContents.once('did-finish-load', () => resolve()));
  win.webContents.reload();
  await loaded;

  pick(clone);
  await click('[data-testid="new-project"]');
  await js(`(${waitForInRenderer})('[data-testid="stage-version"]').then(() => true)`);
  checks['abriuOClone'] = services.projects.index.get(project.id)?.dir === clone;
  const stages = services.projects.index.get(project.id)?.stages;
  report['etapas'] = stages;
  checks['aprovadas'] = stages?.ata === 'aprovada' && stages.requisitos === 'aprovada';
  const after = await read();
  checks['mesmasVersoes'] = JSON.stringify(after.versions) === JSON.stringify(before.versions);
  checks['mesmosDocumentos'] = after.documents === before.documents;
  checks['crlf'] = readFileSync(join(clone, 'ata', 'ata.md'), 'utf8').includes('\r\n');
  checks['audioNaoVeio'] = !existsSync(join(clone, 'reunioes', MEETING, 'mic.wav'));

  await js(`document.querySelectorAll('.trilho .passo')[1].click()`);
  await js(`new Promise((done, fail) => {
    const until = Date.now() + 10000;
    const look = () => document.querySelector('[data-testid="approval"]')?.textContent.includes('Revisora') ? done(true)
      : Date.now() > until ? fail(new Error('a aprovação não apareceu')) : setTimeout(look, 100);
    look();
  })`);
  report['aprovacao'] = await text('[data-testid="approval"]');
  checks['aprovacaoNaTela'] = String(report['aprovacao']).includes('Revisora');
  await shot('clone-ata');

  checks['nadaRecuperado'] = (await recoverRecordings(services.meetings)).length === 0;
  await js(`document.querySelectorAll('.trilho .passo')[0].click()`);
  await text('[data-testid="meeting-item"]');
  report['reunioes'] = await text('app-meetings-panel');
  checks['semAudioNaLista'] = String(report['reunioes']).includes('sem áudio') && !String(report['reunioes']).includes('interrompida');
  await shot('clone-reunioes');
  await click('[data-testid="open-transcript"]');
  report['semAudio'] = await text('.sem-audio');
  checks['transcricaoAbre'] = await js<boolean>(`document.body.innerText.includes('Fala que veio pelo git')`);
  checks['semPlayerNemErro'] = await js<boolean>(
    `new Promise((r) => setTimeout(r, 500)).then(() => !document.querySelector('[data-testid="transcript-play"], [role="alert"], .erro'))`,
  );
  checks['cloneLimpo'] = execFileSync('git', ['status', '--porcelain'], { cwd: clone, encoding: 'utf8' }) === '';
  await shot('clone-transcricao');
}
