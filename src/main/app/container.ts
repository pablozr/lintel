import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Notification } from 'electron';
import { STAGES, workflowChannels, type RunEvent } from '../../shared/contracts';
import { stagePaths } from '../../shared/stage-paths';
import {
  DialogImagePicker,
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
  DialogTranscriptFile,
  DialogVoiceBackupFile,
  FsMeetingFiles,
  GitMeetingCommits,
  meetingInProgress,
  DialogRecordingFile,
  type RecordingFile,
  ParakeetTranscriber,
  prewarmPhysicalCores,
  fsMeetingSignature,
  registerSearchIpc,
  SqliteSearchIndex,
  syncSearchIndex,
  regMicrophoneReader,
  watchCalls,
  type CallWatcher,
  type MicrophoneUsageReader,
  type SearchDeps,
  readMachine,
  recoverRecordings,
  registerMeetingsIpc,
  ScryptVoiceVault,
  SherpaDiarizer,
  SqliteVoiceStore,
  TinyAsrLiveTranscriber,
  TRANSCRIBE_JOB,
  transcribeMeeting,
  WebRtcEchoCanceller,
  WhisperTranscriber,
  type Diarizer,
  type LiveTranscriber,
  type MeetingsDeps,
  type TranscribeCheckpoint,
  type TranscribeInput,
  type Transcriber,
  type TranscriptFile,
  type VoiceBackupFile,
} from '../modules/meetings';
import { claudeCommand } from '../modules/mcp';
import {
  FsProjectBackup,
  getRedaction,
  listProjects,
  approveCurrentState,
  currentStateApproval,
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
  GitCodeSource,
  GitRedactedCopy,
  registerCodeIpc,
  registerHunchIpc,
  TempCodeWorkspace,
  GitWorkspace,
  OpencodeAgent,
  registerWorkflowIpc,
  runAgent,
  SkillFiles,
  SqliteChatStore,
  SqliteHunchStore,
  SqliteRedactionStore,
  type RunCheckpoint,
  type WorkflowDeps,
} from '../modules/workflow';
import { openDatabase, type Database } from '../platform/db';
import { dialogParent } from '../platform/dialog-parent';
import { GitRepo, gitVersion } from '../platform/git';
import { COUNT_JOB, countJob, SqliteJobQueue, type JobContext } from '../platform/jobs';
import { SettingsFile } from '../platform/settings';
import { appWindows } from '../platform/ipc';
import { HiddenWindowAudioDecoder } from './audio-decoder-window';
import { registerAppIpc } from './app.ipc';
import { registerJobsIpc } from './jobs.ipc';
import { registerSettingsIpc } from './settings.ipc';
import { applyTheme, showMainWindow } from './window';

async function pickFolder(dialogOptions: Electron.OpenDialogOptions): Promise<string | null> {
  const win = dialogParent();
  const result = win ? await dialog.showOpenDialog(win, dialogOptions) : await dialog.showOpenDialog(dialogOptions);
  return result.canceled ? null : (result.filePaths[0] ?? null);
}

export interface Services {
  db: Database;
  settings: SettingsFile;
  projects: ProjectsDeps;
  jobs: SqliteJobQueue;
  /** A transcrição tem a fila dela, para uma reunião longa não segurar as etapas dos agentes. */
  transcripts: SqliteJobQueue;
  workflow: WorkflowDeps;
  meetings: MeetingsDeps;
  search: SearchDeps;
  artifacts: ArtifactsDeps;
  /** O aviso de chamada começando (ADR-0045). */
  calls: CallWatcher;
}

export interface ServicesOptions {
  /** Chamado a cada passo do job falso. O smoke usa para ver de onde ele retomou. */
  onCountStep?: (step: number) => void;
  /** Troca o seletor de pasta do Windows, que o smoke não tem como clicar. */
  chooseFolder?: () => Promise<string | null>;
  /** Troca o Whisper por um falso: o smoke confere o caminho do job sem baixar modelo. */
  transcriber?: Transcriber;
  liveTranscriber?: LiveTranscriber;
  /** Troca a separação de falantes por uma falsa, pelo mesmo motivo. */
  diarizer?: Diarizer;
  /** Troca o "Salvar como" do PDF, que o smoke também não clica. */
  pdfTarget?: PdfTarget;
  images?: ArtifactsDeps['images'];
  /** Troca o GitHub por um falso: o smoke não cria issue de verdade. */
  issues?: IssueTracker;
  /** Troca os seletores de arquivo da cópia das vozes, pelo mesmo motivo. */
  voiceFile?: VoiceBackupFile;
  /** Troca o seletor da transcrição importada, pelo mesmo motivo. */
  transcriptFile?: TranscriptFile;
  /** Qual gravação importar. No smoke, um arquivo gerado na hora. */
  recordingFile?: RecordingFile;
  /** Troca o registro do Windows e a notificação por falsos, e encurta o intervalo. */
  calls?: { microphone?: MicrophoneUsageReader; notify?(title: string, body: string): void; intervalMs?: number };
}

