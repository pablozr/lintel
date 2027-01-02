import { catchUpThroughUi } from './smoke-catch-up';
import { historyThroughUi } from './smoke-history';
import { hunchThroughUi } from './smoke-hunch';
import { miniThroughUi } from './smoke-mini';
import { callThroughUi, smokeCalls } from './smoke-call';
import { watchConsole } from './smoke-console';
import { approvePrevious } from './smoke-fixture';
import { audioOutsideGit, repairedWav } from './smoke-checks';
import { copyFileSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { app, BrowserWindow } from 'electron';
import { FakeDiarizer, FakeLiveTranscriber, FakeTranscriber, SherpaDiarizer, TinyAsrLiveTranscriber } from '../modules/meetings';
import { GitRepo } from '../platform/git';
import { COUNT_JOB } from '../platform/jobs';
import type { Services, ServicesOptions } from './container';
import { architectureThroughUi } from './smoke-architecture';
import { backupThroughUi } from './smoke-backup';
import { correctionThroughUi } from './smoke-correction';
import { draftAfterKill, draftBeforeClose, draftBeforeKill } from './smoke-draft';
import { redactionThroughUi } from './smoke-redaction';
import { changeThroughUi } from './smoke-change';
import { cloneThroughUi } from './smoke-clone';
import { agendaThroughUi } from './smoke-agenda';
import { existingCodeThroughUi } from './smoke-code';
import { coverageThroughUi } from './smoke-coverage';
import { diagramThroughUi } from './smoke-diagram';
import { focusThroughUi } from './smoke-focus';
import { viewsThroughUi } from './smoke-views';
import { zoomThroughUi } from './smoke-zoom';
import { emptyMachineTranscriber, fakeLogins, firstStepsThroughUi } from './smoke-first-steps';
import { issuesThroughUi, smokeIssues } from './smoke-issues';
import { smokeLogo, templateThroughUi } from './smoke-template';
import { vocabularyThroughUi } from './smoke-vocabulary';
import { retentionThroughUi } from './smoke-retention';
import { searchThroughUi } from './smoke-search';
import { mcpThroughUi } from './smoke-mcp';
import { roadmapThroughUi } from './smoke-roadmap';
import { importThroughUi, smokeTranscriptFile } from './smoke-import';
import { importAudioThroughUi, smokeRecordingFile } from './smoke-import-audio';
import { liveThroughIpc } from './smoke-live';

/** Passos do job falso que rodaram nesta abertura do app. */
const countSteps: number[] = [];
const SMOKE_PROJECT = 'Projeto do smoke';

/** O que o seletor de pastas devolve; sem nada, a pasta do projeto do smoke. */
let pickedFolder: string | null = null;

const fakeLive = new FakeLiveTranscriber();

export const smokeOptions: ServicesOptions = {
  onCountStep: (step) => countSteps.push(step),
  // O "seletor" devolve, salvo no passo copia, <base>/projetos/Projeto do smoke, a pasta-raiz que o scripts/smoke.mjs monta.
  chooseFolder: async () => pickedFolder ?? join(dirname(app.getPath('userData')), 'projetos', SMOKE_PROJECT),
  // O tom do microfone falso do Chromium não é fala: o smoke confere o caminho do job, não o Whisper.
  transcriber: process.env['LINTEL_SMOKE_STEP'] === 'primeiros-passos' ? emptyMachineTranscriber() : new FakeTranscriber({ downloadSteps: 3 }),
  // O passo ao-vivo usa o de verdade, com os arquivos em <LINTEL_SMOKE_LIVE>/tinyasr.
  liveTranscriber: process.env['LINTEL_SMOKE_LIVE']
    ? new TinyAsrLiveTranscriber(join(__dirname, 'live-worker.js'), process.env['LINTEL_SMOKE_LIVE'])
    : fakeLive,
  // O passo diarizacao-queda usa a de verdade, com os modelos de LINTEL_SMOKE_MODELS.
  diarizer: process.env['LINTEL_SMOKE_MODELS']
    ? new SherpaDiarizer(join(__dirname, 'diarize-worker.js'), process.env['LINTEL_SMOKE_MODELS'])
    : new FakeDiarizer(),
  // O "Salvar como" grava em <base>/smoke.<extensão>, que os passos aprovar, arquitetura e roadmap conferem.
  pdfTarget: {
    choose: async (name) => join(dirname(app.getPath('userData')), `smoke${extname(name)}`),
    write: async (path, bytes) => writeFileSync(path, bytes),
  },
  issues: smokeIssues,
  calls: smokeCalls,
  // O "seletor de imagem" do passo modelo.
  images: { choose: async () => smokeLogo() },
  transcriptFile: smokeTranscriptFile,
  recordingFile: smokeRecordingFile,
  voiceFile: {
    chooseTarget: async () => smokeVoices(),
    chooseSource: async () => smokeVoices(),
    write: async (path, bytes) => writeFileSync(path, bytes),
    read: async (path) => readFileSync(path),
  },
};

const smokeVoices = () => join(dirname(app.getPath('userData')), 'smoke.lintelvozes');

type Step = 'criar' | 'reabrir' | 'reconstruir' | 'agente' | 'provedores' | 'gravar' | 'gravar-queda' | 'gravar-reabrir' | 'janela' | 'tour' | 'aprovar' | 'arquitetura' | 'roadmap' | 'copia' | 'clone' | 'prazo' | 'dados' | 'vocabulario' | 'cobertura' | 'mudanca' | 'issues' | 'primeiros-passos' | 'corrigir' | 'diarizacao-queda' | 'deriva' | 'importar' | 'importar-audio' | 'busca' | 'mini' | 'modelo' | 'chamada' | 'mcp' | 'pauta' | 'diagrama' | 'foco' | 'codigo-existente' | 'vistas' | 'ao-vivo' | 'o-que-perdi' | 'palpite' | 'historico' | 'rascunho' | 'rascunho-reabrir' | 'rascunho-fechar' | 'zoom';

/** Catálogo e variáveis em scripts/smoke.mjs. O relatório JSON é obrigatório, mesmo com saída zero. */
export function runSmokeCheck(win: BrowserWindow, services: Services): void {
  const step = (process.env['LINTEL_SMOKE_STEP'] ?? 'criar') as Step;
  // O teste clica por código: um clique de verdade na janela (quem está usando o PC) mudaria a tela no meio dele.
  win.setIgnoreMouseEvents(true);
  const consoleErrors = watchConsole(app, [win.webContents], step);
  // Antes de a página carregar: ela confere os logins assim que abre.
  const logins = step === 'primeiros-passos' ? fakeLogins(services) : null;
  win.webContents.once('did-finish-load', async () => {
    // Com gesto do usuário: o `getDisplayMedia` da gravação exige.
    const js = <T>(code: string) => win.webContents.executeJavaScript(code, true) as Promise<T>;
    let countJobId: string | undefined;
    const report: Record<string, unknown> = { step };
    const checks: Record<string, boolean> = {};
    try {
      const isolation = await js<Record<string, string | null>>(`(${isolationProbe})()`);
      Object.assign(report, isolation);
      checks['isolado'] =
        isolation['require'] === 'undefined' &&
        isolation['process'] === 'undefined' &&
        isolation['windowRequire'] === 'undefined' &&
        isolation['api'] === 'object';
      checks['versao'] = isolation['version'] === app.getVersion();

      if (step === 'criar') {
        const project = await createProject(js, services);
        const log = await new GitRepo(project.dir).log();
        report['dir'] = project.dir;
        report['gitLog'] = log.map((c) => c.message);
        checks['gitLog'] = log.length === 1 && log[0]?.message === `projeto: cria "${SMOKE_PROJECT}"`;

        countJobId = services.jobs.enqueue(COUNT_JOB, { total: 20, stepMs: 100 });
        await until(() => countSteps.length >= 3);
        checks['jobRodando'] = services.jobs.get(countJobId)?.state === 'rodando';
        // Sai sem pausar o job, como se o app tivesse caído.
      } else if (step === 'agente') {
        await agentThroughUi(win, js, services, report, checks);
      } else if (step.startsWith('gravar')) {
        await recordThroughUi(step, js, services, report, checks);
      } else if (step === 'janela') {
        // A menor janela que o DESIGN.md promete, com projeto aberto e a paleta Ctrl+K.
        win.setContentSize(1100, 700);
        await js(`(${createThroughUi})(${JSON.stringify(SMOKE_PROJECT)})`);
        const layout = await js<{ overflow: string[]; palette: boolean }>(`(${layoutAtMinimum})()`);
        report['janela'] = layout;
        checks['semRolagemX'] = layout.overflow.length === 0;
        checks['paleta'] = layout.palette;
      } else if (step === 'tour') {
        await tourThroughUi(win, js, services, report, checks);
      } else if (step === 'mini') {
        const project = await createProject(js, services);
        const record = () => js(`(${recordInRenderer})(${JSON.stringify({ seconds: 2, stop: false })})`);
        await miniThroughUi(win, js, waitForInRenderer, record, project.dir, report, checks);
      } else if (step === 'o-que-perdi') {
        const project = await createProject(js, services);
        const record = () => js(`(${recordInRenderer})(${JSON.stringify({ seconds: 3, stop: false })})`);
        const endPhrase = () => fakeLive.listener?.heard('mic', [{ type: 'fim', at: 0 }]);
        await catchUpThroughUi(win, js, waitForInRenderer, record, project.dir, services, endPhrase, report, checks);
      } else if (step === 'palpite') {
        await hunchThroughUi(win, js, waitForInRenderer, await createProject(js, services), services, report, checks);
      } else if (step === 'historico') {
        await historyThroughUi(win, js, waitForInRenderer, await createProject(js, services), services, report, checks);
      } else if (step === 'chamada') {
        await callThroughUi(win, js, waitForInRenderer, report, checks);
      } else if (step === 'diarizacao-queda') {
        await diarizeCrashDuringRecording(js, services, report, checks);
      } else if (step === 'ao-vivo') {
        await liveThroughIpc(js, await createProject(js, services), report, checks);
      } else if (step === 'deriva') {
        await js(`(${createThroughUi})(${JSON.stringify(SMOKE_PROJECT)})`);
        const seconds = Number(process.env['LINTEL_SMOKE_SECONDS']);
        const recording = js<RecordResult>(`(${recordInRenderer})(${JSON.stringify({ seconds, stop: true })})`);
        // Fora da vista, como numa reunião com o Teams na frente: é aí que a captura já perdeu áudio.
        const hidden = js(`(${waitForInRenderer})('[data-testid="rec-timer"]').then(() => true)`).then(() => win.hide());
        const [result] = await Promise.all([recording, hidden]);
        report['gravacao'] = result;
        checks['gravou'] = result.items === 1;
        checks['oculta'] = !win.isVisible();
      } else if (step === 'aprovar') {
        await approveThroughUi(js, services, report, checks);
      } else if (step === 'arquitetura') {
        const project = await createProject(js, services);
        await architectureThroughUi(win, js, waitForInRenderer, project, report, checks);
      } else if (step === 'codigo-existente') {
        const project = await createProject(js, services);
        const real = process.env['LINTEL_SMOKE_PROVIDER'] === 'claude';
        const ask = (skill: string, text: string) =>
          js<ChatResult>(`(${sendThroughUi})(${JSON.stringify({ provider: 'claude', skill, text, timeout: real ? 900_000 : 60_000 })})`);
        await existingCodeThroughUi(win, js, waitForInRenderer, project, services.workflow.agents, (dir) => (pickedFolder = dir), ask, real, report, checks);
      } else if (step === 'diagrama') {
        const project = await createProject(js, services);
        await diagramThroughUi(win, js, waitForInRenderer, project, report, checks);
      } else if (step === 'foco') {
        const project = await createProject(js, services);
        await focusThroughUi(win, js, waitForInRenderer, project, report, checks);
      } else if (step === 'vistas') {
        const project = await createProject(js, services);
        await viewsThroughUi(win, js, waitForInRenderer, project, report, checks);
      } else if (step === 'roadmap') {
        const project = await createProject(js, services);
        await roadmapThroughUi(win, js, waitForInRenderer, project, report, checks);
      } else if (step === 'importar-audio') {
        const project = await createProject(js, services);
        await importAudioThroughUi(win, js, waitForInRenderer, services.workflow.projectDir(project.id), report, checks);
      } else if (step === 'importar') {
        const project = await createProject(js, services);
        await importThroughUi(win, js, waitForInRenderer, project.dir, report, checks);
      } else if (step === 'prazo') {
        const project = await createProject(js, services);
        await retentionThroughUi(win, js, waitForInRenderer, project.dir, report, checks);
      } else if (step === 'dados') {
        const project = await createProject(js, services);
        const provider = process.env['LINTEL_SMOKE_PROVIDER'];
        const ask = (text: string) =>
          js<ChatResult>(`(${sendThroughUi})(${JSON.stringify({ provider, skill: 'eco', text, timeout: 240_000 })})`);
        await redactionThroughUi(win, js, waitForInRenderer, project.dir, services.workflow.agents, provider ? ask : null, report, checks);
      } else if (step === 'vocabulario') {
        const project = await createProject(js, services);
        await vocabularyThroughUi(win, js, waitForInRenderer, project.dir, report, checks);
      } else if (step === 'cobertura') {
        const project = await createProject(js, services);
        await coverageThroughUi(win, js, waitForInRenderer, project, report, checks);
      } else if (step === 'zoom') {
        const project = await createProject(js, services);
        const say = (text: string) => {
          const base = { model: null, runId: null, tools: [], files: [], diff: null, commit: null, thinking: null, provider: 'claude' as const };
          services.workflow.chat.addMessage(project.id, 'ata', { ...base, role: 'voce', text: 'Gere a ata da última reunião' });
          services.workflow.chat.addMessage(project.id, 'ata', { ...base, role: 'agente', text });
        };
        await zoomThroughUi(win, js, waitForInRenderer, project, say, report, checks);
      } else if (step === 'pauta') {
        const project = await createProject(js, services);
        await agendaThroughUi(win, js, waitForInRenderer, project, report, checks);
      } else if (step === 'mudanca') {
        const project = await createProject(js, services);
        await changeThroughUi(win, js, waitForInRenderer, project, services.artifacts.printer, report, checks);
      } else if (step === 'modelo') {
        const project = await createProject(js, services);
        await templateThroughUi(win, js, waitForInRenderer, project, services.artifacts.printer, report, checks);
      } else if (step === 'issues') {
        const project = await createProject(js, services);
        await issuesThroughUi(win, js, waitForInRenderer, project, report, checks);
      } else if (logins) {
        const provider = process.env['LINTEL_SMOKE_PROVIDER'];
        const ask = (text: string) =>
          js<ChatResult>(`(${sendThroughUi})(${JSON.stringify({ provider, skill: 'ata', text, timeout: 600_000 })})`);
        await firstStepsThroughUi(win, js, waitForInRenderer, services, logins, provider ? ask : null, report, checks);
      } else if (step === 'corrigir') {
        const project = await createProject(js, services);
        await correctionThroughUi(win, js, waitForInRenderer, project, report, checks);
      } else if (step === 'rascunho') {
        await draftBeforeKill(win, js, waitForInRenderer, await createProject(js, services), checks);
      } else if (step === 'rascunho-reabrir') {
        await draftAfterKill(win, js, waitForInRenderer, services.projects.index.list()[0]!, report, checks);
      } else if (step === 'rascunho-fechar') {
        await draftBeforeClose(win, js, waitForInRenderer, services.projects.index.list()[0]!, checks);
      } else if (step === 'mcp') {
        const project = await createProject(js, services);
        await mcpThroughUi(win, js, waitForInRenderer, project, report, checks);
      } else if (step === 'busca') {
        const project = await createProject(js, services);
        await searchThroughUi(win, js, waitForInRenderer, project, report, checks);
      } else if (step === 'copia') {
        const project = await createProject(js, services);
        await backupThroughUi(win, js, waitForInRenderer, services, project.dir, (dir) => (pickedFolder = dir), report, checks);
      } else if (step === 'clone') {
        const project = await createProject(js, services);
        await cloneThroughUi(win, js, waitForInRenderer, services, project, (dir) => (pickedFolder = dir), report, checks);
      } else if (step === 'provedores') {
        const providers = await js<{ row: string; detail: string; connected: boolean; commands: string[] }[]>(`(${providersInSettings})()`);
        report['provedores'] = providers;
        const expected = [
          ['Claude Code', 'winget install -e --id Anthropic.ClaudeCode', 'claude auth login'],
          ['Codex', 'winget install -e --id OpenAI.Codex', 'codex login'],
          ['OpenCode', 'winget install -e --id Anomaly.OpenCode', 'opencode auth login'],
        ] as const;
        checks['provedores'] = providers.length === expected.length && expected.every(([label, install, login]) => {
          const status = providers.find((p) => p.row.startsWith(label + ' '));
          return !!status?.detail && (status.connected ? !status.commands.length : status.commands[0] === install && status.commands[1] === login);
        });
      } else {
        const names = await js<string[]>(`(${sidebarProjects})()`);
        report['sidebar'] = names;
        checks['lista'] = names.includes(SMOKE_PROJECT);
      }

      if (step === 'reabrir') {
        const [job] = services.jobs.list();
        await services.jobs.idle();
        report['retomouNoPasso'] = countSteps[0];
        report['job'] = services.jobs.get(job?.id ?? '');
        const done = Number(process.env['LINTEL_SMOKE_CHECKPOINT']);
        checks['jobRetomado'] = done >= 3 && done < 20 && countSteps.length === 20 - done &&
          countSteps.every((step, i) => step === done + i + 1) && services.jobs.get(job?.id ?? '')?.state === 'pronto';
      }
    } catch (error) {
      report['erro'] = String(error);
      checks['semErro'] = false;
    }
    // Com LINTEL_SMOKE_SCREENSHOT=<pasta>, guarda como a tela ficou em cada passo.
    const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
    if (shots)
      // Num passo rápido a janela ainda não pintou; sem a espera, o capturePage falha.
      await new Promise((resolve) => setTimeout(resolve, 1000))
        .then(() => win.webContents.capturePage())
        .then((image) => writeFileSync(join(shots, `${step}.png`), image.toPNG()))
        .catch((error: unknown) => console.error('smoke: sem captura de tela', error));
    if (countJobId) {
      // Congela o job como numa queda antes de ler o último passo persistido.
      await services.jobs.discard();
      report['jobCheckpoint'] = services.jobs.get(countJobId)?.checkpoint;
    }
    // A mensagem vem do renderer por outro canal: dá tempo de a última chegar.
    await new Promise((resolve) => setTimeout(resolve, 200));
    checks['consoleSemErro'] = consoleErrors.length === 0;
    if (consoleErrors.length) report['console'] = consoleErrors;
    const ok = Object.values(checks).every(Boolean);
    console.log(`LINTEL_SMOKE ${JSON.stringify({ ok, checks, ...report })}`);
    // Quem mata o app neste passo é o smoke.mjs, com a edição ainda na tela.
    if (step === 'rascunho' && ok) return;
    if (step === 'rascunho-fechar' && ok) return win.close();
    app.exit(ok ? 0 : 1);
  });
}

async function createProject(js: <T>(code: string) => Promise<T>, services: Services) {
  await js(`(${createThroughUi})(${JSON.stringify(SMOKE_PROJECT)})`);
  const project = services.projects.index.list().find((p) => p.name === SMOKE_PROJECT);
  if (!project) throw new Error('projeto não criado');
  return project;
}

/** Três mensagens pelo chat da etapa Reunião, com o provedor escolhido no composer. */
async function agentThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  services: Services,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const provider = process.env['LINTEL_SMOKE_PROVIDER'] ?? 'claude';
  report['provider'] = provider;
  const project = await createProject(js, services);
  const send = (skill: string, text: string) =>
    js<ChatResult>(`(${sendThroughUi})(${JSON.stringify({ provider, skill, text, timeout: 240_000 })})`);

  // Com LINTEL_SMOKE_SCREENSHOT, fotografa o stream da primeira mensagem a cada 1,5s.
  const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
  let frame = 0;
  const filming = shots
    ? setInterval(() => {
        if (frame >= 16) return;
        const name = join(shots, `agente-${String(++frame).padStart(2, '0')}.png`);
        void win.webContents.capturePage().then((image) => writeFileSync(name, image.toPNG()));
      }, 1500)
    : null;
  const eco = await send('eco', 'Faça o eco deste projeto.');
  if (filming) clearInterval(filming);
  if (shots) writeFileSync(join(shots, 'agente-fim.png'), (await win.webContents.capturePage()).toPNG());
  report['eco'] = eco;
  // Raciocínio é do modelo: nem toda resposta pensa. Fica no relatório, não nas conferências.
  report['pensou'] = {
    noStream: eco.sawThinking,
    gravado: services.workflow.chat.messages(project.id, 'reunioes').some((m) => m.thinking),
  };
  const log = (await new GitRepo(project.dir).log()).map((c) => c.message);
  report['gitLog'] = log;
  checks['avisoNoPrimeiroUso'] = eco.consentShown;
  checks['stream'] = eco.sawStream;
  checks['ecoSemErro'] = !eco.timedOut && eco.errors.length === 0;
  checks['ecoMd'] = existsSync(join(project.dir, 'reunioes', 'eco.md'));
  checks['commit'] = log.length === 2 && eco.diffs > 0;

  const session = () => {
    const message = services.workflow.chat.messages(project.id, 'reunioes').filter((m) => m.role === 'voce').at(-1);
    const run = message?.runId && services.workflow.chat.getRun(message.runId);
    return run && services.workflow.chat.getSession(run.sessionId);
  };
  const first = session();
  const remote = first && first.providerSessionId;
  const agent = services.workflow.agents[provider as keyof typeof services.workflow.agents];
  const original = agent.run;
  let resumed = false;
  agent.run = async function* (input) {
    for await (const event of original.call(agent, input)) {
      if (event.type === 'sessao') resumed = !!remote && input.resume === remote && event.session === remote;
      yield event;
    }
  };
  const question = await send('eco', 'Qual o nome do projeto que você leu? Responda só o nome, sem escrever arquivo.')
    .finally(() => { agent.run = original; });
  report['pergunta'] = question;
  checks['avisoNaoVolta'] = !question.consentShown;
  const second = session();
  checks['respostaNova'] = !question.timedOut && !question.errors.length && question.lastAgent.includes(SMOKE_PROJECT);
  checks['mesmaSessao'] = resumed && !!second && second.providerSessionId === remote;
  checks['umaSessao'] = !!first && !!second && first.id === second.id;

  const outside = await send('fora', 'Rode a skill.');
  report['fora'] = outside;
  checks['foraDesfeito'] = !existsSync(join(project.dir, 'fora.md'));
  checks['foraErro'] = outside.errors.at(-1)?.includes('fora.md') ?? false;
}

