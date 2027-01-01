/**
 * Mede o Lintel durante o uso, com o app buildado aberto, num perfil temporário e dados sintéticos.
 *
 *   npm run bench:uso
 *   node scripts/bench-uso.mjs --antes <pasta> --depois . --rodadas 3 --so 3,4
 *
 * `--antes` é a pasta de outro build (package.json, dist e node_modules): as duas versões se
 * alternam em cada rodada. O app é comandado pelo CDP e pelo depurador do Node; o lado de dentro
 * está em src/main/app/bench-uso.ts. Sem modelo e sem provedor: transcrição e IA são de mentira.
 */
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { cpus, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    antes: { type: 'string' },
    depois: { type: 'string', default: '.' },
    rodadas: { type: 'string', default: '3' },
    so: { type: 'string' },
    trace: { type: 'boolean' },
    parado: { type: 'string', default: '15' },
    stream: { type: 'string', default: '60' },
    saida: { type: 'string', default: 'dist/bench-uso.json' },
  },
});
const electron = createRequire(import.meta.url)('electron');
const variants = [...(args.antes ? [['antes', resolve(args.antes)]] : []), ['depois', resolve(args.depois)]];
const wanted = (n) => !args.so || args.so.split(',').includes(String(n));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const round = (n) => Math.round(n * 10) / 10;

const base = mkdtempSync(join(tmpdir(), 'lintel-bench-uso-'));
const work = join(base, 'work');
const template = join(base, 'template');
const data = join(work, 'data');
const root = join(work, 'projetos');
const children = new Set();
process.on('exit', () => {
  for (const child of children) child.kill();
});

// ---------- CDP sem dependência: o WebSocket do Node ----------

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((ok, fail) => {
    ws.onopen = ok;
    ws.onerror = () => fail(new Error(`sem conexão com ${url}`));
  });
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = ({ data: raw }) => {
    const message = JSON.parse(raw);
    if (!message.id) return listeners.get(message.method)?.(message.params);
    const { ok, fail } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) fail(new Error(message.error.message));
    else ok(message.result);
  };
  ws.onclose = () => {
    for (const { fail } of pending.values()) fail(new Error('o app fechou a conexão'));
  };
  const send = (method, params = {}) =>
    new Promise((ok, fail) => {
      // Fechada, o `send` do WebSocket descarta em silêncio e o pedido nunca voltaria.
      if (ws.readyState !== WebSocket.OPEN) return fail(new Error('o app fechou a conexão'));
      pending.set(++id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params }));
    });
  return {
    send,
    on: (method, listener) => listeners.set(method, listener),
    close: () => ws.close(),
    async eval(expression) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    },
  };
}

async function target(port, pick) {
  for (let i = 0; i < 400; i++) {
    try {
      const found = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(pick);
      if (found) return found.webSocketDebuggerUrl;
    } catch {
      /* o app ainda está subindo */
    }
    await sleep(50);
  }
  throw new Error(`nada para depurar na porta ${port}`);
}

/** Ajudantes que ficam na página: esperar o DOM assentar, tarefas longas, quadros e teclas. */
const PAGE = `(() => {
  const long = [];
  new PerformanceObserver((list) => { for (const e of list.getEntries()) long.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] });
  const painted = () => new Promise((done) => requestAnimationFrame(() => setTimeout(() => done(performance.now()), 0)));
  const $ = (q) => document.querySelector(q);
  const $$ = (q) => [...document.querySelectorAll(q)];
  const until = async (condition, timeout = 60000) => {
    const limit = performance.now() + timeout;
    while (!condition()) {
      if (performance.now() > limit) throw new Error('não apareceu: ' + condition);
      await new Promise((done) => setTimeout(done, 20));
    }
  };
  /** Do gesto até a pintura da última mudança do DOM, quando ele para de mudar por \`quiet\` ms. */
  const settle = async (act, condition = () => true, quiet = 400) => {
    let last = 0;
    let painting = false;
    const observer = new MutationObserver(() => {
      last = performance.now();
      if (painting) return;
      painting = true;
      painted().then((at) => { last = Math.max(last, at); painting = false; });
    });
    observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    const start = performance.now();
    await act();
    const first = await painted();
    const limit = start + 90000;
    while (!condition() || painting || performance.now() - Math.max(last, first) < quiet) {
      if (performance.now() > limit) throw new Error('não assentou: ' + condition);
      await new Promise((done) => setTimeout(done, 25));
    }
    observer.disconnect();
    return Math.max(last, first) - start;
  };
  /** Do gesto até a pintura de quando a condição vale: não espera o que muda depois. */
  const shown = async (act, condition) => {
    const start = performance.now();
    await act();
    while (!condition()) {
      if (performance.now() > start + 90000) throw new Error('não apareceu: ' + condition);
      await new Promise(requestAnimationFrame);
    }
    return (await painted()) - start;
  };
  let frames = null;
  const startFrames = () => {
    frames = [];
    let last = performance.now();
    const tick = (now) => {
      if (!frames) return;
      frames.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const stopFrames = () => {
    const found = frames ?? [];
    frames = null;
    return { quadros: found.length, perdidos: found.filter((d) => d > 34).length, pior: Math.round(Math.max(0, ...found)) };
  };
  const keys = [];
  addEventListener('keydown', (event) => { const at = event.timeStamp; painted().then((now) => keys.push(now - at)); }, true);
  window.__b = {
    $, $$, until, settle, shown, painted, startFrames, stopFrames,
    takeLong: () => long.splice(0),
    takeKeys: () => keys.splice(0),
    click: (q) => { const el = typeof q === 'string' ? $(q) : q; if (!el) throw new Error('sem elemento: ' + q); el.click(); },
    set: (el, value) => { el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); },
  };
})()`;

