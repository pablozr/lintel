import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Notification, powerMonitor } from 'electron';
import { STAGES, workflowChannels, type RunEvent } from '../../shared/contracts';
import { stagePaths } from '../../shared/stage-paths';
import {
  DialogPdfTarget,
  ElectronPdfPrinter,
  FsArtifactFiles,
  GhIssues,
  GitArtifactCommits,
  refreshStage,
  registerArtifactsIpc,
  type ArtifactsDeps,
  type IssueTracker,
  type PdfTarget,
  zip,
} from '../modules/artifacts';
import {
  DialogVoiceBackupFile,
  FsMeetingFiles,
  GitMeetingCommits,
  meetingInProgress,
  GpuDiarizer,
  GpuTranscriber,
  ParakeetTranscriber,
  type GpuState,
  type GraphicsCard,
  prewarmPhysicalCores,
  readMachine,
  recoverRecordings,
  registerMeetingsIpc,
  ScryptVoiceVault,
  SherpaDiarizer,
  SqliteVoiceStore,
  TRANSCRIBE_JOB,
  transcribeMeeting,
  WebRtcEchoCanceller,
  WhisperTranscriber,
  WindowsGraphicsCard,
  type Diarizer,
  type MeetingsDeps,
  type TranscribeCheckpoint,
  type TranscribeInput,
  type Transcriber,
  type VoiceBackupFile,
} from '../modules/meetings';
import {
  FsProjectBackup,
  getRedaction,
  GitProjectStore,
  loadProject,
  rebuildIndex,
  registerProjectsIpc,
  SqliteProjectIndex,
  stageHistory,
  type ProjectsDeps,
} from '../modules/projects';
import {
  AGENT_JOB,
  ClaudeAgent,
  CodexAgent,
  GitRedactedCopy,
  GitWorkspace,
  OpencodeAgent,
  registerWorkflowIpc,
  runAgent,
  SkillFiles,
  SqliteChatStore,
  SqliteRedactionStore,
  type RunCheckpoint,
  type WorkflowDeps,
} from '../modules/workflow';
import { openDatabase, type Database } from '../platform/db';
import { GitRepo, gitVersion } from '../platform/git';
import { COUNT_JOB, countJob, SqliteJobQueue, type JobContext } from '../platform/jobs';
import { SettingsFile } from '../platform/settings';
import { registerAppIpc } from './app.ipc';
import { registerJobsIpc } from './jobs.ipc';
import { registerSettingsIpc } from './settings.ipc';
import { applyTheme } from './window';

export interface Services {
  db: Database;
  settings: SettingsFile;
  projects: ProjectsDeps;
  jobs: SqliteJobQueue;
  /** A transcrição tem a fila dela, para uma reunião longa não segurar as etapas dos agentes. */
  transcripts: SqliteJobQueue;
  workflow: WorkflowDeps;
  meetings: MeetingsDeps;
  artifacts: ArtifactsDeps;
}

export interface ServicesOptions {
  /** Chamado a cada passo do job falso. O smoke usa para ver de onde ele retomou. */
  onCountStep?: (step: number) => void;
  /** Troca o seletor de pasta do Windows, que o smoke não tem como clicar. */
  chooseFolder?: () => Promise<string | null>;
  /** Troca o Whisper por um falso: o smoke confere o caminho do job sem baixar modelo. */
  transcriber?: Transcriber;
  /** Troca a separação de falantes por uma falsa, pelo mesmo motivo. */
  diarizer?: Diarizer;
  /** Troca a placa de vídeo por uma falsa: o smoke não depende da que esta máquina tem. */
  graphicsCard?: GraphicsCard;
  /** Troca o "Salvar como" do PDF, que o smoke também não clica. */
  pdfTarget?: PdfTarget;
  /** Troca o GitHub por um falso: o smoke não cria issue de verdade. */
  issues?: IssueTracker;
  /** Troca os seletores de arquivo da cópia das vozes, pelo mesmo motivo. */
  voiceFile?: VoiceBackupFile;
}