/** Requisitos com documento: "Aprovar", a tag no git e a etapa desatualizada quando a ata muda. */
async function approveThroughUi(
  js: <T>(code: string) => Promise<T>,
  services: Services,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const project = await createProject(js, services);
  const git = new GitRepo(project.dir);
  const save = async (path: string, text: string) => {
    writeFileSync(join(project.dir, path), text);
    await git.commitAll(`${path.split('/')[0]}: muda`);
  };
  // Cada modo do convite abre a gravação nele, e não no da última vez.
  const modes = await js<(string | undefined)[]>(`(${inviteModesInRenderer})()`);
  report['modosDoConvite'] = modes;
  checks['modosDoConvite'] = modes.join() === 'rec-mode-hibrida,rec-mode-presencial,rec-mode-online';

  // A etapa vazia avisa a aprovação que falta, leva até ela e só destaca o "Gerar" quando nada a segura.
  await save('ata/ata.md', '# Ata\n\nDecidimos o portal.');
  const held = await js<EmptyStage & { opened: string }>(`(async () => {
    const held = await (${emptyStageInRenderer})();
    document.querySelector('[data-testid="stage-before"]')?.click();
    await new Promise((r) => setTimeout(r, 500));
    return { ...held, opened: document.querySelector('.trilho .passo[aria-current] .rotulo')?.textContent.trim() ?? '' };
  })()`);
  await approvePrevious(js, project, 'requisitos');
  const free = await js<EmptyStage>(`(${emptyStageInRenderer})()`);
  report['etapaVazia'] = { held, free };
  // O estado também no nome: o sinal não tem texto.
  const rail = await js<string[]>(`[...document.querySelectorAll('.trilho .passo')].map((b) => b.querySelector('app-stage-mark').className.trim() + ' ' + b.getAttribute('aria-label'))`);
  report['trilho'] = rail;
  checks['trilho'] = rail.slice(0, 3).join() === 'feito Reunião: feita,feito Ata: aprovada,falta Requisitos: não iniciada';
  checks['etapaVaziaAvisa'] = held.warning === 'Falta aprovar a Ata.' && !held.primary && held.opened === 'Ata';
  checks['etapaVaziaLivre'] = free.warning === null && free.primary;
  await save('requisitos/requisitos.md', '# Requisitos\n\n### RF-01\n\nO sistema deve emitir o boleto.');

  const result = await js<{ approved: string; rail: string; next: string }>(`(${approveInRenderer})()`);
  report['aprovar'] = result;
  checks['aprovadaNaTela'] = result.approved.includes('Aprovada por Marina (Financeiro)');
  checks['tag'] = (await git.annotatedTags('*')).some((t) => t.name === 'requisitos-aprovado-v1');
  checks['trilhoFeito'] = result.rail === 'feito';
  checks['seguinteComeca'] = result.next === 'Proponha a arquitetura';

  const pdf = join(dirname(app.getPath('userData')), 'smoke.pdf');
  const saved = await js<string>(`(${exportPdfInRenderer})()`);
  report['pdf'] = { saved, path: pdf, bytes: existsSync(pdf) ? statSync(pdf).size : 0 };
  const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
  if (shots && existsSync(pdf)) copyFileSync(pdf, join(shots, 'aprovar.pdf'));
  checks['pdf'] = saved === 'PDF salvo' && existsSync(pdf) && readFileSync(pdf).subarray(0, 5).toString() === '%PDF-';

  // A ata muda depois da aprovação: ao reabrir a etapa, os requisitos ficam desatualizados.
  await save('ata/ata.md', '# Ata\n\nDecidimos o portal e o app.');
  const stale = await js<string>(`(${staleInRenderer})()`);
  report['desatualizadaDepois'] = stale;
  checks['desatualizadaDepois'] = stale.includes('Uma etapa anterior mudou');

  // Os requisitos mudam: "Mudanças" na versão nova mostra a linha que saiu e a que entrou.
  await save('requisitos/requisitos.md', '# Requisitos\n\n### RF-01\n\nO sistema deve emitir o boleto e o pix.');
  const shown = await js<{ added: string[]; removed: string[] }>(`(${diffInRenderer})()`);
  const win = BrowserWindow.getAllWindows()[0];
  if (shots && win) writeFileSync(join(shots, 'aprovar-diff.png'), (await win.webContents.capturePage()).toPNG());
  const diff = { ...shown, closed: await js<boolean>(`(${closeDiffInRenderer})()`) };
  report['diff'] = diff;

  // Revisão em lote: dois blocos comentados viram uma mensagem só na conversa da etapa. Sem o aviso
  // de uso aceito, ela para no aviso, com a revisão no composer; o smoke não roda o agente.
  const marked = await js<number>(`(${reviewInRenderer})()`);
  if (shots && win) writeFileSync(join(shots, 'aprovar-revisao.png'), (await win.webContents.capturePage()).toPNG());
  const reviewed = await js<{ composer: string; consent: boolean; focused: boolean; after: string; trayGone: boolean }>(`(${sendReviewInRenderer})()`);
  report['revisao'] = { marked, ...reviewed };
  checks['revisaoEmLote'] =
    marked === 2 &&
    reviewed.composer.startsWith('Revisão em Requisitos: 2 comentários.') &&
    reviewed.composer.includes('Sobre "RF-01":\n   Separe em dois requisitos.') &&
    reviewed.composer.includes('Sobre "O sistema deve emitir o boleto e o pix.":\n   Diga o prazo.') &&
    reviewed.consent && reviewed.focused && reviewed.trayGone;
  checks['rascunhoVoltaDaRevisao'] = reviewed.after === reviewed.composer + '\n\nrascunho';
  checks['diffEntreVersoes'] =
    diff.added.some((t) => t.includes('boleto e o pix')) && diff.removed.some((t) => t.includes('o boleto.')) && diff.closed;
}