// ---------- o app ----------

async function launch(dir) {
  const port = 9300 + Math.floor(Math.random() * 500);
  const env = { ...process.env, LINTEL_SMOKE: '1', LINTEL_SMOKE_STEP: 'bench-uso', LINTEL_USER_DATA: data };
  delete env.ELECTRON_RUN_AS_NODE;
  const started = Date.now();
  const child = spawn(electron, [`--remote-debugging-port=${port}`, `--inspect=${port + 1}`, dir], { env, stdio: ['ignore', 'ignore', 'pipe'] });
  children.add(child);
  let errors = '';
  child.stderr.on('data', (chunk) => (errors = (errors + chunk).slice(-4000)));
  const exited = new Promise((done) => child.on('exit', () => (children.delete(child), done())));
  try {
    const main = await connect(await target(port + 1, () => true));
    const bench = (code) => main.eval(`globalThis.lintelBench.${code}`);
    for (let i = 0; (await main.eval('typeof globalThis.lintelBench')) !== 'object'; i++) {
      if (i > 600) throw new Error('o app não ligou o bench');
      await sleep(50);
    }
    const page = await connect(await target(port, (t) => t.type === 'page' && !t.url.includes('#mini') && t.url !== 'about:blank'));
    await page.send('Performance.enable');
    await page.send('HeapProfiler.enable');
    const opened = (await bench('ready()')) - started;
    await page.eval(PAGE);
    const app = {
      page,
      main,
      bench,
      port,
      opened,
      js: (code) => page.eval(`(async () => { const b = window.__b; const { $, $$ } = b; ${code} })()`),
      async quit() {
        await bench('quit()').catch(() => undefined);
        const forced = setTimeout(() => child.kill(), 10000);
        await exited;
        clearTimeout(forced);
      },
    };
    return app;
  } catch (error) {
    child.kill();
    throw new Error(`${error.message}\n${errors}`, { cause: error });
  }
}

/** Contadores da página, do processo principal e dos processos do app, para tirar a diferença. */
async function sample(app) {
  const metrics = Object.fromEntries((await app.page.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const processes = await app.bench('metrics()');
  const cpu = { principal: 0, interface: 0, gpu: 0, outros: 0 };
  let memory = 0;
  for (const p of processes) {
    const kind = p.type === 'Browser' ? 'principal' : p.type === 'Tab' ? 'interface' : p.type === 'GPU' ? 'gpu' : 'outros';
    cpu[kind] += p.cpu.cumulativeCPUUsage ?? 0;
    memory += p.memory.workingSetSize / 1024;
  }
  return { metrics, cpu, memory };
}

/** Roda `work` e devolve o que ele custou: CPU por processo, tarefas longas, layouts e IPC. */
async function measure(app, work) {
  await app.js('b.takeLong();');
  await app.bench('counters()');
  await app.bench('watch()');
  const before = await sample(app);
  const extra = await work();
  const after = await sample(app);
  const blocks = await app.bench('unwatch()');
  const long = await app.js('return b.takeLong();');
  const counters = await app.bench('counters()');
  if (args.trace) console.log('    IPC ms:', Object.entries(counters.ms).sort((a, b) => b[1] - a[1]).map(([c, ms]) => c + '=' + ms + 'x' + counters.ipc[c]).join(' '));
  const d = (name) => after.metrics[name] - before.metrics[name];
  return {
    ...extra,
    'tarefas > 50 ms (interface)': long.length,
    'maior tarefa ms (interface)': Math.max(0, ...long),
    'travadas > 50 ms (principal)': blocks.length,
    'maior travada ms (principal)': Math.max(0, ...blocks),
    'CPU s interface': round(after.cpu.interface - before.cpu.interface),
    'CPU s principal': round(after.cpu.principal - before.cpu.principal),
    'CPU s GPU': round(after.cpu.gpu - before.cpu.gpu),
    'script ms': round(d('ScriptDuration') * 1000),
    layouts: d('LayoutCount'),
    'recálculos de estilo': d('RecalcStyleCount'),
    'chamadas IPC': Object.values(counters.ipc).reduce((a, n) => a + n, 0),
    'eventos IPC para a tela': counters.sends,
    'chamada IPC mais lenta ms': Math.max(0, ...Object.values(counters.ms)),
  };
}

const prefixed = (prefix, values) => Object.fromEntries(Object.entries(values).map(([k, v]) => [`${prefix} · ${k}`, v]));

async function key(app, key, code, modifiers = 0) {
  const windowsVirtualKeyCode = key.length === 1 ? key.toUpperCase().charCodeAt(0) : { Enter: 13, Escape: 27 }[key];
  const text = key.length === 1 && !modifiers ? key : undefined;
  await app.page.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, modifiers, windowsVirtualKeyCode, text });
  await app.page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, modifiers, windowsVirtualKeyCode });
}

