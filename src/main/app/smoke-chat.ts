import { ipcMain, type BrowserWindow } from 'electron';
import { workflowChannels, type ChatMessage, type RunEventKind, type SendMessageInput, type StageId, type ThreadView } from '../../shared/contracts';
import { smokeUi } from './smoke-ui';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const PARAGRAPH = 'O portal guarda cada pedido com a data, o autor e o motivo, e a ata cita a fala que decidiu cada ponto. ';

/**
 * Ler a conversa enquanto o agente escreve: a tela só acompanha quem está no fim, e o rascunho espera
 * por quem saiu. O main é falso daqui em diante (conversa, envio e eventos): chame por último.
 */
export async function chatThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  press: (key: 'Enter') => Promise<void>,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click, has } = smokeUi(win, js, waitForInRenderer);
  const say = (i: number, role: ChatMessage['role'], text: string) =>
    ({ id: `m${i}`, role, text, provider: 'claude', model: null, runId: null, createdAt: '2027-01-01T12:00:00Z', tools: [], files: [], diff: null, commit: null, thinking: null }) satisfies ChatMessage;
  const thread: ThreadView = { projectId: '', stage: 'ata', provider: 'claude', activeRun: null, messages: [] };
  for (let i = 0; i < 40; i++) thread.messages.push(i % 2 ? say(i, 'agente', PARAGRAPH.repeat(4)) : say(i, 'voce', `Pergunta ${i / 2 + 1}: o que ficou decidido sobre o portal?`));
  const sent: string[] = [];
  let lose = false;
  const fake = (channel: string, answer: (...args: never[]) => unknown) => {
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (_event, ...args) => answer(...(args as never[])));
  };
  fake(workflowChannels.providers, () => [
    { id: 'claude', label: 'Claude Code', installed: true, loggedIn: true, mode: 'assinatura', detail: '', commands: [], consentAcceptedAt: '2027-01-01' },
  ]);
  fake(workflowChannels.thread, (projectId: string, stage: StageId) => {
    if (lose) throw new Error('leitura perdida');
    return Object.assign(thread, { projectId, stage });
  });
  fake(workflowChannels.send, (input: SendMessageInput) => {
    sent.push(input.text);
    thread.messages.push(say(thread.messages.length, 'voce', input.text));
    thread.activeRun = { id: `r${sent.length}`, provider: 'claude', model: null, state: 'rodando' } as ThreadView['activeRun'];
    return thread;
  });
  const emit = (event: RunEventKind) =>
    win.webContents.send(workflowChannels.event, { runId: `r${sent.length}`, projectId: thread.projectId, stage: thread.stage, event });
  const write = async (pieces: number) => {
    for (let i = 0; i < pieces; i++) {
      emit({ type: 'texto', text: `${PARAGRAPH}\n\n` });
      await pause(60);
    }
    await pause(150);
  };
  const finish = async (text: string) => {
    thread.activeRun = null;
    thread.messages.push(say(thread.messages.length, 'agente', text));
    emit({ type: 'estado', state: 'pronto' });
    await pause(400);
  };
  const scroller = `document.querySelector('app-stage-chat [role="log"]')`;
  const at = () => js<{ top: number; gap: number }>(`(() => { const el = ${scroller}; return { top: Math.round(el.scrollTop), gap: Math.round(el.scrollHeight - el.clientHeight - el.scrollTop) }; })()`);
  // A roda do mouse de verdade: é ela que precisa vencer o texto chegando.
  const wheel = async (deltaY: number) => {
    const { x, y } = await js<{ x: number; y: number }>(`(() => { const b = ${scroller}.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
    await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
    await pause(400);
  };
  const type = (text: string) =>
    js(`(() => { const el = document.querySelector('[data-testid="chat-input"]'); el.focus(); el.value = ${JSON.stringify(text)}; el.dispatchEvent(new Event('input')); })()`);
  const draft = () => js<string>(`document.querySelector('[data-testid="chat-input"]').value`);
  const button = () => js<string | null>(`document.querySelector('[data-testid="chat-end"]')?.innerText.trim() ?? null`);
  const focused = () => js<string>(`document.activeElement.dataset.testid ?? document.activeElement.getAttribute('role') ?? ''`);
  const reopen = async () => {
    await click('[data-testid="go-home"]');
    await has('[data-testid="home-projects"]');
    await click('app-sidebar .projeto');
    await has('[data-testid="chat-agent"]');
    // Com a ata pronta, a conversa começa fechada.
    await js(`document.querySelector('[data-testid="toggle-conversation"][aria-pressed="false"]')?.click()`);
    await pause(600);
  };

  await js(`document.querySelector('[data-testid="palette"]')?.closest('dialog')?.close()`);
  await reopen();
  const opened = await at();
  checks['conversaAbreNoFim'] = opened.top > 0 && opened.gap <= 1;
  await type('E o prazo?');
  await click('[data-testid="chat-send"]:not(:disabled)');
  await write(6);
  const following = await at();
  checks['acompanhaOTexto'] = following.gap <= 1 && following.top > opened.top && (await button()) === null;
  await shot('conversa-acompanhando');

  await wheel(-700);
  const reading = await at();
  await write(8);
  const still = await at();
  report['lendo'] = { following, reading, still };
  checks['quemSubiuFicaOndeEsta'] = reading.gap > 300 && still.top === reading.top && still.gap > reading.gap;
  checks['botaoIrParaOFim'] = (await button()) === 'Ir para o fim';
  await shot('conversa-lendo');
  const first = () => js<string>(`(() => { const top = ${scroller}.getBoundingClientRect().top; return [...document.querySelectorAll('app-stage-chat .coluna > *')].findIndex((el) => el.getBoundingClientRect().bottom > top + 1); })()`);
  const before = await first();
  win.webContents.setZoomFactor(1.25);
  await pause(400);
  checks['zoomNaoPuxaQuemLe'] = (await first()) === before && (await at()).gap > 300;
  win.webContents.setZoomFactor(1);
  await pause(400);

  await type('Uma dúvida que ainda estou escrevendo');
  await finish(PARAGRAPH.repeat(3));
  checks['avisaRespostaNova'] = (await button()) === 'Ver resposta nova' && (await js<boolean>(`document.querySelector('app-stage-chat [role="status"]').textContent.includes('Resposta nova')`));
  await shot('conversa-resposta-nova');
  // Um clique de mouse, e não `click()`: só ele tiraria o foco do campo.
  const target = await js<{ x: number; y: number }>(`(() => { const b = document.querySelector('[data-testid="chat-end"]').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  for (const kind of ['mousePressed', 'mouseReleased']) await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type: kind, ...target, button: 'left', clickCount: 1 });
  await pause(200);
  checks['botaoLevaAoFim'] = (await at()).gap <= 1 && (await button()) === null;
  checks['botaoNaoTiraOFocoDoCampo'] = (await focused()) === 'chat-input';
  win.webContents.setZoomFactor(1.25);
  await pause(400);
  checks['zoomMantemNoFim'] = (await at()).gap <= 1;
  win.webContents.setZoomFactor(1);
  await pause(400);

  await wheel(-700);
  await js(`document.querySelector('[data-testid="chat-end"]').focus()`);
  await press('Enter');
  checks['peloTecladoOFocoFicaNaConversa'] = (await at()).gap <= 1 && (await focused()) === 'log';

  await wheel(-700);
  await js(`document.querySelector('[data-testid="chat-end"]').focus()`);
  await wheel(5000);
  checks['rolarAoFimPassaOFocoParaAConversa'] = (await at()).gap <= 1 && (await focused()) === 'log';
  await wheel(-700);
  await js(`document.querySelector('[data-testid="chat-input"]').focus()`);
  await wheel(5000);
  checks['rolarAoFimNaoTiraOFocoDoCampo'] = (await at()).gap <= 1 && (await focused()) === 'chat-input';

  await reopen();
  report['rascunho'] = await draft();
  checks['rascunhoVolta'] = report['rascunho'] === 'Uma dúvida que ainda estou escrevendo';
  await shot('conversa-rascunho');

  // O pedido é gravado, o evento dele chega, mas a resposta do envio e a releitura se perdem.
  fake(workflowChannels.send, async (input: SendMessageInput) => {
    sent.push(input.text);
    thread.messages.push(say(thread.messages.length, 'voce', input.text));
    thread.activeRun = { id: `r${sent.length}`, provider: 'claude', model: null, state: 'rodando' } as ThreadView['activeRun'];
    emit({ type: 'estado', state: 'rodando' });
    await pause(300);
    lose = true;
    throw new Error('resposta perdida');
  });
  await wheel(-700);
  await click('[data-testid="chat-send"]:not(:disabled)');
  await pause(800);
  checks['semErroFalso'] = !(await js<boolean>(`!!document.querySelector('[data-testid="chat-failure"]')`)) && (await draft()) === '' && sent.length === 2;
  checks['enviarLevaAoFim'] = (await at()).gap <= 1;
  await shot('conversa-sem-erro-falso');
}