/** Passa pelas telas principais e captura cada uma em LINTEL_SMOKE_SCREENSHOT/tour-<tela>.png. */
async function tourThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  services: Services,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
  const shot = async (name: string) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    if (shots) writeFileSync(join(shots, `tour-${name}.png`), (await win.webContents.capturePage()).toPNG());
  };
  win.setContentSize(1280, 800);
  await shot('inicio');
  const shader = () => js<string>(`document.querySelector('[data-testid="shader"]')?.dataset.state ?? 'ausente'`);
  // Sem foco (o smoke pode rodar em segundo plano) o shader pausa; os dois contam como vivo.
  report['shader'] = await shader();
  checks['shaderInicio'] = report['shader'] === 'rodando' || report['shader'] === 'pausado';
  const reduced = (value: string) =>
    win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value }],
    });
  win.webContents.debugger.attach('1.3');
  await reduced('reduce');
  await new Promise((resolve) => setTimeout(resolve, 200));
  report['shaderReduzido'] = await shader();
  checks['shaderReduzido'] = report['shaderReduzido'] === 'parado';
  await reduced('');
  win.webContents.debugger.detach();

  await js(`document.querySelector('[data-testid="open-settings"]').click()`);
  const dark = () => js<boolean>(`matchMedia('(prefers-color-scheme: dark)').matches`);
  await js(`document.querySelector('[data-testid="theme-claro"]').click()`);
  await new Promise((resolve) => setTimeout(resolve, 300));
  const light = !(await dark());
  await js(`document.querySelector('[data-testid="theme-escuro"]').click()`);
  await new Promise((resolve) => setTimeout(resolve, 300));
  checks['temaTroca'] = light && (await dark()) && services.settings.get().appearance.theme === 'escuro';
  // Volta ao tema das capturas.
  const theme = process.env['LINTEL_SMOKE_THEME'] === 'light' ? 'claro' : process.env['LINTEL_SMOKE_THEME'] === 'dark' ? 'escuro' : 'sistema';
  await js(`document.querySelector('[data-testid="theme-${theme}"]').click()`);
  await new Promise((resolve) => setTimeout(resolve, 300));
  const materials = () => js<string>(`document.documentElement.dataset.materiais`);
  await js(`document.querySelector('[data-testid="materials-toggle"]').click()`);
  await new Promise((resolve) => setTimeout(resolve, 200));
  checks['materiaisOff'] = (await materials()) === 'off' && services.settings.get().appearance.materials === false;
  // Sem materiais, o início fica sem shader.
  await js(`document.querySelector('[data-testid="go-home"]').click()`);
  await new Promise((resolve) => setTimeout(resolve, 200));
  report['shaderSemMateriais'] = await shader();
  checks['shaderSemMateriais'] = report['shaderSemMateriais'] === 'ausente';
  await shot('inicio-sem-materiais');
  await js(`document.querySelector('[data-testid="open-settings"]').click()`);
  await new Promise((resolve) => setTimeout(resolve, 200));
  await js(`document.querySelector('[data-testid="materials-toggle"]').click()`);
  await new Promise((resolve) => setTimeout(resolve, 200));
  checks['materiaisOn'] = (await materials()) === 'on';
  await shot('configuracoes');
  const project = await createProject(js, services);
  await shot('reuniao');
  await openPanel(js);
  await js(`document.querySelector('[data-testid="chat-provider"]').click()`);
  checks['menuProvedor'] = await js<boolean>(`document.querySelectorAll('[data-testid^="chat-provider-"] svg').length >= 3`);
  // A lista vem do CLI do provedor; sem ele instalado, fica só o padrão.
  report['modelos'] = await js<number>(`(async () => {
    const waitFor = ${waitForInRenderer};
    await waitFor('[data-testid="model-padrao"]', 20000).catch(() => null);
    await new Promise((r) => setTimeout(r, 150));
    return document.querySelectorAll('[data-testid^="model-"]:not([data-testid="model-search"]):not([data-testid="model-picker"])').length;
  })()`);
  checks['modelosNoMenu'] = Number(report['modelos']) >= 1;
  await shot('provedor');
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  writeFileSync(join(project.dir, 'requisitos', 'requisitos.md'), SAMPLE_REQUIREMENTS);
  // Abrir a etapa relê o projeto no git: com o PC ocupado passa do tempo da captura, então espera a etapa.
  const openStage = (index: number) =>
    js(`(async () => {
      document.querySelectorAll('.trilho .passo')[${index}].click();
      await (${waitForInRenderer})('.trilho .passo:nth-of-type(${index + 1})[aria-current]', 10000);
    })()`);
  await openStage(2);
  await shot('requisitos');
  // O painel começa fechado; aberto, o documento fica à esquerda e a conversa à direita com 400px ou mais.
  await openPanel(js);
  const layout = () => js<SplitLayout>(`(${splitLayout})()`);
  report['layout1280'] = await layout();
  checks['documentoAEsquerda'] = isSideBySide(report['layout1280'] as SplitLayout);
  checks['sidebarAuto1280'] = (report['layout1280'] as SplitLayout).sidebar <= 60;
  // Vazia, a conversa convida a começar; com mensagem, o composer fica no rodapé.
  checks['composerNoMeio'] = await js<boolean>(`document.querySelector('app-stage-chat').classList.contains('inicio')`);
  await layoutGestures(win, js, report, checks, shot);
  win.setContentSize(1920, 1080);
  await shot('requisitos-1920');
  report['layout1920'] = await layout();
  checks['lado1920'] = isSideBySide(report['layout1920'] as SplitLayout) && (report['layout1920'] as SplitLayout).sidebar >= 240;
  win.setContentSize(1280, 800);
  const base = { model: null, runId: null, tools: [], files: [], diff: null, commit: null, thinking: null };
  services.workflow.chat.addMessage(project.id, 'ata', { ...base, role: 'voce', provider: 'claude', text: 'Gere a ata da última reunião' });
  services.workflow.chat.addMessage(project.id, 'ata', {
    ...base,
    role: 'agente',
    provider: 'claude',
    text: 'Escrevi a ata em `ata/ata.md`, com as três decisões e as duas pendências.',
  });
  await openStage(1);
  // A Ata ainda não tem documento: a etapa vazia, com o "Gerar", e o painel fechado.
  await js(`(${waitForInRenderer})('[data-testid="stage-generate"]').then(() => true)`);
  report['layoutSemDocumento'] = await layout();
  checks['etapaVazia'] =
    !(report['layoutSemDocumento'] as SplitLayout).conversation && (report['layoutSemDocumento'] as SplitLayout).togglePressed === 'false';
  await shot('etapa-vazia');
  await openPanel(js);
  await shot('conversa');
  checks['composerNoRodape'] = await js<boolean>(`(() => {
    const chat = document.querySelector('app-stage-chat');
    const composer = chat.querySelector('.composer').getBoundingClientRect();
    return !chat.classList.contains('inicio') && chat.getBoundingClientRect().bottom - composer.bottom < 40;
  })()`);
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))`);
  await shot('paleta');
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await openStage(2);
  win.setContentSize(1100, 700);
  await shot('minima');
  await openPanel(js);
  await shot('minima-painel');
  const narrow = await layout();
  checks['cincoNomesComPainel'] =
    isSideBySide(narrow) && (await js<boolean>(`[...document.querySelectorAll('.trilho .rotulo')].filter((el) => el.offsetWidth).length === 5`));
  // Fixa aberta pelo botão, mesmo abaixo de 1440px; o segundo clique volta ao automático.
  await js(`document.querySelector('[data-testid="toggle-sidebar"]').click()`);
  await shot('sidebar-fixa');
  checks['sidebarFixa'] = (await layout()).sidebar >= 240;
  await js(`document.querySelector('[data-testid="toggle-sidebar"]').click()`);
  await new Promise((resolve) => setTimeout(resolve, 300));
  checks['sidebarVoltaAuto'] = (await layout()).sidebar <= 60;

  // O início com projetos, e a preparação da gravação.
  win.setContentSize(1280, 800);
  await js(`document.querySelector('[data-testid="go-home"]').click()`);
  await shot('inicio-projetos');
  report['projetosNoInicio'] = await js<number>(`document.querySelectorAll('[data-testid="home-projects"] button').length`);
  checks['projetosNoInicio'] = report['projetosNoInicio'] === 1;
  await js(`document.querySelector('[data-testid="home-projects"] button').click()`);
  await js(`(${waitForInRenderer})('.trilho .passo').then((el) => el.click())`);
  await js(`(${waitForInRenderer})('[data-testid="new-recording"]').then((el) => el.click())`);
  await js(`(${waitForInRenderer})('[data-testid="rec-start"]:not([disabled])', 20000).then(() => true)`);
  await shot('gravacao-fontes');
}

interface SplitLayout {
  document: { left: number; right: number } | null;
  conversation: { left: number; right: number; width: number } | null;
  sidebar: number;
  divider: { x: number; y: number } | null;
  togglePressed: string | null;
  saved: string | null;
  viewport: number;
}

/** Colunas na tela: o que está escondido (display: none) volta como null. */
const splitLayout = `() => {
  const box = (sel) => {
    const el = document.querySelector(sel);
    if (!el || !el.offsetWidth) return null;
    const r = el.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) };
  };
  const divider = document.querySelector('[data-testid="divider"]')?.getBoundingClientRect();
  const toggle = document.querySelector('[data-testid="toggle-conversation"]');
  return {
    document: box('[data-testid="document-column"]'),
    conversation: box('[data-testid="conversation-column"]'),
    sidebar: Math.round(document.querySelector('app-sidebar').getBoundingClientRect().width),
    divider: divider ? { x: Math.round(divider.left + divider.width / 2), y: Math.round(divider.top + divider.height / 2) } : null,
    togglePressed: toggle?.getAttribute('aria-pressed') ?? null,
    saved: localStorage.getItem('lintel.conversa'),
    viewport: innerWidth,
  };
}`;

/** O painel fecha a cada etapa aberta; aberto, fica como está. */
async function openPanel(js: <T>(code: string) => Promise<T>): Promise<void> {
  await js(`(async () => {
    const toggle = await (${waitForInRenderer})('[data-testid="toggle-conversation"]');
    if (toggle.getAttribute('aria-pressed') !== 'true') toggle.click();
    await new Promise((r) => setTimeout(r, 300));
  })()`);
}

function isSideBySide(layout: SplitLayout): boolean {
  return !!layout.document && !!layout.conversation && layout.document.right <= layout.conversation.left && layout.conversation.width >= 400;
}

/**
 * O ícone, o Ctrl+\ e o Ctrl+J escondem e mostram o painel; arrastar o divisor (eventos de mouse de
 * verdade) até a borda fecha, e o campo embaixo do documento traz de volta.
 */
async function layoutGestures(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
  shot: (name: string) => Promise<void>,
): Promise<void> {
  const layout = () => js<SplitLayout>(`(${splitLayout})()`);
  const wait = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));
  const backslash = `document.dispatchEvent(new KeyboardEvent('keydown', { key: '\\\\', code: 'Backslash', ctrlKey: true, bubbles: true }))`;

  await js(backslash);
  await wait();
  const hidden = await layout();
  await shot('so-documento');
  checks['atalhoEsconde'] = !hidden.conversation && !!hidden.document && hidden.togglePressed === 'false';
  await js(backslash);
  await wait();
  checks['atalhoMostra'] = isSideBySide(await layout());

  await js(`document.querySelector('[data-testid="toggle-conversation"]').click()`);
  await wait();
  checks['iconeEsconde'] = !(await layout()).conversation;
  await js(`document.querySelector('[data-testid="toggle-conversation"]').click()`);
  await wait();
  const shown = await layout();
  checks['iconeMostra'] = isSideBySide(shown) && shown.togglePressed === 'true';

  // Ctrl+J também fecha e abre, com o campo focado, e o que estava escrito continua lá.
  const ctrlJ = `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', code: 'KeyJ', ctrlKey: true, bubbles: true }))`;
  await js(`(() => { const el = document.querySelector('[data-testid="chat-input"]'); el.value = 'rascunho'; el.dispatchEvent(new Event('input')); })()`);
  await js(ctrlJ);
  await wait();
  checks['ctrlJFecha'] = !(await layout()).conversation;
  await shot('painel-fechado');
  await js(ctrlJ);
  await wait();
  checks['ctrlJAbreNoCampo'] = await js<boolean>(`document.activeElement.matches('[data-testid="chat-input"]')`);
  checks['rascunhoFica'] = await js<boolean>(`document.querySelector('[data-testid="chat-input"]').value === 'rascunho'`);
  await js(`(() => { const el = document.querySelector('[data-testid="chat-input"]'); el.value = ''; el.dispatchEvent(new Event('input')); })()`);

  const drag = async (from: { x: number; y: number }, toX: number) => {
    win.webContents.sendInputEvent({ type: 'mouseDown', x: from.x, y: from.y, button: 'left', clickCount: 1 });
    for (let i = 1; i <= 6; i++)
      win.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(from.x + ((toX - from.x) * i) / 6), y: from.y, modifiers: ['leftbuttondown'] });
    win.webContents.sendInputEvent({ type: 'mouseUp', x: toX, y: from.y, button: 'left', clickCount: 1 });
    await wait();
  };
  if (!shown.divider) throw new Error('sem divisor');
  await drag(shown.divider, shown.divider.x - 120);
  const wider = await layout();
  report['arrasto'] = { antes: shown.conversation?.width, depois: wider.conversation?.width, salvo: wider.saved };
  checks['arrastoAlarga'] = (wider.conversation?.width ?? 0) - (shown.conversation?.width ?? 0) > 100 && !!wider.saved;
  const [width] = win.getContentSize();
  await drag(wider.divider ?? shown.divider, (width ?? 1280) - 40);
  const collapsed = await layout();
  await shot('conversa-recolhida');
  checks['arrastoRecolhe'] = !collapsed.conversation && !collapsed.divider;
  await js(`document.querySelector('[data-testid="dock-ask"]').click()`);
  await wait();
  checks['campoTraz'] = isSideBySide(await layout());
  // Duplo clique volta à largura padrão.
  await js(`document.querySelector('[data-testid="divider"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`);
  await wait();
  const reset = await layout();
  checks['duploCliquePadrao'] = !reset.saved;
}