const mouse = (app, type, x, y, extra = {}) => app.page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, ...extra });

// ---------- dados sintéticos ----------

const WORDS = 'o portal precisa gerar relatório de entregas com data aprovação do gerente contrato pedido cliente integração estoque prazo equipe revisão'.split(' ');
const sentence = (seed, size = 14) => Array.from({ length: size }, (_, i) => WORDS[(seed * 7 + i * 3) % WORDS.length]).join(' ') + '.';
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

function meetingFiles(id, lines, seconds) {
  const segments = Array.from({ length: lines }, (_, i) => ({
    inicioMs: i * 4000,
    fimMs: i * 4000 + 3800,
    falante: `sistema:${i % 3 === 0 ? 1 : 0}`,
    trilha: 'sistema',
    texto: i === 1500 ? 'A auditoria trimestral ficou marcada para abril.' : sentence(i),
    palavras: [],
  }));
  const at = `${id.slice(0, 10)}T${id.slice(11, 13)}:00:00`;
  return {
    [`reunioes/${id}/meta.yaml`]: `id: ${id}\nmode: online\nheadphones: true\nmicLabel: Microfone\nstartedAt: ${at}\nendedAt: ${at}\ndurationSec: ${seconds}\ninterrupted: false\n`,
    [`reunioes/${id}/transcricao.json`]: JSON.stringify({ versao: 2, modelo: 'bench', falantes: { 'sistema:0': 'Helena', 'sistema:1': 'Ricardo' }, segmentos: segments }),
  };
}

function bigProject() {
  const files = {};
  for (let i = 0; i < 39; i++) {
    const id = `2026-${String(1 + Math.floor(i / 20)).padStart(2, '0')}-${String(1 + (i % 20)).padStart(2, '0')}-1000`;
    Object.assign(files, meetingFiles(id, 60, 240));
  }
  Object.assign(files, meetingFiles('2026-03-10-1000', 1800, 7200));

  const item = (prefix, i) =>
    `  - id: ${prefix}-${String(i).padStart(2, '0')}\n    texto: Quando um pedido chega, o sistema deve ${sentence(i, 10)}\n    criterios: ["${sentence(i + 1, 8)}", "${sentence(i + 2, 8)}"]\n    origem: { reuniao: 2026-03-10-1000, tempo: "${clock(i * 4)}", quem: Helena }\n`;
  const items = (prefix, n) => Array.from({ length: n }, (_, i) => item(prefix, i + 1)).join('');
  files['ata/ata.md'] = '# Ata\n\n' + Array.from({ length: 60 }, (_, i) => `## Assunto ${i + 1}\n\n${sentence(i, 40)}\n\n- **Decisão:** ${sentence(i + 1)}\n- Pendência: ${sentence(i + 2)}\n`).join('\n');
  files['requisitos/requisitos.yaml'] = `projeto: Portal\nfuncionais:\n${items('RF', 80)}nao_funcionais:\n${items('RNF', 25)}regras:\n${items('RN', 25)}glossario: []\nperguntas: []\n`;
  files['requisitos/requisitos.md'] =
    '# Requisitos\n\n' + Array.from({ length: 130 }, (_, i) => `### RF-${i + 1}\n\n${sentence(i, 30)}\n\n- ${sentence(i + 1)}\n- ${sentence(i + 2)}\n`).join('\n');

  const nodes = Array.from({ length: 40 }, (_, i) => `no${i}`);
  const groups = Array.from({ length: 5 }, (_, g) => `  subgraph g${g}["Grupo ${g + 1}"]\n${nodes.slice(g * 8, g * 8 + 8).map((n, i) => `    ${n}["Serviço ${g * 8 + i}"]:::service`).join('\n')}\n  end`);
  files['arquitetura/diagrama.mmd'] = `flowchart LR\n${groups.join('\n')}\n${nodes.slice(1).map((n, i) => `  no${i} --> ${n}`).join('\n')}\n${nodes.slice(8).map((n, i) => `  no${i} -->|evento| ${n}`).join('\n')}\n`;
  files['arquitetura/decisoes.yaml'] = `projeto: Portal\nresumo: Portal de pedidos.\nnos:\n${nodes.map((n, i) => `  - { no: ${n}, papel: "${sentence(i, 6)}", requisitos: [RF-${String(1 + i).padStart(2, '0')}] }`).join('\n')}\ndecisoes:\n${Array.from(
    { length: 12 },
    (_, i) =>
      `  - id: D-${i + 1}\n    titulo: Decisão ${i + 1}\n    escolha: "${sentence(i, 8)}"\n    motivo: "${sentence(i + 1, 12)}"\n    alternativas: [{ nome: Outra, motivo: "${sentence(i + 2, 8)}" }]\n    requisitos: [RF-${String(i + 1).padStart(2, '0')}]\n    nos: [no${i}]`,
  ).join('\n')}\n`;
  files['arquitetura/arquitetura.md'] = '# Arquitetura\n\n' + Array.from({ length: 40 }, (_, i) => `## Parte ${i + 1}\n\n${sentence(i, 50)}\n`).join('\n');

  files['roadmap/roadmap.yaml'] = `projeto: Portal\nmodo: completo\nresumo: "${sentence(3, 30)}"\nregras: ["${sentence(4)}"]\nfases:\n${Array.from(
    { length: 12 },
    (_, f) =>
      `  - numero: ${f + 1}\n    nome: Fase ${f + 1}\n    depende_de: ${f ? `[${f}]` : '[]'}\n    adrs: [1]\n    requisitos: [RF-${String(f + 1).padStart(2, '0')}]\n    objetivo: "${sentence(f, 20)}"\n    entra:\n${Array.from({ length: 10 }, (_, t) => `      - { id: T-${String(f * 10 + t + 1).padStart(2, '0')}, tarefa: "${sentence(f + t, 12)}" }`).join('\n')}\n    fica_fora: ["${sentence(f + 1)}"]\n    entregaveis: ["${sentence(f + 2)}"]\n    pronto_quando: [{ criterio: "${sentence(f + 3)}", verificar: "npm test" }]`,
  ).join('\n')}\n`;
  return files;
}

