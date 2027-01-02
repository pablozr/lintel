import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { BrowserWindow } from 'electron';
import { FsArtifactFiles, refreshStage } from '../modules/artifacts';
import { GitRepo } from '../platform/git';
import { commitExample, line, meeting, SECONDS, silence } from './smoke-fixture';
import { FILES, WRITTEN } from './smoke-roadmap';
import { smokeUi } from './smoke-ui';

const MEETING = '2026-12-10-1400';
/** Sem espaço nem hífen: só cabe se a tela quebrar no meio da palavra. */
const LONG = 'confirmacaoDePedidoComAprovacaoDoGerenteEEnvioDeNotificacaoParaOClienteNoMesmoDiaUtilDaCompra';
const STAGES = ['reuniao', 'ata', 'requisitos', 'arquitetura', 'roadmap'];
const SIZES = [
  { name: '1280', width: 1280, height: 800, zoom: 1 },
  { name: '1100', width: 1100, height: 700, zoom: 1 },
  { name: '1280-200', width: 1280, height: 800, zoom: 2 },
  { name: '1100-200', width: 1100, height: 700, zoom: 2 },
];

/** O que está cortado, fora do alcance ou rolando para o lado. Diagrama e tabela podem rolar por dentro (WCAG 1.4.10). */
const BROKEN = `((part) => {
  const root = document.querySelector(part);
  const name = (el) => el.dataset.testid || el.getAttribute('aria-label') || el.textContent.trim().slice(0, 30) || el.className || el.tagName;
  const visible = (el) => el.checkVisibility({ visibilityProperty: true }) && el.getClientRects().length > 0;
  const out = [];
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (!visible(el) || el.closest('.quadro, [aria-label="Tabela"], .so-leitor, select, textarea, input, pre')) continue;
    const style = getComputedStyle(el);
    if (['auto', 'scroll'].includes(style.overflowX) && el.scrollWidth > el.clientWidth + 1) out.push('rola para o lado: ' + name(el));
  }
  const controls = [...root.querySelectorAll('button, select, textarea, input, summary, a[href]')].filter((el) => visible(el) && !el.disabled && !el.closest('.quadro, .so-leitor'));
  for (const el of controls) {
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + Math.min(box.height / 2, 14));
    const label = el.closest('label');
    if (!(el.contains(hit) || label?.contains(hit))) out.push('fora do alcance: ' + name(el));
    else if (box.left < -1 || box.right > innerWidth + 1) out.push('cortado: ' + name(el));
  }
  root.querySelectorAll('.rolagem').forEach((el) => (el.scrollTop = 0));
  return [...new Set(out)];
})`;