const SAMPLE_REQUIREMENTS = `# Agenda online

Requisitos tirados da ata de 12/12. **Três pontos** ficaram em aberto.

## Funcionais

1. Quando o paciente escolher um horário livre, o sistema deve reservá-lo por 10 minutos.
2. Se o paciente cancelar com menos de 24h, o sistema deve registrar a falta.
3. O encaixe de urgência só entra com confirmação da recepção.

## Em aberto

- Prazo para cancelar sem multa: \`24h\` ou \`48h\`?
- Quem confirma o encaixe de urgência.

> A reunião não decidiu se o paciente pode remarcar pelo WhatsApp.
`;

/** Gravação pela etapa Reunião. A pasta da reunião é a mais nova de `reunioes/`. */
async function recordThroughUi(
  step: Step,
  js: <T>(code: string) => Promise<T>,
  services: Services,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  if (step === 'gravar') await js(`(${createThroughUi})(${JSON.stringify(SMOKE_PROJECT)})`);
  else await js(`(${openFirstProject})()`);
  const project = services.projects.index.list().find((p) => p.name === SMOKE_PROJECT);
  if (!project) throw new Error('projeto não encontrado');
  const folder = join(project.dir, 'reunioes');
  const latest = () =>
    readdirSync(folder, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => join(folder, d.name))
      .sort()
      .at(-1) ?? '';
  const size = (file: string) => (existsSync(file) ? statSync(file).size : 0);

  if (step === 'gravar-reabrir') {
    const items = await js<string[]>(`(${meetingItems})()`);
    report['reunioes'] = items;
    const dir = latest();
    const meta = readFileSync(join(dir, 'meta.yaml'), 'utf8');
    report['meta'] = meta;
    checks['interrompida'] = items.some((i) => i.includes('interrompida')) && /interrupted: true/.test(meta);
    // A queda saiu com uns 3 s gravados; o reparo aproveita o que chegou ao disco.
    checks['audioAteQueda'] = repairedWav(readFileSync(join(dir, 'mic.wav')));
    const recovers = (message: string) => message.startsWith('reunioes: recupera');
    // A janela abre sem esperar o commit da recuperação.
    let log: string[] = [];
    for (let i = 0; i < 40 && !log.some(recovers); i++) {
      if (i) await new Promise((done) => setTimeout(done, 250));
      log = (await new GitRepo(project.dir).log()).map((c) => c.message);
    }
    report['gitLog'] = log;
    // A reunião recuperada também entra na fila da transcrição, que pode commitar logo depois.
    checks['commitRecupera'] = log.slice(0, 2).some(recovers);
    return;
  }

  // Um benchmark que libera o ao vivo: a gravação de 8 s mostra o rascunho do transcritor falso.
  if (step === 'gravar') services.settings.update({ whisper: { model: 'small', live: true, rtf: { small: 0.1 }, measuredAt: '' } });
  const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
  const win = BrowserWindow.getAllWindows()[0];
  const shot = async (name: string) => {
    if (shots && win) writeFileSync(join(shots, `${name}.png`), (await win.webContents.capturePage()).toPNG());
  };
  // Aos 7 s a gravação de 8 s já tem nota e rascunho na tela.
  if (step === 'gravar') {
    const setup = await js<Record<string, unknown>>(`(${setupInRenderer})()`);
    report['preparacao'] = setup;
    checks['erroMantemPreparacao'] = setup['kept'] === true && String(setup['message']).includes('negado');
    checks['microfoneSalvoAusente'] = String(setup['missing']).includes('não encontrado') && !String(setup['mics']).includes('não encontrado');
    checks['setasTrocamModo'] = setup['arrow'] === 'Presencial';
    checks['focoNaPreparacao'] = setup['focused'] === true;
    checks['sairFechaPreparacao'] = setup['closed'] === true;
    await shot('gravar-preparar');
    await js(`document.querySelector('[data-testid="rec-cancel"]').click()`);
  }
  const live = step === 'gravar' && shots ? new Promise((resolve) => setTimeout(resolve, 7000)).then(() => shot('gravar-ao-vivo')) : null;
  const result = await js<RecordResult>(`(${recordInRenderer})(${JSON.stringify({ seconds: step === 'gravar' ? 8 : 3, stop: step === 'gravar' })})`);
  await live;
  if (step === 'gravar') await shot('gravar-lista');
  report['gravacao'] = result;
  checks['timer'] = result.timer !== '00:00';
  checks['medidor'] = result.level > 0;
  checks['ondaNoChat'] = result.wave > 8;
  checks['notaNaTela'] = result.notes === 1;
  if (step === 'gravar') checks['rascunhoAoVivo'] = result.draft.some((line) => line.includes('mic.'));
  if (step === 'gravar-queda') {
    // Dá tempo de o último pedaço chegar ao disco antes da queda.
    await new Promise((resolve) => setTimeout(resolve, 500));
    checks['gravando'] = size(join(latest(), 'mic.wav')) > 44;
    return;
  }

  const dir = latest();
  const wavs = readdirSync(dir).filter((f) => f.endsWith('.wav'));
  report['arquivos'] = readdirSync(dir);
  report['tamanhos'] = Object.fromEntries(wavs.map((f) => [f, size(join(dir, f))]));
  checks['semErro'] = !result.error;
  // 4 s a 16 kHz mono 16 bits são 128 kB; aceita uma folga para o início e o fim.
  checks['micWav'] = size(join(dir, 'mic.wav')) > 44 + 3 * 16000 * 2;
  checks['sistemaWav'] = size(join(dir, 'sistema.wav')) > 44;
  const duration = Number(/^durationSec: ([\d.]+)\s*$/m.exec(readFileSync(join(dir, 'meta.yaml'), 'utf8'))?.[1]);
  checks['ficha'] = duration >= 6 && duration <= 12;
  checks['captura'] = existsSync(join(dir, 'captura.json'));
  checks['notas'] = readFileSync(join(dir, 'notas.md'), 'utf8').includes('nota do smoke');
  checks['lista'] = result.items === 1;
  // A passada final entra na fila ao parar; a lista mostra o estado até ficar pronta.
  await until(() => existsSync(join(dir, 'transcricao.json')));
  const transcript = await js<string | null>(`(${transcriptState})()`);
  report['transcricao'] = transcript;
  checks['transcricaoNaLista'] = transcript === 'pronta';
  checks['transcricaoMd'] = readFileSync(join(dir, 'transcricao.md'), 'utf8').includes('**Você**');
  const playback = await js<PlaybackResult>(`(${playTranscript})()`);
  report['reproducao'] = playback;
  checks['transcricaoClicavel'] = playback.lines >= 2 && playback.played;
  checks['ondaTranscricao'] = playback.bars >= 20 && playback.tallBars > 5;
  // Pular para o fim só funciona se o protocolo do áudio atende pedidos parciais.
  checks['audioPula'] = playback.afterSeek >= 6;
  checks['controlesReproducao'] = playback.rate === '1,25×' && playback.paused;
  // A nota "00:01" aparece entre as falas e o tempo dela, no notas.md, leva ao trecho tocando.
  checks['notaNaTranscricao'] = playback.notes === 1;
  checks['notaLevaAoTrecho'] = playback.fromNote && playback.citedMarked;
  // Sem fone, o AEC3 roda no utilityProcess e devolve o microfone limpo do mesmo tamanho.
  checks['micSemEco'] = size(join(dir, 'mic-sem-eco.wav')) === size(join(dir, 'mic.wav'));
  const repo = new GitRepo(project.dir);
  const log = (await repo.log()).map((c) => c.message);
  report['gitLog'] = log;
  checks['commit'] = log[1]?.startsWith('reunioes: grava') ?? false;
  checks['commitTranscreve'] = log[0]?.startsWith('reunioes: transcreve') ?? false;
  checks['audioFora'] = audioOutsideGit(project.dir) && !(await repo.changes()).some((c) => /\.wav$/i.test(c.path));

  // A chamada passou pela separação de falantes: o painel pede o nome, e ele vai para a transcrição.
  const naming = await js<NamingResult>(`(${nameSpeaker})()`);
  report['nomes'] = naming;
  checks['painelNomes'] = naming.panel && naming.rows >= 1;
  checks['nomeNaTela'] = naming.label === 'Ana Smoke' && !naming.panelAfter;
  checks['nomeNaTranscricao'] = readFileSync(join(dir, 'transcricao.md'), 'utf8').includes('**Ana Smoke**');
  checks['commitNomes'] = (await repo.log())[0]?.message.startsWith('reunioes: dá nome') ?? false;

  const voices = await js<{ listed: string | null; deleted: boolean }>(`(${manageVoices})()`);
  report['vozes'] = voices;
  checks['vozListada'] = voices.listed?.includes('Ana Smoke') ?? false;
  checks['vozApagada'] = voices.deleted;

  // Rastreabilidade (fase 4): o tempo na origem de um requisito abre a reunião citada, tocando dali.
  const meetingId = dir.split(/[\\/]/).at(-1) ?? '';
  writeFileSync(
    join(project.dir, 'requisitos', 'requisitos.md'),
    `# Requisitos\n\n### RF-01\n\nO sistema deve tocar o trecho.\n\n**Origem:** Você, reunião ${meetingId} \`00:02\`\n`,
  );
  await repo.commitAll('requisitos: origem do smoke');
  const origin = await js<{ fromOrigin: boolean; citedMarked: boolean }>(`(${originInRenderer})()`);
  report['origem'] = origin;
  checks['origemLevaAoTrecho'] = origin.fromOrigin && origin.citedMarked;
}