async function seed() {
  mkdirSync(data, { recursive: true });
  mkdirSync(root, { recursive: true });
  writeFileSync(join(data, 'settings.json'), JSON.stringify({ defaultRoot: root, knownRoots: [root] }));
  let app = await launch(variants[0][1]);
  try {
    const ids = [];
    for (let i = 0; i < 30; i++) {
      const name = i === 0 ? 'Portal de pedidos' : `Projeto ${String(i).padStart(2, '0')}`;
      const dir = join(root, name);
      mkdirSync(dir);
      ids.push((await app.js(`return window.api.projects.create(${JSON.stringify({ dir })});`)).id);
    }
    const dir = join(root, 'Portal de pedidos');
    for (const [file, content] of Object.entries(bigProject())) {
      mkdirSync(join(dir, file, '..'), { recursive: true });
      writeFileSync(join(dir, file), content);
    }
    execFileSync('git', ['-C', dir, '-c', 'core.autocrlf=false', 'add', '-A']);
    execFileSync('git', ['-C', dir, '-c', 'user.name=Bench', '-c', 'user.email=bench@example.invalid', 'commit', '-qm', 'bench: dados sintéticos']);
    for (const stage of ['ata', 'requisitos', 'arquitetura', 'roadmap'])
      await app.js(`await window.api.projects.approve(${JSON.stringify(ids[0])}, '${stage}', 'Revisora').catch((e) => console.log(e.message));`);
    await app.bench(`history(${JSON.stringify(ids[0])}, 150)`);
    await app.js(`await window.api.workflow.acceptConsent('claude');`);
    // Os projetos foram criados pela API: a lista da tela só os tem na próxima abertura.
    await app.quit();
    app = await launch(variants[0][1]);
    // Abre o projeto grande uma vez: o índice da busca e os caches nascem antes das medidas.
    await openMain(app);
    await sleep(8000);
  } finally {
    await app.quit();
  }
  cpSync(work, template, { recursive: true });
}

// ---------- cenários ----------

const STAGES = ['reunioes', 'ata', 'requisitos', 'arquitetura', 'roadmap'];
const stageJs = (i) => `await b.settle(() => b.click($$('.trilho .passo')[${i}]), () => $('.trilho .passo:nth-of-type(${i + 1})[aria-current]'))`;
const projectJs = (name) => `await b.settle(() => b.click($$('.projeto').find((p) => p.title.startsWith(${JSON.stringify(name + ' ·')}))), () => $('.trilho .passo'))`;

async function openMain(app, stage = 0) {
  await app.js(`${projectJs('Portal de pedidos')}; ${stageJs(stage)};`);
}

async function openHome(app) {
  await app.js(`await b.settle(() => b.click('[data-testid="go-home"]'), () => $('[data-testid="home-projects"]'));`);
}

async function stages(app) {
  const out = prefixed('2 abrir projeto', await measure(app, async () => ({ 'clique até pintar ms': round(await app.js(`return ${projectJs('Portal de pedidos')};`)) })));
  // A volta parte da primeira etapa que não é a aberta.
  for (const i of [1, 2, 3, 4, 0]) {
    const result = await measure(app, async () => ({ 'clique até pintar ms': round(await app.js(`return ${stageJs(i)};`)) }));
    Object.assign(out, prefixed(`2 etapa ${STAGES[i]}`, result));
  }
  return out;
}

