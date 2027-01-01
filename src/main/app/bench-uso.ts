import { app, BrowserWindow, ipcMain } from 'electron';
import { FakeDiarizer, FakeLiveTranscriber, FakeTranscriber } from '../modules/meetings';
import type { AgentEvent, AgentPort } from '../modules/workflow/ports';
import type { Services, ServicesOptions } from './container';

/**
 * O lado do app do `npm run bench:uso` (scripts/bench-uso.mjs), que comanda tudo pelo depurador do
 * Node e pelo CDP. Só existe com LINTEL_SMOKE=1 e o passo `bench-uso`. Transcrição e IA são de
 * mentira; o resto é o app como ele é, inclusive a consulta ao microfone do aviso de chamada.
 */
export const benchOptions = (): ServicesOptions => ({
  transcriber: new FakeTranscriber({ downloadSteps: 1 }),
  liveTranscriber: new FakeLiveTranscriber(),
  diarizer: new FakeDiarizer(),
  calls: { notify: () => undefined },
});

const PARAGRAPH = 'A equipe confirmou o prazo do portal e pediu o relatório de entregas com a data de cada etapa. ';

/** Uma resposta com o que os agentes escrevem: título, lista, código e parágrafos. */
const reply = (i: number) =>
  `## Resumo ${i}\n\n${PARAGRAPH.repeat(2)}\n\n- **Decisão:** manter o portal.\n- *Pendência:* revisar o contrato ${i}.\n- Prazo em \`2026-03-${String((i % 28) + 1).padStart(2, '0')}\`.\n\n\`\`\`ts\nconst total = pedidos.reduce((soma, p) => soma + p.valor, 0);\n\`\`\`\n\n${PARAGRAPH}`;

/** Também no login e nos modelos: abrir um projeto não pode chamar o CLI de verdade. */
const fakeAgent = (provider: AgentPort['provider'], run: AgentPort['run']): AgentPort => ({
  provider,
  run,
  ask: async function* () {
    yield { type: 'fim' };
  },
  checkLogin: async () => ({ installed: true, loggedIn: true, mode: 'assinatura', detail: 'falso' }),
  listModels: async () => [{ id: null, label: 'Padrão', description: 'Falso', efforts: [] }],
});

export function benchUso(services: Services): void {
  for (const provider of ['claude', 'codex', 'opencode'] as const)
    services.workflow.agents[provider] = fakeAgent(provider, async function* (): AsyncIterable<AgentEvent> {
      yield { type: 'fim' };
    });
  let ipcCalls: Record<string, number> = {};
  let sends = 0;
  let ipcTimes: Record<string, number> = {};
  let blocks: number[] = [];
  let watcher: ReturnType<typeof setInterval> | null = null;

  // Conta as chamadas sem mudar o que cada uma faz.
  const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...args: unknown[]) => unknown> })._invokeHandlers;
  for (const [channel, handler] of handlers)
    handlers.set(channel, (...args) => {
      ipcCalls[channel] = (ipcCalls[channel] ?? 0) + 1;
      const started = performance.now();
      const took = () => (ipcTimes[channel] = Math.max(ipcTimes[channel] ?? 0, Math.round(performance.now() - started)));
      return Promise.resolve(handler(...args)).finally(took);
    });
  const emit = services.workflow.emit;
  services.workflow.emit = (event) => {
    sends++;
    emit(event);
  };

  // `blur()` no Windows às vezes não tira o foco: quem tira é outra janela ganhar o foco.
  let decoy: BrowserWindow | null = null;
  const main = () => BrowserWindow.getAllWindows().find((w) => !w.isAlwaysOnTop() && w !== decoy)!;

  // A tela inicial utilizável, no relógio do sistema: o script compara com a hora em que abriu o app.
  // Sem projetos (a semeadura), a tela inicial utilizável é o botão de criar o primeiro.
  const ready = (async () => {
    const selector = (await services.projects.index.list()).length ? '[data-testid="home-projects"] button' : '[data-testid="home-new-project"]';
    return (await main().webContents.executeJavaScript(`new Promise((resolve) => {
      const look = () => document.querySelector('${selector}') ? setTimeout(() => resolve(Date.now()), 0) : requestAnimationFrame(look);
      requestAnimationFrame(look);
    })`)) as number;
  })();

  Object.assign(globalThis, {
    lintelBench: {
      ready: () => ready,
      /** Conversa longa, gravada direto no banco: ida e volta `pairs` vezes. */
      history(projectId: string, pairs: number): void {
        const base = { provider: 'claude' as const, model: null, runId: null, tools: [], files: [], diff: null, commit: null, thinking: null };
        for (let i = 0; i < pairs; i++) {
          services.workflow.chat.addMessage(projectId, 'reunioes', { ...base, role: 'voce', text: `Pergunta ${i}: o que ficou decidido sobre o portal?` });
          services.workflow.chat.addMessage(projectId, 'reunioes', { ...base, role: 'agente', text: reply(i) });
        }
      },
      /** O próximo envio responde com `perSecond` pedaços por segundo durante `seconds`. */
      stream(seconds: number, perSecond: number): void {
        const text = Array.from({ length: 200 }, (_, i) => reply(i)).join('\n\n');
        services.workflow.agents.claude = fakeAgent('claude', async function* (input): AsyncIterable<AgentEvent> {
          yield { type: 'sessao', session: input.resume ?? 'bench' };
          const started = Date.now();
          let sent = 0;
          let at = 0;
          while (!input.signal.aborted && Date.now() - started < seconds * 1000) {
            // O relógio do Windows acorda a cada 15 ms: manda o que ficou devendo de uma vez.
            const due = Math.floor(((Date.now() - started) / 1000) * perSecond);
            for (; sent < due; sent++, at += 12) yield { type: 'texto', text: text.slice(at % text.length, (at % text.length) + 12) };
            await new Promise((resolve) => setTimeout(resolve, 10));
          }
          yield { type: 'fim' };
        });
      },
      detectCalls(on: boolean): void {
        services.calls.set(on);
      },
      /** Liga o medidor de travadas do processo principal: intervalos de 10 ms que atrasaram mais de 50. */
      watch(): void {
        blocks = [];
        let last = performance.now();
        if (watcher) clearInterval(watcher);
        watcher = setInterval(() => {
          const now = performance.now();
          if (now - last > 60) blocks.push(Math.round(now - last - 10));
          last = now;
        }, 10);
      },
      unwatch(): number[] {
        if (watcher) clearInterval(watcher);
        watcher = null;
        return blocks;
      },
      counters(): { ipc: Record<string, number>; sends: number; ms: Record<string, number> } {
        const result = { ipc: ipcCalls, sends, ms: ipcTimes };
        ipcCalls = {};
        ipcTimes = {};
        sends = 0;
        return result;
      },
      metrics: () => app.getAppMetrics(),
      uptime: () => process.uptime(),
      focus(): void {
        decoy?.hide();
        main().focus();
      },
      blur(): void {
        decoy ??= new BrowserWindow({ width: 240, height: 120, title: 'bench' });
        decoy.show();
        decoy.focus();
      },
      minimize: () => main().minimize(),
      restore: () => {
        main().restore();
        main().show();
      },
      quit: () => app.exit(0),
    },
  });
}