/**
 * Fase 3b: matar a separação de falantes no meio não derruba a gravação nem a tela, e ela recomeça
 * (`runJobWorker`). O processo é morto de fora, como o Gerenciador de Tarefas faria.
 */
async function diarizeCrashDuringRecording(
  js: <T>(code: string) => Promise<T>,
  services: Services,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const wav = process.env['LINTEL_SMOKE_WAV'];
  if (!wav || !process.env['LINTEL_SMOKE_MODELS']) throw new Error('faltam LINTEL_SMOKE_WAV e LINTEL_SMOKE_MODELS');
  const project = await createProject(js, services);
  await js(`(${recordInRenderer})(${JSON.stringify({ seconds: 3, stop: false })})`);
  const folder = join(project.dir, 'reunioes');
  const meeting = readdirSync(folder, { withFileTypes: true }).find((d) => d.isDirectory())?.name;
  const mic = join(folder, meeting ?? '', 'mic.wav');
  const size = () => (existsSync(mic) ? statSync(mic).size : 0);
  const timer = () => js<string>(`document.querySelector('[data-testid="rec-timer"]')?.textContent.trim() ?? ''`);
  const worker = (skip?: number) =>
    app.getAppMetrics().find((m) => m.type === 'Utility' && m.name === 'Lintel: separação de falantes' && m.pid !== skip)?.pid;

  // WAV de 16 kHz mono 16 bits: 32 bytes por milissegundo depois do cabeçalho.
  const durationMs = Math.floor((statSync(wav).size - 44) / 32);
  const started = Date.now();
  const running = services.meetings.diarizer.diarize(wav, { speech: [{ startMs: 0, endMs: durationMs }], threads: 2 }, new AbortController().signal);
  await until(() => worker() !== undefined, 20_000);
  const first = worker() ?? 0;
  await new Promise((resolve) => setTimeout(resolve, 3000));
  const before = { bytes: size(), timer: await timer() };
  process.kill(first);
  const pinged = Date.now();
  await js('1');
  const pingMs = Date.now() - pinged;
  await until(() => worker(first) !== undefined, 20_000);
  const second = worker(first);
  const result = await running;
  const after = { bytes: size(), timer: await timer() };
  const speakers = new Set(result.turns.map((t) => t.speaker)).size;
  report['queda'] = { primeiro: first, segundo: second, pingMs, antes: before, depois: after, segundos: (Date.now() - started) / 1000, falantes: speakers, turnos: result.turns.length };
  checks['recomecou'] = second !== undefined && second !== first;
  checks['separouDepoisDaQueda'] = speakers >= 2;
  checks['telaRespondeu'] = pingMs < 1000;
  checks['gravacaoSeguiu'] = after.bytes > before.bytes && after.timer !== before.timer;
  const stopped = await js<number>(`(async () => {
    document.querySelector('[data-testid="rec-stop"]').click();
    const waitFor = ${waitForInRenderer};
    await waitFor('[data-testid="meeting-item"]', 20000);
    return document.querySelectorAll('[data-testid="meeting-item"]').length;
  })()`);
  checks['gravacaoParou'] = stopped === 1;
}