async function transcript(app) {
  await openMain(app, 0);
  const open = await measure(app, async () => ({
    'clique até pintar ms': round(
      await app.js(`const item = $$('[data-testid="meeting-item"]').find((m) => m.textContent.includes('10/03') || m.textContent.includes('2h'));
        return await b.settle(() => b.click((item ?? $$('[data-testid="meeting-item"]')[0]).querySelector('[data-testid="open-transcript"]')), () => $('[data-testid="transcript-line"]'));`),
    ),
  }));
  const size = await app.js(`return { 'falas no DOM': $$('[data-testid="transcript-line"]').length, 'nós no DOM': document.getElementsByTagName('*').length };`);
  const scroll = await measure(app, async () =>
    app.js(`let box = $('[data-testid="transcript-line"]');
      while (box && !(box.scrollHeight > box.clientHeight + 10 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
      box ??= document.scrollingElement;
      b.startFrames();
      const start = performance.now();
      const step = Math.ceil((box.scrollHeight - box.clientHeight) / 180);
      for (let i = 0; i < 180; i++) { box.scrollTop += step; await new Promise(requestAnimationFrame); }
      const frames = b.stopFrames();
      return { 'rolar até o fim ms': Math.round(performance.now() - start), 'quadros perdidos': frames.perdidos, 'pior quadro ms': frames.pior };`),
  );
  const fix = await measure(app, async () => {
    const editor = await app.js(`return await b.shown(() => b.click($$('[data-testid="line-edit"]')[900]), () => $('[data-testid="line-text"]'));`);
    await app.js(`$('[data-testid="line-text"]').focus();`);
    await app.js('b.takeKeys();');
    for (const letter of 'corrigido agora') {
      await key(app, letter === ' ' ? ' ' : letter, 'KeyA');
      await sleep(60);
    }
    const typed = await app.js('await b.painted(); return b.takeKeys();');
    const saved = await app.js(`return await b.shown(() => b.click('[data-testid="line-save"]'), () => !$('[data-testid="line-editor"]'));`);
    return { 'abrir o editor ms': round(editor), 'tecla no editor ms (pior)': round(Math.max(...typed)), 'salvar até pintar ms': round(saved) };
  });
  return { ...prefixed('3 transcrição 2 h abrir', { ...open, ...size }), ...prefixed('3 rolar', scroll), ...prefixed('3 corrigir fala', fix) };
}

async function streaming(app) {
  const seconds = Number(args.stream);
  await openMain(app, 0);
  // Com o painel fechado a conversa não entra no layout, e o cenário não mediria o texto chegando nela.
  const visible = () => app.js(`return !!$('[data-testid="chat-input"]').offsetParent;`);
  if (!(await visible())) await app.js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', ctrlKey: true, bubbles: true })); await b.settle(() => {});`);
  if (!(await visible())) throw new Error('a conversa não está visível');
  await app.bench(`stream(${seconds}, 100)`);
  const result = await measure(app, async () => {
    await app.js(`b.set($('[data-testid="chat-input"]'), 'Resuma as reuniões.');
      await b.painted();
      b.click('[data-testid="chat-send"]');
      await b.until(() => $('[data-testid="chat-stream"]'));
      $('[data-testid="chat-input"]').focus();
      b.takeKeys();
      b.startFrames();`);
    // `--trace` diz onde foi o tempo da thread da interface: 8 s de tracing no meio do stream.
    const totals = {};
    if (args.trace) {
      app.page.on('Tracing.dataCollected', ({ value }) => {
        for (const e of value)
          if (e.ph === 'X') {
            totals[e.name] ??= [0, 0];
            totals[e.name][0]++;
            totals[e.name][1] += e.dur / 1000;
          }
      });
      const done = new Promise((ok) => app.page.on('Tracing.tracingComplete', ok));
      setTimeout(async () => {
        await app.page.send('Profiler.enable');
        await app.page.send('Profiler.start');
        await app.page.send('Tracing.start', { transferMode: 'ReportEvents', categories: 'devtools.timeline,disabled-by-default-devtools.timeline' });
        await sleep(8000);
        await app.page.send('Tracing.end');
        await done;
        const { profile } = await app.page.send('Profiler.stop');
        const self = {};
        const nodes = new Map(profile.nodes.map((n) => [n.id, n.callFrame]));
        profile.samples.forEach((id, i) => {
          const f = nodes.get(id);
          const name = `${f.functionName || '(anônima)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`;
          self[name] = (self[name] ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000;
        });
        console.log(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([name, ms]) => `    ${Math.round(ms)} ms  ${name}`).join('\n'));
        const top = Object.entries(totals).sort((a, b) => b[1][1] - a[1][1]).slice(0, 16);
        console.log(top.map(([name, [count, ms]]) => `    ${name}: ${count} vezes, ${Math.round(ms)} ms`).join('\n'));
      }, Math.max(0, seconds - 15) * 1000);
    }
    const limit = Date.now() + (seconds - 3) * 1000;
    let i = 0;
    while (Date.now() < limit) {
      const letter = 'qual o prazo '[i++ % 13];
      await key(app, letter, 'KeyA');
      await sleep(250);
    }
    const keys = (await app.js('return b.takeKeys();')).sort((a, b) => a - b);
    const frames = await app.js('return b.stopFrames();');
    const length = await app.js(`return $('[data-testid="chat-stream"]')?.textContent.length ?? 0;`);
    await app.js(`await b.until(() => !$('[data-testid="chat-stream"]'), 90000); await b.settle(() => {});`);
    return {
      'tecla até pintar ms (mediana)': round(keys[keys.length >> 1]),
      'tecla até pintar ms (p95)': round(keys[Math.floor(keys.length * 0.95)]),
      'tecla até pintar ms (pior)': round(keys.at(-1)),
      'quadros perdidos': frames.perdidos,
      'quadros': frames.quadros,
      'caracteres na tela': length,
    };
  });
  await app.js(`b.set($('[data-testid="chat-input"]'), '');`);
  return prefixed('4 texto chegando', result);
}

