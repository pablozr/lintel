import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { nativeTheme, type BrowserWindow } from 'electron';
import { GitRepo } from '../platform/git';
import { ARCHITECTURE_FILES } from './smoke-architecture';
import { commitExample } from './smoke-fixture';

type Js = <T>(code: string) => Promise<T>;
interface Seen {
  name: string;
  boxes: number;
  labels: string[];
}

const MMD = 'arquitetura/diagrama.mmd';
const POSITIONS = 'diagrama/posicoes.json';

/** Cada grupo é uma lista de serviços; `vendas` tem dois grupos dentro. */
const SERVICES: Record<string, [title: string, names: string]> = {
  catalogo: ['Catálogo', 'Produtos,Preços,Busca,Imagens,Avaliações,Recomendação,Estoque à venda'],
  pedidos: ['Pedidos', 'Carrinho,Fechamento,Pedidos,Cupons,Frete,Devoluções,Assinaturas'],
  pagamentos: ['Pagamentos', 'Cobrança,Antifraude,Conciliação,Estornos,Carteira,Repasses,Boletos,Pix'],
  logistica: ['Logística', 'Separação,Expedição,Rastreio,Rotas,Coletas,Armazém,Transportadoras,Agendamento'],
  plataforma: ['Plataforma', 'Entrada,Identidade,Notificações,Relatórios,Auditoria,Arquivos,Configuração,Filas,Métricas,Tarefas'],
};

/** 40 serviços. `api` é a Cobrança: o exemplo de arquitetura tem decisões e requisitos para ele. */
function source(): string {
  const ids = (group: string) => SERVICES[group]![1].split(',').map((_, i) => (group === 'pagamentos' && i === 0 ? 'api' : `${group}${i + 1}`));
  const block = (group: string): string[] => [
    `subgraph ${group}["${SERVICES[group]![0]}"]`,
    ...SERVICES[group]![1].split(',').map((name, i) => `${ids(group)[i]}["${name}"]:::service`),
    'end',
  ];
  const edge = (from: string, to: string, label = 'chama') => `${from} -->|"${label}"| ${to}`;
  return [
    'flowchart LR',
    'subgraph vendas["Vendas"]',
    ...block('catalogo'),
    ...block('pedidos'),
    'end',
    ...['pagamentos', 'logistica', 'plataforma'].flatMap(block),
    edge('pedidos2', 'api', 'cobra'),
    edge('logistica1', 'api', 'confirma'),
    edge('pedidos3', 'logistica1', 'despacha'),
    edge('catalogo1', 'pedidos1', 'informa preço'),
    edge('plataforma1', 'pedidos1'),
    ...ids('plataforma').slice(1, 6).map((id) => edge('api', id, 'registra')),
    ...ids('pagamentos').slice(1).map((id) => edge('api', id)),
  ].join('\n');
}

/** Nomes e rótulos compridos, como saem de um projeto de verdade: nada pode vazar da caixa nem cair em cima de outro texto. */
const LONG = `flowchart LR
  portal["Portal do cliente corporativo e das filiais"]:::client
  subgraph atendimento["Atendimento e relacionamento com o cliente"]
    triagem["Serviço de triagem e distribuição de chamados"]:::service
    historico["Histórico consolidado de interações"]:::service
    base["PostgreSQL de atendimento e auditoria"]:::db
  end
  subgraph faturamento["Faturamento, cobrança e conciliação bancária"]
    emissor["Emissor de notas fiscais eletrônicas"]:::service
    conciliador["Conciliador de extratos bancários"]:::service
    fila["Fila de eventos financeiros pendentes"]:::queue
  end
  prefeitura["Webservice da prefeitura para emissão de NFS-e"]:::external
  portal -->|"abre e acompanha chamados"| triagem
  portal -->|"baixa a segunda via da nota"| emissor
  triagem -->|"registra cada mudança de estado"| historico
  historico -->|"lê e grava"| base
  triagem -->|"pede a revisão da cobrança"| conciliador
  conciliador -->|"publica a diferença encontrada"| fila
  fila -->|"dispara a correção da nota"| emissor
  emissor -->|"transmite o lote e consulta a situação"| prefeitura
  class emissor,conciliador chokepoint
`;

