import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import {
  GitProjectStore,
  rebuildIndex,
  registerProjectsIpc,
  SqliteProjectIndex,
  type ProjectsDeps,
} from '../modules/projects';
import { openDatabase, type Database } from '../platform/db';
import { gitVersion } from '../platform/git';
import { COUNT_JOB, countJob, SqliteJobQueue } from '../platform/jobs';
import { SettingsFile } from '../platform/settings';
import { registerAppIpc } from './app.ipc';
import { registerJobsIpc } from './jobs.ipc';
import { registerSettingsIpc } from './settings.ipc';

export interface Services {
  db: Database;
  settings: SettingsFile;
  projects: ProjectsDeps;
  jobs: SqliteJobQueue;
}

export interface ServicesOptions {
  /** Chamado a cada passo do job falso. O smoke usa para ver de onde ele retomou. */
  onCountStep?: (step: number) => void;
}

/** Único lugar que instancia os adapters (ADR-0004). */
export function createServices(options: ServicesOptions = {}): Services {
  const userData = app.getPath('userData');
  const db = openDatabase(join(userData, 'lintel.sqlite'));
  const settings = new SettingsFile(join(userData, 'settings.json'), {
    defaultRoot: join(app.getPath('documents'), 'Lintel'),
    knownRoots: [],
  });
  const projects: ProjectsDeps = {
    store: new GitProjectStore(),
    index: new SqliteProjectIndex(db),
    roots: {
      defaultRoot: () => settings.get().defaultRoot,
      known: () => settings.get().knownRoots,
      remember: (root) => {
        const { knownRoots } = settings.get();
        if (!knownRoots.includes(root)) settings.update({ knownRoots: [...knownRoots, root] });
      },
    },
    clock: { now: () => new Date().toISOString() },
    ids: { newId: () => randomUUID() },
  };
  const jobs = new SqliteJobQueue(db, { [COUNT_JOB]: countJob(options.onCountStep) });
  return { db, settings, projects, jobs };
}

/** Prepara o que o app precisa antes da janela: o índice (refeito das pastas se sumiu) e os jobs. */
export async function startServices(services: Services): Promise<void> {
  if (services.projects.index.count() === 0) await rebuildIndex(services.projects);
  services.jobs.resume();
}

export function registerIpc(services: Services): void {
  registerAppIpc(ipcMain, { getVersion: () => app.getVersion(), prerequisites: async () => ({ git: await gitVersion() }) });
  registerProjectsIpc(ipcMain, services.projects);
  registerSettingsIpc(ipcMain, {
    settings: services.settings,
    chooseFolder: async () => {
      const win = BrowserWindow.getFocusedWindow();
      const options = { properties: ['openDirectory', 'createDirectory'] } as Electron.OpenDialogOptions;
      const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
      return result.canceled ? null : (result.filePaths[0] ?? null);
    },
  });
  registerJobsIpc(ipcMain, services.jobs);
}

/**
 * Fechar com um job rodando pergunta o que fazer (ADR-0021):
 * "continuar depois" pausa e retoma ao abrir; "cancelar" para e deixa o job como falhou.
 */
export function confirmCloseWithJobs(win: BrowserWindow, jobs: SqliteJobQueue): void {
  let asked = false;
  win.on('close', (event) => {
    if (asked || !jobs.hasRunning()) return;
    event.preventDefault();
    void (async () => {
      const { response } = await dialog.showMessageBox(win, {
        type: 'question',
        buttons: ['Continuar depois', 'Cancelar o trabalho', 'Voltar'],
        defaultId: 0,
        cancelId: 2,
        title: 'Trabalho em andamento',
        message: 'Há um trabalho em andamento.',
        detail: 'Continuar depois guarda onde ele parou e retoma quando você abrir o Lintel de novo.',
      });
      if (response === 2) return;
      await (response === 0 ? jobs.pause() : jobs.cancel());
      asked = true;
      win.close();
    })();
  });
}