async function search(app) {
  await openHome(app);
  const result = await measure(app, async () => {
    await app.js('b.takeKeys();');
    const open = await app.js(`return await b.shown(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })), () => $('[data-testid="palette"] input'));`);
    await app.js(`$('[data-testid="palette"] input').focus(); b.takeKeys();`);
    for (const letter of 'auditoria trimestra') {
      await key(app, letter, 'KeyA');
      await sleep(40);
    }
    const hit = await app.js(`return await b.settle(() => b.set($('[data-testid="palette"] input'), 'auditoria trimestral'), () => $('[data-testid="search-hit"]'));`);
    const keys = await app.js('return b.takeKeys();');
    const follow = await app.js(`return await b.shown(() => b.click('[data-testid="search-hit"]'), () => $('[data-testid="transcript-line"]'));`);
    return { 'Ctrl+K até pintar ms': round(open), 'tecla até pintar ms (pior)': round(Math.max(...keys)), 'resultado pintado ms': round(hit), 'abrir a fala ms': round(follow) };
  });
  return prefixed('5 busca', result);
}

async function diagram(app) {
  await openMain(app, 0);
  const open = await measure(app, async () => ({ 'clique até pintar ms': round(await app.js(`return ${stageJs(3)};`)) }));
  const unfold = await measure(app, async () => ({
    'abrir todos os grupos ms': round(await app.js(`const fold = $('[data-testid="diagram-fold"]'); return fold ? await b.settle(() => fold.click()) : 0;`)),
    'nós do diagrama': await app.js(`return $$('[data-testid="diagram"] [data-node]').length;`),
  }));
  const zoom = await measure(app, async () => {
    const times = [];
    for (let i = 0; i < 5; i++) times.push(await app.js(`return await b.settle(() => b.click('[data-testid="diagram-zoom-in"]'), () => true, 150);`));
    return { 'aproximar até pintar ms (pior)': round(Math.max(...times)) };
  });
  const drag = async (selector) =>
    measure(app, async () => {
      const from = await app.js(`const r = $(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };`);
      await app.js('b.startFrames();');
      await mouse(app, 'mousePressed', from.x, from.y, { clickCount: 1 });
      for (let i = 1; i <= 90; i++) {
        await mouse(app, 'mouseMoved', from.x + i * 2, from.y + i);
        await sleep(16);
      }
      await mouse(app, 'mouseReleased', from.x + 180, from.y + 90);
      const frames = await app.js('return b.stopFrames();');
      await app.js('await b.settle(() => {});');
      return { 'quadros perdidos': frames.perdidos, 'pior quadro ms': frames.pior };
    });
  return {
    ...prefixed('6 diagrama abrir', open),
    ...prefixed('6 diagrama grupos', unfold),
    ...prefixed('6 diagrama aproximar', zoom),
    ...prefixed('6 diagrama arrastar', await drag('[data-testid="diagram"]')),
  };
}

/** Parado: CPU por processo e, pelo tracing do Chromium, timers, quadros e pinturas. */
async function idle(app, label) {
  const counts = { TimerFire: 0, FireAnimationFrame: 0, Paint: 0 };
  await sleep(2000);
  app.page.on('Tracing.dataCollected', ({ value }) => {
    for (const event of value) if (event.name in counts && event.ph !== 'E') counts[event.name]++;
  });
  const done = new Promise((ok) => app.page.on('Tracing.tracingComplete', ok));
  const focused = await app.js('return document.hasFocus();');
  const hidden = await app.js('return document.hidden;');
  const shader = await app.js(`return $('[data-testid="shader"]')?.dataset.state ?? 'sem shader';`);
  await app.page.send('Tracing.start', { transferMode: 'ReportEvents', categories: 'devtools.timeline,disabled-by-default-devtools.timeline' });
  const seconds = Number(args.parado);
  const result = await measure(app, () => sleep(seconds * 1000).then(() => ({})));
  await app.page.send('Tracing.end');
  await done;
  console.log(`    ${label}: foco=${focused} oculto=${hidden} shader=${shader}`);
  return prefixed(`7 ${label} (${seconds} s)`, {
    'CPU s interface': result['CPU s interface'],
    'CPU s principal': result['CPU s principal'],
    'CPU s GPU': result['CPU s GPU'],
    timers: counts.TimerFire,
    'quadros de animação': counts.FireAnimationFrame,
    pinturas: counts.Paint,
    layouts: result.layouts,
    'recálculos de estilo': result['recálculos de estilo'],
    'chamadas IPC': result['chamadas IPC'],
    'eventos IPC para a tela': result['eventos IPC para a tela'],
    'com foco': focused ? 1 : 0,
    'documento oculto': hidden ? 1 : 0,
  });
}