async function until(check: () => boolean, timeoutMs = 10_000): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error('tempo esgotado');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

// As funções abaixo rodam dentro do renderer, via executeJavaScript: só usam o DOM.

/** O estado da transcrição da reunião mais nova, esperando a lista sair de "na fila" e "transcrevendo". */
const transcriptState = `async () => {
  const started = Date.now();
  for (;;) {
    const state = document.querySelector('[data-testid="meeting-transcript"]')?.getAttribute('data-state') ?? null;
    if (state === 'pronta' || state === 'falhou' || Date.now() - started > 10000) return state;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}`;

const waitForInRenderer = `
  (selector, timeout = 60000) => new Promise((resolve, reject) => {
    const started = Date.now();
    const poll = () => {
      const el = document.querySelector(selector);
      if (el && (el.textContent?.trim() || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'BUTTON')) resolve(el);
      else if (Date.now() - started > timeout) reject(new Error('não apareceu: ' + selector));
      else setTimeout(poll, 50);
    };
    poll();
  })
`;

const isolationProbe = `async () => {
  // Na sidebar: no rodapé quando aberta e no atributo sempre (recolhida, ela não mostra a versão).
  let version = null;
  for (let i = 0; i < 200 && !version; i++) {
    version = document.querySelector('app-sidebar')?.dataset.version || null;
    if (!version) await new Promise((r) => setTimeout(r, 50));
  }
  return {
    require: typeof require,
    process: typeof process,
    windowRequire: typeof window.require,
    api: typeof window.api,
    version,
  };
}`;

/** Clica em cada modo do convite da Reunião vazia e devolve o que a preparação marcou. O microfone fica negado: o da máquina não abre. */
const inviteModesInRenderer = `async () => {
  const waitFor = ${waitForInRenderer};
  const media = navigator.mediaDevices;
  media.getUserMedia = media.getDisplayMedia = async () => { throw new DOMException('', 'NotAllowedError'); };
  document.querySelectorAll('.trilho .passo')[0].click();
  const chosen = [];
  for (const label of ['Híbrida', 'Presencial', 'Online']) {
    await waitFor('.modos button');
    [...document.querySelectorAll('.modos button')].find((b) => b.textContent.includes(label)).click();
    await waitFor('[data-testid="rec-retry"]', 20000);
    chosen.push(document.querySelector('[data-testid="rec-setup"] [aria-checked="true"]')?.dataset.testid);
    document.querySelector('[data-testid="rec-cancel"]').click();
  }
  delete media.getUserMedia;
  delete media.getDisplayMedia;
  return chosen;
}`;

interface EmptyStage {
  warning: string | null;
  primary: boolean;
}

/** Abre os Requisitos ainda vazios, saindo antes para reler o projeto, e lê o aviso e o destaque do "Gerar". */
const emptyStageInRenderer = `async () => {
  const waitFor = ${waitForInRenderer};
  document.querySelectorAll('.trilho .passo')[1].click();
  await new Promise((r) => setTimeout(r, 500));
  document.querySelectorAll('.trilho .passo')[2].click();
  await waitFor('.trilho .passo:nth-of-type(3)[aria-current]');
  const generate = await waitFor('[data-testid="stage-generate"]');
  await new Promise((r) => setTimeout(r, 500));
  return {
    warning: document.querySelector('[data-testid="stage-blocked"] span')?.textContent.trim() ?? null,
    primary: generate.classList.contains('btn-primary'),
  };
}`;

const approveInRenderer = `async () => {
  const waitFor = ${waitForInRenderer};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // O arquivo mudou por fora com a etapa aberta: sair e voltar relê.
  document.querySelectorAll('.trilho .passo')[1].click();
  await waitFor('.trilho .passo:nth-of-type(2)[aria-current]');
  document.querySelectorAll('.trilho .passo')[2].click();
  (await waitFor('[data-testid="approve"]:not(:disabled)')).click();
  const input = await waitFor('[data-testid="approver-input"]');
  input.value = 'Marina (Financeiro)';
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  // Aprovar troca de etapa e já pede a arquitetura: aqui, para no aviso de envio.
  await waitFor('.trilho .passo:nth-of-type(4)[aria-current]');
  const next = await waitFor('[data-testid="consent-dialog"][open]').then(() => document.querySelector('[data-testid="chat-input"]').value, () => '');
  document.querySelectorAll('.trilho .passo')[2].click();
  const started = Date.now();
  let approved = '';
  while (!approved.includes('Aprovada por') && Date.now() - started < 10000) {
    await sleep(50);
    approved = document.querySelector('[data-testid="approval"]')?.textContent?.trim() ?? '';
  }
  // Na etapa seguinte, o ponto dos requisitos aparece como feito.
  document.querySelectorAll('.trilho .passo')[3].click();
  await waitFor('.trilho .passo:nth-of-type(4)[aria-current]');
  const rail = document.querySelectorAll('.trilho app-stage-mark')[2]?.classList.contains('feito') ? 'feito' : '';
  return { approved, rail, next };
}`;

const exportPdfInRenderer = `async () => {
  const waitFor = ${waitForInRenderer};
  document.querySelectorAll('.trilho .passo')[2].click();
  // Até a etapa trocar, o botão na tela ainda é o da anterior.
  await waitFor('.trilho .passo:nth-of-type(3)[aria-current]');
  // Desabilitado enquanto a aprovação termina: um clique antes disso não faz nada.
  (await waitFor('[data-testid="export-pdf"]:not(:disabled)')).click();
  return (await waitFor('[data-testid="pdf-saved"]', 20000)).textContent.trim();
}`;