/** As cinco etapas e cada aba do painel, da janela de 1280×800 à menor janela com o app em 200%. */
export async function zoomThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  project: { id: string; dir: string },
  say: (text: string) => void,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { dir } = project;
  const { shot, click } = smokeUi(win, js, waitForInRenderer);
  const pause = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));
  const files: Record<string, string> = {
    ...FILES,
    ...meeting(MEETING, [line(65_400, `Quando o cliente confirma, sai a ${LONG}.`, 69_000), line(72_000, 'E o gerente aprova o resto.', 76_000)]),
    ...WRITTEN,
    'requisitos/cobertura.yaml': `falas:\n  - pedido: Avisar quando parar a ${LONG}.\n    origem: { reuniao: ${MEETING}, t: "01:12", falante: Helena }\n`,
    'ata/ata.md': `# Ata da ${LONG}\n\nDecidimos a ${LONG} e o envio por e-mail.\n\n- Item com ${LONG}\n\n| Quem | O quê |\n| --- | --- |\n| Helena | ${LONG} |\n\n${'Um parágrafo da ata, para a página rolar de verdade.\n\n'.repeat(40)}`,
  };
  files['requisitos/requisitos.yaml'] = files['requisitos/requisitos.yaml']!.replace('os pedidos pendentes.', `os pedidos pendentes de ${LONG}.`);
  files['roadmap/roadmap.yaml'] = files['roadmap/roadmap.yaml']!.replace('recebe o e-mail.', `recebe a ${LONG}.`);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  for (const track of ['mic', 'sistema']) writeFileSync(join(dir, 'reunioes', MEETING, `${track}.wav`), silence(SECONDS));
  const artifacts = { files: new FsArtifactFiles() };
  for (const stage of ['requisitos', 'arquitetura', 'roadmap'] as const) await refreshStage(artifacts, stage, dir, stage);
  await commitExample(js, project, 'roadmap', 'projeto: exemplo');
  await new GitRepo(dir).commitAll('projeto: exemplo');
  say(`Registrei a ${LONG} em \`ata/${LONG}.md\`.`);

  const devtools = win.webContents.debugger;
  devtools.attach('1.3');
  await devtools.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
  const press = async (key: string, code: number, modifiers = 0) => {
    const event = { key, code: key, windowsVirtualKeyCode: code, modifiers };
    await devtools.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', ...event });
    await devtools.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
  };
  /** Uma volta de Tab: o foco nunca pode cair no que a pessoa não vê. */
  const hiddenFocus = async () => {
    const lost = new Set<string>();
    for (let i = 0; i < 45; i++) {
      await press('Tab', 9);
      const name = await js<string>(`(() => {
        const el = document.activeElement;
        if (!el || el === document.body || el.closest('.quadro')) return '';
        const box = el.getBoundingClientRect();
        const points = [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.1], [0.5, 0.9]];
        const seen = points.some(([x, y]) => {
          const hit = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y);
          return hit && (el.contains(hit) || el.closest('label')?.contains(hit));
        });
        return seen ? '' : el.dataset.testid || el.getAttribute('aria-label') || el.textContent.trim().slice(0, 30) || el.tagName;
      })()`);
      if (name) lost.add(name);
    }
    return [...lost];
  };
  const broken = (part: string) => js<string[]>(`${BROKEN}(${JSON.stringify(part)})`);

  const problems: Record<string, string[]> = {};
  const widths: Record<string, unknown> = {};
  report['problemas'] = problems;
  report['larguras'] = widths;
  for (const size of SIZES) {
    win.setContentSize(size.width, size.height);
    win.webContents.setZoomFactor(size.zoom);
    for (const [index, stage] of STAGES.entries()) {
      // Passa por outra etapa: cada uma abre com o painel fechado.
      await js(`(async () => {
        const waitFor = ${waitForInRenderer};
        document.querySelectorAll('.trilho .passo')[${(index + 1) % 5}].click();
        await waitFor('.trilho .passo:nth-of-type(${((index + 1) % 5) + 1})[aria-current]', 10000);
        document.querySelectorAll('.trilho .passo')[${index}].click();
        await waitFor('.trilho .passo:nth-of-type(${index + 1})[aria-current]', 10000);
        await waitFor(${JSON.stringify(['[data-testid="document-column"]', 'app-markdown-view', 'app-markdown-view', '[data-node="nuvem"]', '[data-testid="phase"]'][index])}, 20000);
      })()`);
      await pause(500);
      const at = `${stage}-${size.name}`;
      const note = (where: string, found: string[]) => {
        if (found.length) problems[`${at}${where}`] = found;
      };
      await shot(at);
      note('', await broken('app-project-view'));
      await click('[data-testid="toggle-conversation"]');
      await pause();
      const tabs = await js<string[]>(`[...document.querySelectorAll('[role="tab"]')].map((t) => t.id)`);
      for (const tab of tabs) {
        await click(`#${tab}`);
        if (tab === 'aba-fontes' && index > 1) await js(`(${waitForInRenderer})('#painel-fontes app-markdown-view').then(() => true)`);
        await pause();
        await shot(`${at}-${tab.replace('aba-', '')}`);
        note(`-${tab.replace('aba-', '')}`, await broken('[data-testid="conversation-column"]'));
      }
      widths[at] = await js(`(() => {
        const doc = document.querySelector('[data-testid="document-column"]');
        const panel = document.querySelector('[data-testid="conversation-column"]');
        return { documento: doc.checkVisibility({ visibilityProperty: true }) ? Math.round(doc.getBoundingClientRect().width) : 0, painel: Math.round(panel.getBoundingClientRect().width) };
      })()`);
      if (size.zoom === 2) note('-foco', await hiddenFocus());
      await click('[data-testid="panel-close"]');
    }
  }
  // Só com o teclado, em 200%: a caixa abre os detalhes por cima, com o foco neles, e o Esc volta a ela.
  await js(`document.querySelectorAll('.trilho .passo')[3].click()`);
  await js(`(${waitForInRenderer})('[data-node="loja"]').then(() => true)`);
  await pause(500);
  const where = () => js<string>(`(() => { const el = document.activeElement; return el.id || el.getAttribute('data-node') || el.dataset.testid || el.tagName; })()`);
  const isExpanded = () => js<boolean>(`!!document.querySelector('app-diagram-view.ampliado')`);
  const covered = () => js<boolean>(`!document.querySelector('[data-testid="document-column"]').checkVisibility({ visibilityProperty: true })`);
  const mouse = (type: string, x: number, y: number) =>
    devtools.sendCommand('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const center = (selector: string) => js<[number, number]>(`(() => {
    const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return [Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2)];
  })()`);
  const keyboard: Record<string, string[]> = {};
  const expected: Record<string, string[]> = {};
  report['teclado'] = keyboard;
  for (const expanded of [false, true]) {
    if (expanded) await click('[data-testid="diagram-expand"]');
    for (const motion of ['no-preference', 'reduce']) {
      await devtools.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: motion }] });
      await pause();
      const steps: string[] = (keyboard[`${motion}-${expanded}`] = []);
      for (const clicks of [false, true]) {
        await js(`document.querySelector('[data-node="loja"]').focus()`);
        await press('Enter', 13);
        await pause();
        steps.push(await where());
        if (clicks) {
          // Clicar num texto dos detalhes não pode entregar o Esc ao diagrama, que está atrás.
          const title = await center('[data-testid="architecture-details"] h3');
          await mouse('mousePressed', ...title);
          await mouse('mouseReleased', ...title);
          await pause();
          steps.push(await where());
        }
        await press('Escape', 27);
        await pause();
        steps.push(await where(), `coberto ${await covered()}`, `ampliado ${await isExpanded()}`);
      }
      const back = ['loja', 'coberto false', `ampliado ${expanded}`];
      expected[`${motion}-${expanded}`] = ['aba-item', ...back, 'aba-item', 'conversation-column', ...back];
    }
  }
  await devtools.sendCommand('Emulation.setEmulatedMedia', { features: [] });
  checks['tecladoVaiEVolta'] = JSON.stringify(keyboard) === JSON.stringify(expected);
  // O foco na barra do alto também não entrega o Esc ao diagrama coberto, chegando com o mouse ou com Shift+Tab.
  const MORE = '.barra [aria-label="Mais ações"]';
  const CURRENT = '.trilho .passo[aria-current]';
  const state = async () => `${await covered() ? 'coberto' : 'à vista'}, ${await isExpanded() ? 'ampliado' : 'normal'}, menu ${await js<boolean>(`document.querySelector(${JSON.stringify(MORE)}).getAttribute('aria-expanded') === 'true'`) ? 'aberto' : 'fechado'}`;
  const bar: Record<string, string[]> = {};
  report['barra'] = bar;
  win.setContentSize(1280, 800);
  for (const [name, selector] of [['etapa', CURRENT], ['mais', MORE]] as const) {
    for (const way of ['clique', 'tab']) {
      const steps: string[] = (bar[`${name}-${way}`] = []);
      if (!(await isExpanded())) await click('[data-testid="diagram-expand"]');
      await js(`document.querySelector('[data-node="loja"]').focus()`);
      await press('Enter', 13);
      await pause();
      const there = () => js<boolean>(`document.activeElement === document.querySelector(${JSON.stringify(selector)})`);
      if (way === 'clique') {
        const at = await center(selector);
        await mouse('mousePressed', ...at);
        await mouse('mouseReleased', ...at);
      } else for (let i = 0; i < 30 && !(await there()); i++) await press('Tab', 9, 8);
      await pause();
      steps.push(`foco ${await there()}`, await state());
      await press('Escape', 27);
      await pause();
      steps.push(await state());
      if (name === 'mais' && way === 'clique') {
        steps.push(`foco ${await there()}`);
        await press('Escape', 27);
        await pause();
        steps.push(await state());
      }
      steps.push(await where());
      // Se o painel ficou, a próxima rodada começa do zero.
      if (await covered()) await click('[data-testid="panel-close"]');
      await pause();
    }
  }
  const closes = ['foco true', 'coberto, ampliado, menu fechado', 'à vista, ampliado, menu fechado', 'loja'];
  checks['escNaBarraEDoPainel'] = JSON.stringify(bar) === JSON.stringify({
    'etapa-clique': closes,
    'etapa-tab': closes,
    'mais-clique': ['foco true', 'coberto, ampliado, menu aberto', 'coberto, ampliado, menu fechado', ...closes.filter((s) => !s.startsWith('coberto'))],
    'mais-tab': closes,
  });
  if (await isExpanded()) await click('[data-testid="diagram-expand"]');
  // Um menu do diagrama aberto ao lado do painel e depois coberto não gasta o Esc.
  win.webContents.setZoomFactor(1);
  await pause();
  await js(`document.querySelector('[data-node="loja"]').focus()`);
  await press('Enter', 13);
  await pause();
  await click('[data-testid="diagram-save"]');
  await pause();
  const floating = () => js<boolean>(`!!document.querySelector('#salvar-diagrama:popover-open')`);
  const float = [await floating()];
  win.webContents.setZoomFactor(2);
  await pause();
  float.push(await floating(), await covered());
  await press('Escape', 27);
  await pause();
  float.push(await covered());
  report['menuCoberto'] = float;
  checks['menuCobertoNaoGastaOEsc'] = JSON.stringify(float) === JSON.stringify([true, true, true, false]);
  await js(`document.querySelector('#salvar-diagrama:popover-open')?.hidePopover()`);
  if (await covered()) await click('[data-testid="panel-close"]');
  await pause();
  // Com a caixa fora da vista (Decisões), fechar os detalhes leva o foco à barra, não a lugar nenhum.
  win.webContents.setZoomFactor(1);
  await pause();
  await js(`document.querySelector('[data-node="loja"]').focus()`);
  await press('Enter', 13);
  await pause();
  await click('[data-testid="arch-view-decisoes"]');
  win.webContents.setZoomFactor(2);
  await pause();
  const withoutBox = [await where()];
  await press('Escape', 27);
  await pause();
  withoutBox.push(await where());
  report['semCaixa'] = withoutBox;
  checks['fechaSemCaixa'] = withoutBox[0] === 'aba-item' && ['dock-ask', 'toggle-conversation'].includes(withoutBox[1]!);

  // Fechar o painel devolve o documento na mesma rolagem.
  await js(`document.querySelectorAll('.trilho .passo')[1].click()`);
  await js(`(${waitForInRenderer})('.trilho .passo:nth-of-type(2)[aria-current]').then(() => true)`);
  await pause(500);
  const scrolled = (to?: number) => js<number>(`(() => {
    const el = document.querySelector('[data-testid="document-column"] app-artifact-panel > .rolagem');
    ${to === undefined ? '' : `el.scrollTop = ${to};`}
    return Math.round(el.scrollTop);
  })()`);
  const scroll = { antes: await scrolled(600), coberto: false, depois: 0 };
  await click('[data-testid="toggle-conversation"]');
  await pause();
  scroll.coberto = await covered();
  await press('Escape', 27);
  await pause();
  scroll.depois = await scrolled();
  report['rolagem'] = scroll;
  checks['voltaNaMesmaRolagem'] = scroll.coberto && scroll.antes === 600 && scroll.depois === 600 && !(await covered());

  // Ampliar no meio do arraste tira o divisor da tela: o arraste acaba ali.
  win.webContents.setZoomFactor(1);
  win.setContentSize(1280, 800);
  await click('[data-testid="toggle-conversation"]');
  await pause();
  const isDragging = () => js<boolean>(`document.querySelector('app-project-view').classList.contains('arrastando')`);
  const [x, y] = await center('[data-testid="divider"]');
  await mouse('mousePressed', x, y);
  await mouse('mouseMoved', x - 40, y);
  await pause();
  const drag = [await isDragging()];
  win.webContents.setZoomFactor(2);
  await pause();
  await mouse('mouseReleased', x - 40, y);
  await pause();
  drag.push(await isDragging());
  report['arraste'] = drag;
  checks['arrasteAcaba'] = drag[0] === true && drag[1] === false;
  await click('[data-testid="panel-close"]');

  // Um diálogo do documento, aberto com o painel ao lado: ampliar cobre o documento, e o diálogo continua à vista.
  win.webContents.setZoomFactor(1);
  win.setContentSize(1280, 800);
  await js(`document.querySelectorAll('.trilho .passo')[0].click()`);
  await js(`(${waitForInRenderer})('[data-testid="open-retention"]').then(() => true)`);
  await click('[data-testid="toggle-conversation"]');
  await pause();
  await click('[data-testid="open-retention"]');
  await js(`(${waitForInRenderer})('[data-testid="retention-dialog"][open]').then(() => true)`);
  win.webContents.setZoomFactor(2);
  await pause();
  const dialog = await js<{ coberto: boolean; visivel: boolean }>(`({
    coberto: !document.querySelector('[data-testid="document-column"]').checkVisibility({ visibilityProperty: true }),
    visivel: document.querySelector('[data-testid="retention-close"]').checkVisibility({ visibilityProperty: true }),
  })`);
  report['dialogo'] = dialog;
  checks['dialogoContinuaAVista'] = dialog.coberto && dialog.visivel;
  await press('Escape', 27);
  await pause();
  report['focoDepoisDoDialogo'] = await where();
  checks['dialogoDevolveOFoco'] = String(report['focoDepoisDoDialogo']).startsWith('aba-');
  // Na Reunião a transcrição é o documento: a fala achada pela busca tira o painel da frente.
  const key = (init: object) => js(`document.dispatchEvent(new KeyboardEvent('keydown', ${JSON.stringify({ bubbles: true, ...init })}))`);
  await key({ key: 'k', ctrlKey: true });
  await js(`(${waitForInRenderer})('[data-testid="palette"] input[aria-label="Buscar"]').then((el) => { el.value = 'aprova o resto'; el.dispatchEvent(new Event('input')); })`);
  await js(`(${waitForInRenderer})('[data-testid="search-hit"]').then(() => true)`);
  const before = await covered();
  await key({ key: 'Enter' });
  await js(`(${waitForInRenderer})('[data-testid="transcript-line"].citada').then(() => true)`);
  await pause();
  const found = { antes: before, depois: await covered(), fala: await js<string>(`document.querySelector('[data-testid="transcript-line"].citada').textContent.trim()`) };
  report['busca'] = found;
  checks['buscaMostraAFala'] = found.antes && !found.depois && found.fala.includes('aprova o resto');
  win.webContents.setZoomFactor(1);
  const columns = Object.values(widths) as { documento: number; painel: number }[];
  checks['nadaCortado'] = Object.keys(problems).length === 0;
  checks['colunasLegiveis'] = columns.every((c) => c.painel >= 400 && (c.documento === 0 || c.documento >= 360));
  checks['ladoALadoSemZoom'] = STAGES.every((s) => (['1280', '1100'] as const).every((w) => {
    const c = widths[`${s}-${w}`] as { documento: number; painel: number };
    return c.painel === 400 && c.documento >= 600;
  }));
}