async function idleStates(app) {
  const out = {};
  const states = async (where) => {
    await app.bench('focus()');
    Object.assign(out, await idle(app, `${where} com foco`));
    await app.bench('blur()');
    Object.assign(out, await idle(app, `${where} sem foco`));
    await app.bench('minimize()');
    Object.assign(out, await idle(app, `${where} minimizado`));
    await app.bench('restore()');
    await app.bench('focus()');
    await sleep(500);
  };
  await openHome(app);
  await states('início');
  await openMain(app, 0);
  await states('projeto');
  await app.bench('detectCalls(true)');
  await app.bench('blur()');
  Object.assign(out, await idle(app, 'aviso de chamada ligado, sem foco'));
  await app.bench('detectCalls(false)');
  await app.bench('focus()');
  return out;
}

async function memory(app) {
  const read = async () => {
    await openMain(app, 0);
    await app.page.send('HeapProfiler.collectGarbage');
    await app.page.send('HeapProfiler.collectGarbage');
    await app.main.send('HeapProfiler.collectGarbage');
    await sleep(1000);
    const heap = await app.page.send('Runtime.getHeapUsage');
    const dom = await app.page.send('Memory.getDOMCounters');
    const main = await app.main.send('Runtime.getHeapUsage');
    const all = await sample(app);
    return { 'heap da interface MB': round(heap.usedSize / 2 ** 20), 'heap do principal MB': round(main.usedSize / 2 ** 20), 'nós de DOM': dom.nodes, listeners: dom.jsEventListeners, 'memória dos processos MB': Math.round(all.memory) };
  };
  await openMain(app, 3);
  const first = await read();
  const switches = async () => {
    for (let i = 0; i < 50; i++) {
      await app.js(`b.click($$('.projeto')[${1 + (i % 5)}]); await b.painted(); b.click($$('.projeto').find((p) => p.title.startsWith('Portal de pedidos ·'))); await b.until(() => $('.trilho .passo'));
        b.click($$('.trilho .passo')[${i % 5}]); await b.settle(() => {}, () => true, 120);`);
    }
  };
  const result = await measure(app, async () => (await switches(), {}));
  const second = await read();
  await switches();
  const third = await read();
  return {
    ...prefixed('8 memória inicial', first),
    ...prefixed('8 após 50 trocas', second),
    ...prefixed('8 após 100 trocas', third),
    ...prefixed('8 50 trocas', result),
  };
}