const shownNotifications: Notification[] = [];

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
    detectCalls: false,
    hunches: false,
    agentAccess: { projects: [], acceptedAt: null },
    codeLinks: {},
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
      if (meeting === 'importando') return 'Uma gravação está sendo importada neste projeto. Espere terminar para copiar.';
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
      dir: async (projectId) => (await loadProject(projects, projectId)).dir,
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
    agentActive: (projectId) => projects.agentActive(projectId),
    clock: { now: () => new Date().toISOString() },
    images: options.images ?? new DialogImagePicker(),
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
    checks: { afterRun: (stage, dir, skill, changed) => refreshStage(artifacts, stage, dir, skill, changed) },
    redaction: new SqliteRedactionStore(db, (projectId) => getRedaction(projects, projectId)),
    hunches: { enabled: () => settings.get().hunches, store: new SqliteHunchStore(db) },
    redactedCopy: new GitRedactedCopy(join(userData, 'ocultos')),
    code: {
      links: {
        get: (projectId) => settings.get().codeLinks[projectId] ?? null,
        set: (projectId, link) => {
          const codeLinks = settings.get().codeLinks;
          if (link) codeLinks[projectId] = link;
          else delete codeLinks[projectId];
          settings.update({ codeLinks });
        },
      },
      source: new GitCodeSource(),
      workspace: new TempCodeWorkspace(join(userData, 'codigo')),
      approvals: {
        get: (dir) => currentStateApproval(projects, dir),
        approve: (dir, by) => approveCurrentState(projects, dir, by),
      },
      chooseFolder: options.chooseFolder ?? (() => pickFolder({ properties: ['openDirectory'] })),
      privateDirs: () => [userData],
    },
    queue: {
      enqueue: (runId) => jobs.enqueue(AGENT_JOB, { runId }),
      cancel: (jobId) => jobs.cancelJob(jobId),
    },
    emit: (event: RunEvent) => {
      appWindows.send(workflowChannels.event, event);
    },
    clock: { now: () => new Date().toISOString() },
  };
  const transcripts: SqliteJobQueue = new SqliteJobQueue(db, {
    [TRANSCRIBE_JOB]: (input: TranscribeInput, ctx: JobContext<TranscribeCheckpoint>) => transcribeMeeting(meetings, input, ctx),
  });
  // Instalado, o binário vem em resources/whisper; em dev, de `npm run fetch:whisper`.
  const whisperDir = app.isPackaged ? join(process.resourcesPath, 'whisper') : join(app.getAppPath(), 'resources', 'whisper');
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
    live: options.liveTranscriber ?? new TinyAsrLiveTranscriber(join(__dirname, 'live-worker.js'), join(userData, 'modelos')),
    transcriber:
      options.transcriber ??
      new ParakeetTranscriber(new WhisperTranscriber(whisperDir, join(userData, 'modelos')), join(__dirname, 'parakeet-worker.js'), join(userData, 'modelos')),
    // O build põe o processo da separação de falantes ao lado do main.js, como o do eco.
    diarizer: options.diarizer ?? new SherpaDiarizer(join(__dirname, 'diarize-worker.js'), join(userData, 'modelos')),
    voices: new SqliteVoiceStore(join(userData, 'vozes.sqlite')),
    voiceVault: new ScryptVoiceVault(),
    voiceFile: options.voiceFile ?? new DialogVoiceBackupFile(() => app.getPath('documents')),
    transcriptFile: options.transcriptFile ?? new DialogTranscriptFile(),
    pendingImports: new Map(),
    recordingFile: options.recordingFile ?? new DialogRecordingFile(),
    audioDecoding: new HiddenWindowAudioDecoder(),
    pendingRecordings: new Map(),
    recordingImport: { current: null },
    // O build põe o processo do cancelamento de eco ao lado do main.js.
    echo: new WebRtcEchoCanceller(join(__dirname, 'echo-worker.js')),
    transcripts: {
      enqueue: (input) => void transcripts.enqueue(TRANSCRIBE_JOB, input),
      latest: (projectDir, meetingId) => transcripts.latestStatus(TRANSCRIBE_JOB, { projectDir, meetingId }, 'stage'),
      retry: (jobId) => transcripts.retry(jobId),
    },
    benchmark: { get: () => settings.get().whisper, set: (whisper) => settings.update({ whisper }) },
    modelDownload: { current: null },
    denoise: () => settings.get().denoise,
    machine: readMachine,
    prewarmPhysicalCores,
    notify: (title, body) => {
      if (!Notification.isSupported()) return;
      const notification = new Notification({ title, body });
      notification.on('click', () => {
        showMainWindow();
      });
      // Sem a referência, a coleta de memória leva o objeto e o clique na central de notificações se perde.
      shownNotifications.push(notification);
      if (shownNotifications.length > 20) shownNotifications.shift();
      notification.show();
    },
  };
  const search: SearchDeps = {
    files: meetings.files,
    signature: fsMeetingSignature,
    index: new SqliteSearchIndex(db),
    projects: () => projectIndex.list(),
  };
  // Fora do Windows não há registro para consultar.
  const microphone = options.calls?.microphone ?? (process.platform === 'win32' ? regMicrophoneReader() : null);
  const calls: CallWatcher = microphone
    ? watchCalls({
        microphone,
        notify: options.calls?.notify ?? ((title, body) => meetings.notify(title, body)),
        recording: () => meetings.recordings.size > 0,
        now: () => Date.now(),
        intervalMs: options.calls?.intervalMs,
      })
    : { set: () => undefined };
  return { db, settings, projects, jobs, transcripts, workflow, meetings, search, artifacts, calls };
}