const diffInRenderer = `async () => {
  const waitFor = ${waitForInRenderer};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelectorAll('.trilho .passo')[3].click();
  await waitFor('.trilho .passo[aria-label^="Arquitetura"][aria-current]');
  document.querySelectorAll('.trilho .passo')[2].click();
  await waitFor('.trilho .passo[aria-label^="Requisitos"][aria-current]');
  // Espera a lista com a versão nova e o painel livre (o botão fica desabilitado enquanto ele carrega).
  const started = Date.now();
  let button = null;
  while (Date.now() - started < 60000) {
    button = document.querySelector('[data-testid="version-diff"]');
    if (button && !button.disabled && document.querySelectorAll('[data-testid="stage-version"]').length >= 3) break;
    button = null;
    await sleep(50);
  }
  if (!button) throw new Error('A nova versão de requisitos não apareceu.');
  document.querySelector('[data-testid="toggle-conversation"]').click();
  document.querySelector('#aba-historico').click();
  button.click();
  await waitFor('[data-testid="diff-added"]');
  const texts = (id) => [...document.querySelectorAll('[data-testid="' + id + '"]')].map((el) => el.textContent.trim());
  const result = { added: texts('diff-added'), removed: texts('diff-removed') };
  return result;
}`;

const closeDiffInRenderer = `async () => {
  document.querySelector('[data-testid="version-diff"][aria-expanded="true"]').click();
  await new Promise((r) => setTimeout(r, 200));
  document.querySelector('[data-testid="panel-close"]').click();
  return !document.querySelector('app-version-diff') && !!document.querySelector('app-markdown-view');
}`;

/** Comenta os dois primeiros blocos do documento e devolve quantos ficaram marcados. */
const reviewInRenderer = `async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const notes = ['Separe em dois requisitos.', 'Diga o prazo.'];
  const buttons = [...document.querySelectorAll('[data-testid="block-comment"]')];
  for (const [i, note] of notes.entries()) {
    buttons[i].click();
    await sleep(100);
    const field = document.querySelectorAll('[data-testid="review-note"]')[i];
    field.value = note;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  await sleep(100);
  return document.querySelectorAll('app-markdown-view .bloco.marcado').length;
}`;

/**
 * "Enviar revisão" com um rascunho no composer: a mensagem entra no lugar dele e para no aviso de
 * uso, com o foco no aviso. Cancelado o aviso, "Trazer agora" junta o rascunho à revisão.
 */
const sendReviewInRenderer = `async () => {
  const waitFor = ${waitForInRenderer};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const input = document.querySelector('[data-testid="chat-input"]');
  input.value = 'rascunho';
  input.dispatchEvent(new Event('input'));
  (await waitFor('[data-testid="review-send"]')).click();
  const started = Date.now();
  let consent = false;
  while (Date.now() - started < 5000 && !consent) {
    consent = !!document.querySelector('[data-testid="consent-dialog"][open]');
    await sleep(50);
  }
  await sleep(200);
  const composer = input.value;
  const dialog = document.querySelector('[data-testid="consent-dialog"]');
  const focused = !!dialog?.contains(document.activeElement);
  dialog?.querySelector('.btn-ghost, .btn:not(.btn-primary)')?.click();
  (await waitFor('[data-testid="chat-kept"] button')).click();
  await sleep(100);
  return {
    composer,
    consent,
    focused,
    after: input.value,
    trayGone: !document.querySelector('[data-testid="review"]'),
  };
}`;

const staleInRenderer = `async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelectorAll('.trilho .passo')[2].click();
  const started = Date.now();
  let text = '';
  while (!text.includes('Uma etapa anterior') && Date.now() - started < 10000) {
    await sleep(50);
    text = document.querySelector('[data-testid="approval"]')?.textContent?.trim() ?? '';
  }
  return text;
}`;

/** "Novo projeto" abre o seletor de pasta; no smoke, ele devolve a pasta com o nome do projeto. */
const createThroughUi = `async (name) => {
  const waitFor = ${waitForInRenderer};
  (await waitFor('[data-testid="new-project"]')).click();
  await waitFor('[data-testid="stage-version"]');
  // Recolhida, a sidebar mostra só a inicial; o nome fica no title.
  const names = [...document.querySelectorAll('app-sidebar .projeto')].map((el) => el.textContent + ' ' + el.title);
  if (!names.some((text) => text.includes(name))) throw new Error('o projeto não apareceu na sidebar: ' + names);
}`;

interface ChatResult {
  consentShown: boolean;
  sawStream: boolean;
  sawThinking: boolean;
  timedOut: boolean;
  lastAgent: string;
  errors: string[];
  diffs: number;
}

const sendThroughUi = `async ({ provider, skill, text, timeout }) => {
  const waitFor = ${waitForInRenderer};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const byId = (id) => document.querySelector('[data-testid="' + id + '"]');
  const answers = () => [...document.querySelectorAll('[data-testid="chat-agent"], [data-testid="chat-error"]')];
  await waitFor('[data-testid="chat-send"]');
  for (const [id, value] of [['chat-provider', provider], ['chat-skill', skill]]) {
    byId(id).click();
    await waitFor('[data-testid="' + id + '-' + value + '"]');
    byId(id + '-' + value).click();
    // O trilho de provedores deixa o seletor aberto, como no T3: fecha para não cobrir o stream.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(50);
  }
  byId('chat-input').value = text;
  byId('chat-input').dispatchEvent(new Event('input', { bubbles: true }));
  await sleep(50);
  const before = answers().length;
  byId('chat-send').click();
  let consentShown = false;
  let sawStream = false;
  let sawThinking = false;
  let timedOut = true;
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const accept = byId('consent-accept');
    if (accept) {
      consentShown = true;
      accept.click();
    }
    if (document.querySelector('[data-testid="chat-stream"] .texto, [data-testid="chat-stream"] .linha li')) sawStream = true;
    if (document.querySelector('[data-testid="chat-stream"] [data-testid="turn-thinking"] .corpo p')?.textContent.trim().length > 1) sawThinking = true;
    if (!byId('chat-stream') && answers().length > before && byId('chat-send')) {
      timedOut = false;
      break;
    }
    await sleep(100);
  }
  const current = answers().slice(before);
  const agents = current.filter((el) => el.dataset.testid === 'chat-agent');
  return {
    consentShown,
    sawStream,
    sawThinking,
    timedOut,
    lastAgent: agents.at(-1)?.textContent.trim() ?? '',
    errors: current.filter((el) => el.dataset.testid === 'chat-error').map((e) => e.textContent.trim()),
    diffs: document.querySelectorAll('[data-testid="chat-diff"]').length,
  };
}`;

const providersInSettings = `async () => {
  const waitFor = ${waitForInRenderer};
  (await waitFor('[data-testid="open-settings"]')).click();
  await waitFor('[data-testid="provider-status"]', 60000);
  return [...document.querySelectorAll('[data-testid="provider-status"]')].map((el) => ({
    row: el.innerText.replace(/\\s+/g, ' ').trim(),
    detail: el.querySelector('[data-testid="provider-detail"]')?.textContent.trim(),
    connected: !!el.querySelector('.estado.ok'),
    commands: [...el.querySelectorAll('.comando')].map((command) => command.textContent.trim()),
  }));
}`;

interface RecordResult {
  timer: string;
  level: number;
  /** Maior barra da onda em cima do composer, em %: 8 é o piso, acima disso é áudio. */
  wave: number;
  notes: number;
  /** As falas do rascunho ao vivo na tela antes de parar. */
  draft: string[];
  items: number;
  error: string | null;
}

const openFirstProject = `async () => {
  const waitFor = ${waitForInRenderer};
  (await waitFor('app-sidebar .projeto')).click();
  // O projeto reabre na etapa que espera a pessoa, que pode não ser a Reunião.
  (await waitFor('.trilho .passo')).click();
  await waitFor('[data-testid="new-recording"]');
}`;

/** Abre a preparação com o microfone negado, tenta de novo já liberado e troca de modo pelas setas. */
const setupInRenderer = `async () => {
  const waitFor = ${waitForInRenderer};
  const selected = () => document.querySelector('[data-testid="rec-setup"] [aria-checked="true"]');
  const media = navigator.mediaDevices;
  const prefs = await window.api.meetings.prefs();
  await window.api.meetings.prefs({ ...prefs, micId: 'desligado' });
  media.getUserMedia = async () => { throw new DOMException('', 'NotAllowedError'); };
  const opener = await waitFor('[data-testid="new-recording"]');
  opener.focus();
  opener.click();
  const retry = await waitFor('[data-testid="rec-retry"]', 20000);
  const message = document.querySelector('[data-testid="rec-error"]')?.textContent.trim() ?? null;
  const kept = !!document.querySelector('[data-testid="rec-setup"] [data-testid="rec-mic"]');
  await new Promise((r) => setTimeout(r, 200));
  const focused = document.activeElement === selected();
  delete media.getUserMedia;
  retry.click();
  while (!document.querySelector('[data-testid="rec-error"]')?.textContent.includes('não encontrado')) await new Promise((r) => setTimeout(r, 50));
  const mic = await waitFor('[data-testid="rec-mic"]');
  await new Promise((r) => setTimeout(r, 200));
  const missing = mic.selectedOptions[0].textContent.trim();
  mic.value = '';
  mic.dispatchEvent(new Event('change', { bubbles: true }));
  await waitFor('[data-testid="rec-start"]:not([disabled])', 20000);
  const press = (key) => selected().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  press('ArrowRight');
  await waitFor('[data-testid="rec-mode-presencial"][aria-checked="true"]');
  const arrow = document.activeElement.querySelector('b')?.textContent.trim();
  const mics = [...mic.options].map((option) => option.textContent.trim());
  await waitFor('[data-testid="rec-start"]:not([disabled])', 20000);
  document.querySelectorAll('.trilho .passo')[1].click();
  await new Promise((r) => setTimeout(r, 500));
  document.querySelectorAll('.trilho .passo')[0].click();
  const again = await waitFor('[data-testid="new-recording"]');
  const closed = !document.querySelector('[data-testid="rec-setup"]');
  await window.api.meetings.prefs(prefs);
  again.click();
  await waitFor('[data-testid="rec-mode-online"][aria-checked="true"]');
  await waitFor('[data-testid="rec-start"]:not([disabled])', 20000);
  await new Promise((r) => setTimeout(r, 1500));
  return { message, kept, focused, missing, mics, arrow, closed };
}`;