/** Único lugar que instancia os adapters (ADR-0004). */
export function createServices(options: ServicesOptions = {}): Services {
  const userData = app.getPath('userData');
  const db = openDatabase(join(userData, 'lintel.sqlite'));
  const settings = new SettingsFile(join(userData, 'settings.json'), {
    defaultRoot: join(app.getPath('documents'), 'Lintel'),
    knownRoots: [],
    defaultProvider: 'claude',
    stageProviders: {},
    consents: {},
    recording: { mode: 'online', micId: null, headphones: false },
    appearance: { theme: 'escuro', materials: true },
    whisper: null,
    denoise: false,
    gpu: false,
  });
  const projectIndex = new SqliteProjectIndex(db);
  const projects: ProjectsDeps = {
    store: new GitProjectStore(),
    index: projectIndex,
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
    backup: new FsProjectBackup(),
    busy: async (projectId) => {
      if (projects.agentActive(projectId))
        return 'O agente está trabalhando neste projeto. Espere ele terminar para copiar.';
      const meeting = await meetingInProgress(meetings, workflow.projectDir(projectId));
      if (meeting === 'gravando') return 'Há uma reunião gravando neste projeto. Pare a gravação para copiar.';
      if (meeting === 'transcrevendo') return 'Uma reunião deste projeto está sendo transcrita. Espere terminar para copiar.';
      return null;
    },
    agentActive: (projectId) => STAGES.some((stage) => workflow.chat.activeRun(projectId, stage.id)),
  };
  const jobs: SqliteJobQueue = new SqliteJobQueue(db, {
    [COUNT_JOB]: countJob(options.onCountStep),
    [AGENT_JOB]: (input: { runId: string }, ctx: JobContext<RunCheckpoint>) => runAgent(workflow, input.runId, ctx),
  });
  const artifacts: ArtifactsDeps = {
    files: new FsArtifactFiles(),
    stages: {
      stage: async (projectId, stage) => {
        const project = await loadProject(projects, projectId);
        return { dir: project.dir, projectName: project.name, versions: await stageHistory(projects, project.dir, stage) };
      },
    },
    printer: new ElectronPdfPrinter(),
    pdf: options.pdfTarget ?? new DialogPdfTarget(() => app.getPath('documents')),
    zip,
    commits: new GitArtifactCommits(),
    issues: options.issues ?? new GhIssues(),
    clock: { now: () => new Date().toISOString() },
  };
  const workflow: WorkflowDeps = {
    agents: { claude: new ClaudeAgent(), codex: new CodexAgent(), opencode: new OpencodeAgent() },
    chat: new SqliteChatStore(db),
    workspace: new GitWorkspace(),
    approved: async (dir, stage) => {
      const [latest] = await stageHistory(projects, dir, stage);
      return !!latest?.approval && !(await new GitRepo(dir).hasChanges(stagePaths(stage)));
    },
    projectDir: (projectId) => {
      const project = projects.index.get(projectId);
      if (!project) throw new Error(`Projeto não encontrado: ${projectId}`);
      return project.dir;
    },
    // O build copia as skills para dist/main/skills, ao lado do main.js.
    skills: new SkillFiles(join(__dirname, 'skills')),
    prefs: {
      get: () => {
        const { defaultProvider, stageProviders } = settings.get();
        return { defaultProvider, stageProviders };
      },
      set: (next) => settings.update(next),
      consents: () => settings.get().consents,
      acceptConsent: (provider, record) => settings.update({ consents: { ...settings.get().consents, [provider]: record } }),
    },
    checks: { afterRun: (stage, dir, skill) => refreshStage(artifacts, stage, dir, skill) },
    redaction: new SqliteRedactionStore(db, (projectId) => getRedaction(projects, projectId)),
    redactedCopy: new GitRedactedCopy(join(userData, 'ocultos')),
    queue: {
      enqueue: (runId) => jobs.enqueue(AGENT_JOB, { runId }),
      cancel: (jobId) => jobs.cancelJob(jobId),
    },
    emit: (event: RunEvent) => {
      for (const win of BrowserWindow.getAllWindows()) win.webContents.send(workflowChannels.event, event);
    },
    clock: { now: () => new Date().toISOString() },
  };
  const transcripts: SqliteJobQueue = new SqliteJobQueue(db, {
    [TRANSCRIBE_JOB]: (input: TranscribeInput, ctx: JobContext<TranscribeCheckpoint>) => transcribeMeeting(meetings, input, ctx),
  });
  // Instalado, o binário vem em resources/whisper; em dev, de `npm run fetch:whisper`.
  const whisperDir = app.isPackaged ? join(process.resourcesPath, 'whisper') : join(app.getAppPath(), 'resources', 'whisper');
  const modelsDir = join(userData, 'modelos');
  // Se a placa de vídeo falha uma vez, a transcrição e os falantes seguem na CPU até o app reabrir (ADR-0039).
  const gpu: GpuState = { enabled: () => settings.get().gpu, broken: false, onBattery: () => powerMonitor.isOnBatteryPower() };
  const cpuTranscriber = new ParakeetTranscriber(new WhisperTranscriber(whisperDir, modelsDir), join(__dirname, 'parakeet-worker.js'), modelsDir);
  const cpuDiarizer = new SherpaDiarizer(join(__dirname, 'diarize-worker.js'), modelsDir);
  const gpuTranscriber = new GpuTranscriber(cpuTranscriber, join(__dirname, 'gpu-parakeet-worker.js'), modelsDir, gpu);
  const meetings: MeetingsDeps = {
    files: new FsMeetingFiles(),
    git: new GitMeetingCommits(),
    projectDir: workflow.projectDir,
    projectDirs: () => projectIndex.listDirs(),
    audioDays: async (projectId) => (await loadProject(projects, projectId)).audioDays ?? null,
    vocabulary: async (projectDir) => (await projects.store.read(projectDir))?.vocabulary ?? [],
    prefs: { get: () => settings.get().recording, set: (recording) => settings.update({ recording }) },
    recordings: new Map(),
    clock: { now: () => new Date() },
    // A passada final no Parakeet (ADR-0026), num processo que o build põe ao lado do main.js; o
    // VAD e o ao vivo no whisper.cpp.
    transcriber: options.transcriber ?? gpuTranscriber,
    // O build põe o processo da separação de falantes ao lado do main.js, como o do eco.
    diarizer: options.diarizer ?? new GpuDiarizer(cpuDiarizer, join(__dirname, 'gpu-diarize-worker.js'), modelsDir, gpu),
    voices: new SqliteVoiceStore(join(userData, 'vozes.sqlite')),
    voiceVault: new ScryptVoiceVault(),
    voiceFile: options.voiceFile ?? new DialogVoiceBackupFile(() => app.getPath('documents')),
    // O build põe o processo do cancelamento de eco ao lado do main.js.
    echo: new WebRtcEchoCanceller(join(__dirname, 'echo-worker.js')),
    transcripts: {
      enqueue: (input) => void transcripts.enqueue(TRANSCRIBE_JOB, input),
      latest: (projectDir, meetingId) => transcripts.latestStatus(TRANSCRIBE_JOB, { projectDir, meetingId }, 'stage'),
      retry: (jobId) => transcripts.retry(jobId),
    },
    benchmark: { get: () => settings.get().whisper, set: (whisper) => settings.update({ whisper }) },
    modelDownload: { current: null },
    graphicsCard:
      options.graphicsCard ??
      new WindowsGraphicsCard(join(__dirname, 'gpu-diarize-worker.js'), modelsDir, gpu, gpuTranscriber, () => settings.update({ gpu: true })),
    denoise: () => settings.get().denoise,
    machine: readMachine,
    prewarmPhysicalCores,
    notify: (title, body) => {
      if (!Notification.isSupported()) return;
      const notification = new Notification({ title, body });
      notification.on('click', () => {
        const [win] = BrowserWindow.getAllWindows();
        if (win?.isMinimized()) win.restore();
        win?.focus();
      });
      notification.show();
    },
  };
  return { db, settings, projects, jobs, transcripts, workflow, meetings, artifacts };
}