/** Prepara o que o app precisa antes da janela: o índice (refeito das pastas se sumiu) e os jobs. */
export async function startServices(services: Services): Promise<void> {
  // Falhar aqui não pode impedir o app de abrir.
  if (services.projects.index.count() === 0)
    await rebuildIndex(services.projects).catch((error: unknown) => console.error('Reconstruir o índice:', error));
  // A cópia do repositório que sobrou de um app que caiu some antes de qualquer execução voltar.
  await services.workflow.code.workspace.removeAll().catch((error: unknown) => console.error('Apagar cópias de código:', error));
  services.jobs.resume();
  services.transcripts.resume();
  services.calls.set(services.settings.get().detectCalls);
  // Indexa em segundo plano, para a primeira busca não esperar a leitura de todas as reuniões.
  void syncSearchIndex(services.search).catch((error: unknown) => console.error('Indexar a busca:', error));
  // Uma gravação que caiu no meio volta com o cabeçalho do WAV acertado (fase 3a).
  // Falhar aqui não pode impedir o app de abrir.
  await recoverRecordings(services.meetings).catch((error: unknown) => console.error('Recuperar gravações:', error));
}

export function registerIpc(services: Services, options: ServicesOptions = {}): void {
  // Todo canal passa por aqui: só as janelas do app são atendidas.
  const ipc = appWindows.guard(ipcMain);
  registerAppIpc(ipc, { getVersion: () => app.getVersion(), prerequisites: async () => ({ git: await gitVersion() }) });
  registerProjectsIpc(ipc, services.projects);
  registerSettingsIpc(ipc, {
    settings: services.settings,
    applyTheme,
    detectCalls: (on) => services.calls.set(on),
    unmuteHunches: () => services.workflow.hunches.store.unmuteAll(),
    projects: () =>
      Promise.all(
        listProjects(services.projects).map(async ({ id, name }) => ({
          id,
          name,
          redacting: await getRedaction(services.projects, id).then(
            (names) => names !== null,
            () => null,
          ),
        })),
      ),
    agentCommand: () =>
      claudeCommand({ executable: process.execPath, script: join(__dirname, 'mcp-server.js'), userData: app.getPath('userData') }),
    chooseFolder:
      options.chooseFolder ??
      (() => pickFolder({ properties: ['openDirectory', 'createDirectory'], defaultPath: services.settings.get().defaultRoot })),
  });
  registerJobsIpc(ipc, {
    list: () => services.jobs.list(),
    // Cada fila só aceita os tipos dela: a que não conhece o job ignora.
    retry: (id) => {
      services.jobs.retry(id);
      services.transcripts.retry(id);
    },
  });
  registerWorkflowIpc(ipc, services.workflow);
  registerCodeIpc(ipc, services.workflow);
  registerHunchIpc(ipc, services.workflow);
  registerMeetingsIpc(ipc, services.meetings);
  registerSearchIpc(ipc, services.search);
  registerArtifactsIpc(ipc, services.artifacts);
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