const recordInRenderer = `async ({ seconds, stop }) => {
  const waitFor = ${waitForInRenderer};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const errorText = () => document.querySelector('[data-testid="rec-error"]')?.textContent.trim() ?? null;
  (await waitFor('[data-testid="new-recording"]')).click();
  const start = await waitFor('[data-testid="rec-start"]:not([disabled])', 60000).catch(() => {
    throw new Error('preparação: ' + errorText());
  });
  start.click();
  await waitFor('[data-testid="rec-timer"]');
  const note = await waitFor('[data-testid="rec-note"]');
  await sleep(1500);
  note.value = 'nota do smoke';
  note.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  // O microfone falso bipa uma vez por segundo: guarda o maior nível visto no medidor e na onda do composer.
  let level = 0;
  let wave = 0;
  // Pelo relógio: contando voltas, uma hora de gravação passaria minutos do pedido.
  for (const began = Date.now() - 1500; Date.now() - began < seconds * 1000; ) {
    level = Math.max(level, parseFloat(document.querySelector('[data-testid="rec-live"] .barra span').style.transform.slice(7)) * 100 || 0);
    for (const bar of document.querySelectorAll('[data-testid="rec-composer"] .onda i')) wave = Math.max(wave, parseFloat(bar.style.transform.slice(7)) * 100 || 0);
    await sleep(100);
  }
  const timer = document.querySelector('[data-testid="rec-timer"]').textContent.trim();
  const notes = document.querySelectorAll('[data-testid="rec-live"] .nota:not(.fala)').length;
  const draft = [...document.querySelectorAll('[data-testid="rec-draft"] .fala')].map((el) => el.textContent.replace(/\\s+/g, ' ').trim());
  if (!stop) return { timer, level, wave, notes, draft, items: 0, error: errorText() };
  document.querySelector('[data-testid="rec-stop"]').click();
  await waitFor('[data-testid="meeting-item"]', 20000);
  return { timer, level, wave, notes, draft, items: document.querySelectorAll('[data-testid="meeting-item"]').length, error: errorText() };
}`;

/** Na etapa Requisitos, clica no tempo da origem: a transcrição abre com a fala marcada e tocando. */
const originInRenderer = `async () => {
  const waitFor = ${waitForInRenderer};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // O passo das vozes deixou a tela em Configurações: volta ao projeto.
  (await waitFor('app-sidebar .projeto')).click();
  await waitFor('.trilho .passo');
  document.querySelectorAll('.trilho .passo')[2].click();
  (await waitFor('[data-testid="artifact-doc"] [data-testid="note-time"]')).click();
  const view = await waitFor('[data-testid="transcript"]');
  let fromOrigin = false;
  for (let i = 0; i < 50 && !fromOrigin; i++) {
    fromOrigin = view.dataset.state === 'tocando' && Number(view.dataset.time) >= 1.5;
    if (!fromOrigin) await sleep(100);
  }
  const citedMarked = view.dataset.cited !== undefined && !!view.querySelector('.fala.citada');
  document.querySelector('[data-testid="transcript-play"]').click();
  return { fromOrigin, citedMarked };
}`;

interface PlaybackResult {
  lines: number;
  played: boolean;
  bars: number;
  /** Barras com mais da metade da altura da onda: a fala aparece nela. */
  tallBars: number;
  /** Onde a reprodução está depois do clique na onda a 80%, em segundos. */
  afterSeek: number;
  rate: string;
  paused: boolean;
  notes: number;
  /** O tempo da nota abriu a transcrição tocando, com a fala citada marcada. */
  fromNote: boolean;
  citedMarked: boolean;
}

/**
 * Abre a transcrição da reunião mais nova, clica na primeira fala e confere que toca; depois clica
 * na onda a 80% (pular só funciona se o protocolo do áudio atende pedidos parciais) e muda a
 * velocidade. Volta para a lista e clica no tempo da nota: a transcrição abre com a fala citada
 * marcada e tocando.
 */
const playTranscript = `async () => {
  const waitFor = ${waitForInRenderer};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const tocando = async (view) => {
    for (let i = 0; i < 50; i++) {
      if (view.dataset.state === 'tocando' && Number(view.dataset.time) > 0.2) return true;
      await sleep(100);
    }
    return false;
  };
  (await waitFor('[data-testid="open-transcript"]')).click();
  await waitFor('[data-testid="transcript-line"]');
  const view = document.querySelector('[data-testid="transcript"]');
  const lines = document.querySelectorAll('[data-testid="transcript-line"]').length;
  const notes = document.querySelectorAll('[data-testid="transcript-note"]').length;
  document.querySelector('[data-testid="transcript-line"]').click();
  const played = await tocando(view);
  const wave = document.querySelector('[data-testid="transcript-wave"]');
  const bars = [...wave.querySelectorAll('i')];
  const box = wave.getBoundingClientRect();
  const tallBars = bars.filter((b) => b.getBoundingClientRect().height > box.height * 0.5).length;
  const at = { clientX: box.left + box.width * 0.8, clientY: box.top + box.height / 2, pointerId: 1, button: 0, bubbles: true };
  wave.dispatchEvent(new PointerEvent('pointerdown', at));
  wave.dispatchEvent(new PointerEvent('pointerup', at));
  await sleep(500);
  const afterSeek = Number(view.dataset.time);
  const speed = document.querySelector('[data-testid="transcript-speed"]');
  speed.click();
  await sleep(50);
  const rate = speed.textContent.trim();
  document.querySelector('[data-testid="transcript-play"]').click();
  await sleep(100);
  const paused = view.dataset.state === 'parado';

  document.querySelector('[data-testid="transcript-back"]').click();
  (await waitFor('[data-testid="note-time"]')).click();
  const cited = await waitFor('[data-testid="transcript"]');
  const fromNote = await tocando(cited);
  const citedMarked = cited.dataset.cited !== undefined && !!cited.querySelector('.fala.citada');
  // Pausa e deixa a transcrição aberta: a captura do passo mostra a fala citada.
  document.querySelector('[data-testid="transcript-play"]').click();
  return {
    lines,
    notes,
    played,
    bars: bars.length,
    tallBars,
    afterSeek,
    rate,
    paused,
    fromNote,
    citedMarked,
  };
}`;

interface NamingResult {
  panel: boolean;
  rows: number;
  label: string | null;
  panelAfter: boolean;
}

/** Na transcrição aberta, dá nome ao primeiro falante da chamada pelo painel "Quem falou?". */
const nameSpeaker = `async () => {
  const waitFor = ${waitForInRenderer};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const panel = !!(await waitFor('[data-testid="speaker-names"]').catch(() => null));
  const inputs = [...document.querySelectorAll('[data-testid="speaker-name"]')];
  const input = inputs[0];
  if (!input) return { panel, rows: 0, label: null, panelAfter: panel };
  input.value = 'Ana Smoke';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('[data-testid="save-speaker-names"]').click();
  for (let i = 0; i < 50 && document.querySelector('[data-testid="speaker-names"]'); i++) await sleep(100);
  const labels = [...document.querySelectorAll('.falante')].map((el) => el.textContent.trim());
  return {
    panel,
    rows: inputs.length,
    label: labels.find((l) => l === 'Ana Smoke') ?? labels.join('|'),
    panelAfter: !!document.querySelector('[data-testid="speaker-names"]'),
  };
}`;

/** Nas configurações, a voz salva pelo nome aparece e some ao apagar e confirmar. */
const manageVoices = `async () => {
  const waitFor = ${waitForInRenderer};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  (await waitFor('[data-testid="open-settings"]')).click();
  (await waitFor('[data-secao="reunioes"]')).click();
  const row = await waitFor('[data-testid="saved-voice"]').catch(() => null);
  const listed = row ? row.innerText.replace(/\\s+/g, ' ').trim() : null;
  if (!row) return { listed, deleted: false };
  row.querySelector('[data-testid="delete-voice"]').click();
  (await waitFor('[data-testid="confirm-dialog"][open] [data-testid="confirm-yes"]')).click();
  for (let i = 0; i < 50 && !document.querySelector('[data-testid="no-voices"]'); i++) await sleep(100);
  return { listed, deleted: !!document.querySelector('[data-testid="no-voices"]') };
}`;

const meetingItems = `async () => {
  const waitFor = ${waitForInRenderer};
  await waitFor('[data-testid="meeting-item"]');
  return [...document.querySelectorAll('[data-testid="meeting-item"]')].map((el) => el.textContent.replace(/\\s+/g, ' ').trim());
}`;

/** Colunas e barras que não podem estourar na largura; abre a paleta pelo atalho. */
const layoutAtMinimum = `async () => {
  await new Promise((r) => setTimeout(r, 300));
  document.querySelector('[data-testid="toggle-conversation"]').click();
  await new Promise((r) => setTimeout(r, 300));
  const boxes = [
    'html',
    'app-sidebar',
    '[data-testid="document-column"]',
    '[data-testid="conversation-column"]',
    'app-project-view header.barra',
    '[data-testid="conversation-column"] .abas',
    '.composer',
  ];
  const overflow = boxes.filter((sel) => {
    const el = document.querySelector(sel);
    return !el || el.scrollWidth > el.clientWidth + 1;
  });
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
  await new Promise((r) => setTimeout(r, 200));
  return { overflow, palette: !!document.querySelector('[data-testid="palette"]') };
}`;

const sidebarProjects = `async () => {
  const waitFor = ${waitForInRenderer};
  await waitFor('app-sidebar .projeto');
  // O title ("nome · pasta") existe com a sidebar aberta ou recolhida.
  return [...document.querySelectorAll('app-sidebar .projeto')].map((el) => el.title.split(' · ')[0]);
}`;