/** Prepara o que o app precisa antes da janela: o índice (refeito das pastas se sumiu) e os jobs. */
export async function startServices(services: Services): Promise<void> {
  if (services.projects.index.count() === 0) await rebuildIndex(services.projects);
  services.jobs.resume();
  services.transcripts.resume();
  // Uma gravação que caiu no meio volta com o cabeçalho do WAV acertado (fase 3a).
  // Falhar aqui não pode impedir o app de abrir.
  await recoverRecordings(services.meetings).catch((error: unknown) => console.error('Recuperar gravações:', error));
}

export function registerIpc(services: Services, options: ServicesOptions = {}): void {
  registerAppIpc(ipcMain, { getVersion: () => app.getVersion(), prerequisites: async () => ({ git: await gitVersion() }) });
  registerProjectsIpc(ipcMain, services.projects);
  registerSettingsIpc(ipcMain, {
    settings: services.settings,
    applyTheme,
    chooseFolder:
      options.chooseFolder ??
      (async () => {
        const win = BrowserWindow.getFocusedWindow();
        const dialogOptions: Electron.OpenDialogOptions = {
          properties: ['openDirectory', 'createDirectory'],
          defaultPath: services.settings.get().defaultRoot,
        };
        const result = win ? await dialog.showOpenDialog(win, dialogOptions) : await dialog.showOpenDialog(dialogOptions);
        return result.canceled ? null : (result.filePaths[0] ?? null);
      }),
  });
  registerJobsIpc(ipcMain, {
    list: () => services.jobs.list(),
    // Cada fila só aceita os tipos dela: a que não conhece o job ignora.
    retry: (id) => {
      services.jobs.retry(id);
      services.transcripts.retry(id);
    },
  });
  registerWorkflowIpc(ipcMain, services.workflow);
  registerMeetingsIpc(ipcMain, services.meetings);
  registerArtifactsIpc(ipcMain, services.artifacts);
}

/**
 * Fechar com um job rodando pergunta o que fazer (ADR-0021):
 * "continuar depois" pausa e retoma ao abrir; "cancelar" para e deixa o job como falhou.
 */
export function confirmCloseWithJobs(win: BrowserWindow, queues: readonly SqliteJobQueue[]): void {
  let asked = false;
  win.on('close', (event) => {
    if (asked || !queues.some((q) => q.hasRunning())) return;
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
      await Promise.all(queues.map((q) => (response === 0 ? q.pause() : q.cancel())));
      asked = true;
      win.close();
    })();
  });
}