async function recording(app) {
  await openMain(app, 0);
  await app.js(`b.click('[data-testid="new-recording"]'); await b.until(() => $('[data-testid="rec-start"]:not([disabled])'), 20000);`);
  const start = await measure(app, async () => ({
    'iniciar até o cronômetro ms': round(await app.js(`const t = performance.now(); b.click('[data-testid="rec-start"]'); await b.until(() => $('[data-testid="rec-timer"]')); return (await b.painted()) - t;`)),
  }));
  const during = await measure(app, async () => {
    await app.js(`$('[data-testid="rec-note"]').focus(); b.takeKeys();`);
    for (let i = 0; i < 60; i++) {
      await key(app, 'anotacao '[i % 9], 'KeyA');
      await sleep(200);
    }
    const keys = await app.js('return b.takeKeys();');
    return { 'tecla na nota ms (pior)': round(Math.max(...keys)) };
  });
  const mini = await idle(app, 'gravando, janela principal');
  await app.js(`b.click('[data-testid="rec-mini"]');`);
  await sleep(1500);
  const miniPage = await connect(await target(app.port, (t) => t.type === 'page' && t.url.includes('#mini')));
  await miniPage.send('Performance.enable');
  await app.bench('minimize()');
  const before = Object.fromEntries((await miniPage.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const hidden = await idle(app, 'gravando, mini aberta e principal minimizada');
  const after = Object.fromEntries((await miniPage.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  miniPage.close();
  await app.bench('restore()');
  await app.bench('focus()');
  // Gravando, a tela nunca fica parada: o projeto já é o aberto, não há o que reabrir.
  const stop = await measure(app, async () => ({
    'encerrar até pintar ms': round(await app.js(`return await b.settle(() => b.click('[data-testid="rec-stop"]'), () => !$('[data-testid="rec-live"]'), 2000);`)),
  }));
  return {
    ...prefixed('9 iniciar gravação', start),
    ...prefixed('9 gravando e anotando', during),
    ...mini,
    ...hidden,
    ...prefixed('7 mini janela', { 'script ms': round((after.ScriptDuration - before.ScriptDuration) * 1000), layouts: after.LayoutCount - before.LayoutCount }),
    ...prefixed('9 encerrar (passada final falsa)', stop),
  };
}

const SCENARIOS = [
  [2, stages],
  [3, transcript],
  [4, streaming],
  [5, search],
  [6, diagram],
  [7, idleStates],
  [8, memory],
  [9, recording],
];

/** Os processos auxiliares do app anterior seguram os arquivos por um instante no Windows. */
async function reset() {
  for (let tries = 0; ; tries++) {
    try {
      // Esvazia sem apagar a própria pasta, que também pode estar presa.
      for (const entry of readdirSync(work)) rmSync(join(work, entry), { recursive: true, force: true });
      break;
    } catch (error) {
      if (tries > 120) throw error;
      await sleep(1000);
    }
  }
  cpSync(template, work, { recursive: true });
}

/** Um app aberto num dado recém-copiado; a falha de um cenário não derruba os outros. */
async function run(dir) {
  const out = {};
  if (wanted(1)) {
    await reset();
    for (const cache of ['Cache', 'Code Cache', 'GPUCache', 'DawnGraphiteCache', 'DawnWebGPUCache']) rmSync(join(data, cache), { recursive: true, force: true });
    for (const kind of ['frio', 'quente']) {
      const app = await launch(dir);
      out[`1 abrir ${kind} · até a tela inicial ms`] = app.opened;
      const s = await sample(app);
      out[`1 abrir ${kind} · CPU s (todos os processos)`] = round(Object.values(s.cpu).reduce((a, b) => a + b, 0));
      out[`1 abrir ${kind} · script ms na interface`] = round(s.metrics.ScriptDuration * 1000);
      await sleep(3000);
      await app.quit();
    }
  }
  for (const [n, scenario] of SCENARIOS) {
    if (!wanted(n)) continue;
    await reset();
    const app = await launch(dir);
    try {
      await sleep(3000);
      Object.assign(out, await scenario(app));
    } catch (error) {
      console.error(`  cenário ${n} falhou: ${error.message}`);
      out[`${n} falhou`] = 1;
      process.exitCode = 1;
    } finally {
      await app.quit();
    }
  }
  return out;
}

const results = Object.fromEntries(variants.map(([name]) => [name, []]));
console.log(`bench:uso em ${base}`);
try {
  await seed();
  for (let i = 0; i < Number(args.rodadas); i++) {
    // Alterna a ordem a cada rodada, para a carga da máquina cair nas duas.
    for (const [name, dir] of i % 2 ? [...variants].reverse() : variants) {
      console.log(`rodada ${i + 1}: ${name}`);
      results[name].push(await run(dir));
      mkdirSync(resolve(args.saida, '..'), { recursive: true });
      writeFileSync(args.saida, JSON.stringify({ data: new Date().toISOString(), cpu: cpus()[0].model, nucleos: cpus().length, results }, null, 1));
    }
  }
} finally {
  for (const child of children) child.kill();
  await sleep(1000);
  try {
    rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  } catch (error) {
    console.error(`sobrou a pasta temporária ${base}: ${error.code}`);
  }
}

const stat = (runs, metric) => {
  const found = runs.map((r) => r[metric]).filter((v) => v !== undefined).sort((a, b) => a - b);
  if (!found.length) return '—';
  const middle = found.length >> 1;
  const median = found.length % 2 ? found[middle] : (found[middle - 1] + found[middle]) / 2;
  return `${round(median)} (${round(found.at(-1))})`;
};
const metrics = [...new Set(Object.values(results).flatMap((runs) => runs.flatMap((r) => Object.keys(r))))];
console.log(`\nmediana (pior) de ${args.rodadas} rodadas\n\n| medida | ${variants.map(([n]) => n).join(' | ')} |\n|---|${variants.map(() => '---|').join('')}`);
for (const metric of metrics) console.log(`| ${metric} | ${variants.map(([n]) => stat(results[n], metric)).join(' | ')} |`);
// Travada no processo principal atrasa a tela por fora dela: sem olhar a rodada, a mediana atribui isso à mudança.
const stalled = variants.flatMap(([name]) =>
  results[name].flatMap((round, i) =>
    Object.entries(round)
      .filter(([metric, value]) => metric.endsWith('travadas > 50 ms (principal)') && value > 0)
      .map(([metric, value]) => `- ${name}, rodada ${i + 1}, ${metric.split(' · ')[0]}: ${value}`),
  ),
);
if (stalled.length) console.log(`\natenção: rodadas com travada no processo principal (compare uma a uma antes de concluir)\n${stalled.join('\n')}`);
console.log(`\nnúmeros brutos em ${args.saida}`);