/** Um sistema de 40 serviços pelas vistas: até 12 caixas em cada, ida e volta, e um nome trocado no .mmd. */
export async function viewsThroughUi(
  win: BrowserWindow,
  js: Js,
  waitForInRenderer: string,
  project: { id: string; dir: string },
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { dir } = project;
  const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const shot = async (name: string) => {
    if (!shots) return;
    await js(`document.querySelector('app-diagram-view').scrollIntoView({ block: 'start' })`);
    const theme = nativeTheme.themeSource;
    for (const [mode, label] of [['light', 'claro'], ['dark', 'escuro']] as const) {
      nativeTheme.themeSource = mode;
      await pause(600);
      writeFileSync(join(shots, `vistas-${name}-${label}.png`), (await win.webContents.capturePage()).toPNG());
    }
    nativeTheme.themeSource = theme;
  };
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const seen = () =>
    js<Seen>(`({
      name: document.querySelector('[data-testid="view-name"]')?.textContent.trim() ?? '',
      boxes: document.querySelectorAll('[data-testid="diagram-node"]').length,
      labels: [...document.querySelectorAll('[data-testid="diagram-node"]')].map((n) => [...n.querySelectorAll('text.nome')].map((t) => t.textContent).join(' ')),
    })`);
  /** O foco vai para lá quando a vista nova acaba de ser desenhada. */
  const focused = (selector: string) =>
    js(`(async () => {
      for (let i = 0; i < 200 && !document.activeElement?.matches(${JSON.stringify(selector)}); i++) await new Promise((r) => setTimeout(r, 50));
      if (!document.activeElement?.matches(${JSON.stringify(selector)})) throw new Error('o foco não chegou em ' + ${JSON.stringify(selector)});
    })()`);
  const click = (selector: string) => js(`document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  const key = async (keyCode: string) => {
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode });
    if (keyCode === 'Return') win.webContents.sendInputEvent({ type: 'char', keyCode: '\r' });
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode });
    await pause(100);
  };
  const open = async (id: string) => {
    // Sem isto, o "Voltar" que já tinha o foco faria passar antes do desenho novo.
    await js(`document.activeElement?.blur()`);
    await click(`[data-node="${id}"]`);
    await focused('[data-testid="view-back"]');
  };
  const back = async (id: string) => {
    await click('[data-testid="view-back"]');
    await focused(`[data-node="${id}"]`);
  };
  /** Todas as vistas, clicando em cada grupo e voltando. */
  const walk = async (): Promise<Seen[]> => {
    const views = [await seen()];
    const groups = await js<string[]>(
      `[...document.querySelectorAll('[data-testid="diagram-node"]:not(.contexto)')].filter((n) => n.getAttribute('aria-label').includes('abre o grupo')).map((n) => n.dataset.node)`,
    );
    for (const id of groups) {
      await open(id);
      views.push(...(await walk()));
      await back(id);
    }
    return views;
  };
  const revisit = async () => {
    await js(`(async () => {
      const waitFor = ${waitForInRenderer};
      document.querySelectorAll('.trilho .passo')[2].click();
      await waitFor('app-markdown-view');
      await new Promise((r) => setTimeout(r, 500));
      document.querySelectorAll('.trilho .passo')[3].click();
      await waitFor('[data-testid="view-name"]');
      await waitFor('[data-node="vendas"]');
    })()`);
    await pause(300);
  };
  const where = (views: Seen[], label: string) => views.filter((v) => v.labels.includes(label)).map((v) => v.name);

  win.setContentSize(1440, 900);
  for (const [path, text] of Object.entries({ ...ARCHITECTURE_FILES, [MMD]: source() })) write(path, text);
  const positions = JSON.stringify({ versao: 1, LR: { api: { x: 40, y: 40 } }, TB: {} });
  write(POSITIONS, positions);
  await commitExample(js, project, 'arquitetura', 'arquitetura: 40 serviços');
  await js(`document.querySelectorAll('.trilho .passo')[3].click()`);
  await revisit();

  await shot('geral');
  const before = await walk();
  report['vistas'] = before.map((v) => ({ nome: v.name, caixas: v.boxes }));
  checks['ateDozeCaixas'] = before.length === 7 && before.every((v) => v.boxes > 0 && v.boxes <= 12);
  const shown = new Set(before.flatMap((v) => v.labels));
  const missing = Object.values(SERVICES).flatMap(([, names]) => names.split(',')).filter((name) => !shown.has(name));
  report['semVista'] = missing;
  checks['todosOsServicos'] = missing.length === 0;

  // Pelo teclado: Enter abre o grupo, Esc volta e o foco fica na caixa de onde se saiu.
  await js(`document.querySelector('[data-node="pagamentos"]').focus()`);
  await key('Return');
  await focused('[data-testid="view-back"]');
  await shot('detalhe');
  checks['semArraste'] = await js<boolean>(
    `document.querySelector('[data-testid="diagram-blocked"]').textContent.includes('não dá para mover') && !document.querySelector('.no.movel')`,
  );
  await click('[data-node="api"]');
  await pause(300);
  checks['requisitosDoNo'] = await js<boolean>(
    `document.querySelector('[data-testid="architecture-details"] h3').textContent.trim() === 'Cobrança' && !!document.querySelector('[data-testid="architecture-details"] .id')`,
  );
  await shot('escolhido');
  await js(`document.querySelector('[data-testid="diagram-export-svg"]').click()`);
  const file = await js<string>(`(${waitForInRenderer})('[data-testid="diagram-saved"]').then((e) => e.title)`);
  report['exportado'] = file;
  // O nome sugerido do arquivo leva a vista (teste de unidade); o "Salvar como" do smoke o troca. Aqui, o conteúdo.
  const svg = readFileSync(file, 'utf8');
  checks['exportaAVista'] = svg.includes('>Cobrança<') && !svg.includes('>Carrinho<') && !svg.includes('>Produtos<');
  await js(`document.querySelector('[data-testid="view-back"]').focus()`);
  await key('Escape');
  await focused('[data-node="pagamentos"]');
  checks['teclado'] = (await seen()).name === 'Geral';

  await open('vendas');
  await shot('vendas');
  await back('vendas');

  await click('[data-testid="view-all"]');
  await pause(800);
  await click('[data-testid="diagram-fold"]');
  checks['tudoDeUmaVez'] = await js<boolean>(`(async () => {
    const nodes = () => document.querySelectorAll('[data-testid="diagram-node"]').length;
    for (let i = 0; i < 200 && nodes() !== 40; i++) await new Promise((r) => setTimeout(r, 50));
    return nodes() === 40 && !document.querySelector('[data-testid="view-name"]');
  })()`);
  // A posição guardada vale aqui: há o que arrumar e nada barra o arraste.
  checks['posicaoNaVistaCompleta'] = await js<boolean>(
    `!!document.querySelector('[data-testid="diagram-arrange"]') && !document.querySelector('[data-testid="diagram-blocked"]')`,
  );
  await shot('tudo');
  await click('[data-testid="view-all"]');
  await pause(800);

  write(MMD, source().replace('["Cobrança"]', '["Faturamento"]'));
  await new GitRepo(dir).commitAll('arquitetura: renomeia a cobrança');
  await revisit();
  const after = await walk();
  report['renomeado'] = { antes: where(before, 'Cobrança'), depois: where(after, 'Faturamento') };
  checks['renomearMudaTodas'] =
    where(before, 'Cobrança').length >= 3 &&
    JSON.stringify(where(after, 'Faturamento')) === JSON.stringify(where(before, 'Cobrança')) &&
    where(after, 'Cobrança').length === 0;
  checks['posicoesIntactas'] = readFileSync(join(dir, POSITIONS), 'utf8') === positions;

  /** O arquivo muda com a vista na tela, como quando o arquiteto grava: a tela recarrega sem trocar de etapa. */
  const rewrite = async (text: string, waitFor: string) => {
    write(MMD, text);
    win.webContents.send('workflow:event', { runId: 'smoke', projectId: project.id, stage: 'arquitetura', event: { type: 'estado', state: 'pronto' } });
    await js(`(${waitForInRenderer})(${JSON.stringify(waitFor)})`);
    await pause(500);
  };
  const announced = () => js<string>(`document.querySelector('[data-testid="diagram-announce"]').textContent.trim()`);
  /** Um clique no que não recebe foco: o foco fica no <body>. */
  const pressNothing = (selector: string) =>
    js(`document.activeElement?.blur(); document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))`);
  /** A conversa mora no painel, fechado a cada etapa aberta e pelo Esc de dentro dele. */
  const openPanel = () =>
    js(`(async () => {
      const toggle = document.querySelector('[data-testid="toggle-conversation"]');
      if (toggle.getAttribute('aria-pressed') !== 'true') toggle.click();
      await new Promise((r) => setTimeout(r, 200));
    })()`);
  const renamed = source().replace('["Cobrança"]', '["Faturamento"]');

  await open('pagamentos');
  await pressNothing('[data-testid="view-name"]');
  await key('Escape');
  await focused('[data-node="pagamentos"]');
  checks['escSemFoco'] = (await seen()).name === 'Geral';

  await open('pagamentos');
  await openPanel();
  await js(`document.querySelector('app-stage-chat textarea').focus()`);
  await key('Escape');
  const typing = (await seen()).name;
  await pressNothing('.trilho');
  await key('Escape');
  checks['escSoNoDiagrama'] = typing === 'Geral › Pagamentos' && (await seen()).name === 'Geral › Pagamentos';

  // O grupo aberto some com o foco no diagrama.
  await js(`document.querySelector('[data-testid="view-back"]').focus()`);
  await rewrite(renamed.replace('subgraph pagamentos[', 'subgraph financeiro['), '[data-node="financeiro"]');
  await focused('app-diagram-view .quadro');
  report['anuncio'] = await announced();
  checks['grupoSumiu'] = report['anuncio'] === 'Vista Geral.';

  // E com o foco no chat: anuncia, mas não tira a pessoa de onde está.
  await open('financeiro');
  await openPanel();
  await js(`document.querySelector('app-stage-chat textarea').focus()`);
  await rewrite(renamed, '[data-node="pagamentos"]');
  checks['focoFicaNoChat'] = (await announced()) === 'Vista Geral.' && (await js<boolean>(`document.activeElement.matches('app-stage-chat textarea')`));

  // Na mesma vista, some só a caixa que tinha o foco.
  await js(`document.querySelector('[data-node="logistica"]').focus()`);
  await rewrite(renamed.replace('subgraph logistica[', 'subgraph entregas['), '[data-node="entregas"]');
  await focused('app-diagram-view .quadro');
  checks['caixaFocadaSumiu'] = (await seen()).name === 'Geral';
  await rewrite(renamed, '[data-node="logistica"]');

  // Parceiros soltos demais viram "mais N": o arquivo exportado leva os nomes.
  const partners = Array.from({ length: 6 }, (_, i) => `parceiro${i + 1}["Parceiro ${i + 1}"]:::external\napi -->|"avisa"| parceiro${i + 1}`);
  await rewrite([renamed, ...partners].join('\n'), '[data-node="parceiro1"]');
  await open('pagamentos');
  const more = await js<string>(`document.querySelector('[data-testid="view-notes"]').textContent.match(/Em “mais.*$/)[0].trim()`);
  await shot('mais');
  await js(`document.querySelector('[data-testid="diagram-export-svg"]').click()`);
  const exported = await js<string>(`(${waitForInRenderer})('[data-testid="diagram-saved"]').then((e) => e.title)`);
  await pause(500);
  const note = [...readFileSync(exported, 'utf8').matchAll(/<text[^>]*class="nota"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).join(' ');
  if (shots) writeFileSync(join(shots, 'vistas-mais.svg'), readFileSync(exported));
  report['nota'] = note;
  checks['notaExportada'] = note === more;

  await rewrite(LONG, '[data-node="prefeitura"]');
  // Chegar com Tab mostra o foco em toda caixa, também no vizinho que é ponto crítico e sob o ponteiro.
  const unfocused: string[] = [];
  const kinds: string[] = [];
  const focusEach = async () => {
    const around = await js<{ id: string; kind: string; x: number; y: number }[]>(`[...document.querySelectorAll('.no')].map((n) => {
      const box = n.querySelector('.caixa').getBoundingClientRect();
      return { id: n.dataset.node, kind: n.getAttribute('class'), x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
    })`);
    for (const node of around) {
      for (const hover of [false, true]) {
        win.webContents.sendInputEvent({ type: 'mouseMove', ...(hover ? { x: node.x, y: node.y } : { x: 2, y: 2 }) });
        await js(`document.querySelector('[data-node="${node.id}"]').focus({ preventScroll: true, focusVisible: true })`);
        await pause(300);
        const ok = await js<boolean>(`(() => {
          const box = document.querySelector('[data-node="${node.id}"] .caixa');
          const accent = document.querySelector('app-diagram-view').appendChild(document.createElement('i'));
          accent.style.color = 'var(--accent)';
          const seen = getComputedStyle(box).stroke === getComputedStyle(accent).color && getComputedStyle(box).strokeWidth === '2px';
          accent.remove();
          return seen;
        })()`);
        if (!ok) unfocused.push(`${node.kind}${hover ? ' sob o ponteiro' : ''}`);
      }
    }
    kinds.push(...around.map((n) => n.kind));
  };
  const leaking = () =>
    js<string[]>(`[...document.querySelectorAll('.no')].filter((no) => {
      const box = no.querySelector('.caixa').getBoundingClientRect();
      return [...no.querySelectorAll('text')].some((t) => t.getBoundingClientRect().right > box.right + 1);
    }).map((no) => no.dataset.node)`);
  if (!(await seen()).name.startsWith('Geral')) throw new Error('os nomes longos não abriram pela Geral');
  await shot('longos-geral');
  const long = [...(await leaking())];
  await open('faturamento');
  await shot('longos-bloco');
  long.push(...(await leaking()));
  await focusEach();
  await back('faturamento');
  await open('atendimento');
  await focusEach();
  report['semFoco'] = unfocused;
  checks['focoEmTodaCaixa'] = [true, false].every((outside) => kinds.some((k) => k.includes('chokepoint') && k.includes('contexto') === outside)) && unfocused.length === 0;
  await click('[data-testid="view-all"]');
  await pause(800);
  await shot('longos-tudo');
  long.push(...(await leaking()));
  report['textoVazando'] = long;
  checks['nomesLongosCabem'] = long.length === 0;
}
