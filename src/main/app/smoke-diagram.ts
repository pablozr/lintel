import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { nativeTheme, type BrowserWindow } from 'electron';
import { GitRepo } from '../platform/git';
import { ARCHITECTURE_FILES, WHOLE } from './smoke-architecture';
import { commitExample } from './smoke-fixture';

type Js = <T>(code: string) => Promise<T>;
interface Point {
  x: number;
  y: number;
}
interface Screen {
  loja: Point & { centerX: number; centerY: number };
  painel: Point & { centerX: number; centerY: number };
  zoom: number;
  nodes: number;
  arrange: boolean;
  announce: string;
}

const FILE = 'diagrama/posicoes.json';
const MMD = 'arquitetura/diagrama.mmd';

/** Arrastar uma caixa com o mouse, reabrir, receber outra versão do arquiteto e voltar ao automático. */
export async function diagramThroughUi(
  win: BrowserWindow,
  js: Js,
  waitForInRenderer: string,
  project: { id: string; dir: string },
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { dir } = project;
  const git = new GitRepo(dir);
  const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  /** Gravar e fazer commit levam mais com a máquina ocupada. Se o prazo acaba, a checagem seguinte acusa. */
  const until = async (done: () => boolean | Promise<boolean>) => {
    const limit = Date.now() + 15_000;
    while (Date.now() < limit) {
      try {
        if (await done()) return;
      } catch {
        // O arquivo ainda não existe.
      }
      await pause(100);
    }
  };
  const shot = async (name: string) => {
    if (!shots) return;
    const theme = nativeTheme.themeSource;
    for (const [source, label] of [['light', 'claro'], ['dark', 'escuro']] as const) {
      nativeTheme.themeSource = source;
      await pause(600);
      writeFileSync(join(shots, `diagrama-${name}-${label}.png`), (await win.webContents.capturePage()).toPNG());
    }
    nativeTheme.themeSource = theme;
  };
  const screen = () =>
    js<Screen>(`(() => {
      const node = (id) => {
        const box = document.querySelector('[data-node="' + id + '"] .caixa');
        const r = box.getBoundingClientRect();
        return { x: box.x.baseVal.value, y: box.y.baseVal.value, centerX: Math.round(r.x + r.width / 2), centerY: Math.round(r.y + r.height / 2) };
      };
      const svg = document.querySelector('[data-testid="diagram"]');
      return {
        loja: node('loja'),
        painel: node('painel'),
        zoom: svg.width.baseVal.value / svg.viewBox.baseVal.width,
        nodes: document.querySelectorAll('[data-testid="diagram-node"]').length,
        arrange: !!document.querySelector('[data-testid="diagram-arrange"]'),
        announce: document.querySelector('[data-testid="diagram-announce"]').textContent.trim(),
      };
    })()`);
  const stored = () => JSON.parse(readFileSync(join(dir, FILE), 'utf8')) as Record<'LR' | 'TB', Record<string, Point>>;
  /** Sai da etapa e volta: relê os arquivos e, na saída, faz o commit das posições. */
  const revisit = async () => {
    await js(`(async () => {
      const waitFor = ${waitForInRenderer};
      document.querySelectorAll('.trilho .passo')[2].click();
      await waitFor('app-markdown-view');
      await new Promise((r) => setTimeout(r, 500));
      document.querySelectorAll('.trilho .passo')[3].click();
      ${WHOLE};
      await waitFor('[data-node="loja"]');
    })()`);
    await pause(600);
  };
  /** Mouse de verdade, pelo Chromium: é o caminho dos eventos de ponteiro. */
  const drag = async (from: { centerX: number; centerY: number }, by: Point, before?: () => Promise<void>) => {
    const at = (share: number) => ({ x: Math.round(from.centerX + by.x * share), y: Math.round(from.centerY + by.y * share) });
    const held = { button: 'left' as const, modifiers: ['leftbuttondown' as const] };
    win.webContents.sendInputEvent({ type: 'mouseDown', ...at(0), ...held, clickCount: 1 });
    for (let i = 1; i <= 5; i++) {
      win.webContents.sendInputEvent({ type: 'mouseMove', ...at(i / 5), ...held });
      await pause(40);
    }
    await before?.();
    win.webContents.sendInputEvent({ type: 'mouseUp', ...at(1), button: 'left', clickCount: 1 });
    await pause(700);
  };

  win.setContentSize(1440, 900);
  for (const [path, text] of Object.entries(ARCHITECTURE_FILES)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  await commitExample(js, project, 'arquitetura', 'arquitetura: exemplo');
  await js(`document.querySelectorAll('.trilho .passo')[3].click()`);
  await revisit();
  const mmd = readFileSync(join(dir, MMD), 'utf8');
  const commits = (await git.log()).length;
  const versions = (await git.log('arquitetura')).length;
  const first = await screen();
  await shot('antes');

  // A caixa de cima sobe: ali não há nada, qualquer que seja a direção do desenho.
  const id = first.loja.y <= first.painel.y ? 'loja' : 'painel';
  const up = { x: 0, y: -90 };
  await drag(first[id], up);
  await until(() => !!(stored().LR[id] ?? stored().TB[id]));
  const moved = await screen();
  const saved = stored();
  const direction = saved.LR[id] ? 'LR' : 'TB';
  const at = saved[direction][id]!;
  report['arrasto'] = { antes: first[id], depois: moved[id], guardado: at, zoom: moved.zoom };
  checks['arrasta'] = moved[id].x === at.x && at.y < first[id].y - 40 && moved.arrange && moved.announce.includes('mudou de lugar');
  checks['mmdIntacto'] = readFileSync(join(dir, MMD), 'utf8') === mmd;
  checks['semCommitPorArraste'] = (await git.log()).length === commits;
  await shot('depois');

  await revisit();
  await until(async () => (await git.log()).length > commits && !(await git.hasChanges([FILE])));
  checks['commitAoSair'] = (await git.log()).length === commits + 1 && !(await git.hasChanges([FILE]));
  checks['arquiteturaSemVersaoNova'] = (await git.log('arquitetura')).length === versions;

  // Reabrir de verdade: a tela recarrega e o projeto é aberto outra vez.
  const loaded = new Promise<void>((resolve) => win.webContents.once('did-finish-load', () => resolve()));
  win.webContents.reload();
  await loaded;
  await js(`(async () => {
    const waitFor = ${waitForInRenderer};
    (await waitFor('app-sidebar .projeto')).click();
    await waitFor('.trilho .passo');
    await new Promise((r) => setTimeout(r, 500));
    document.querySelectorAll('.trilho .passo')[3].click();
    ${WHOLE};
    await waitFor('[data-node="loja"]');
  })()`);
  await pause(600);
  const reopened = await screen();
  checks['posicaoNoProjetoReaberto'] = reopened[id].x === moved[id].x && reopened[id].y === moved[id].y && reopened.arrange;

  // Soltar em cima de outra caixa volta; Esc no meio do arraste cancela.
  const other = id === 'loja' ? 'painel' : 'loja';
  const onto = { x: reopened[other].centerX - reopened[id].centerX, y: reopened[other].centerY - reopened[id].centerY };
  await drag(reopened[id], onto, () => shot('sem-lugar'));
  const refused = await screen();
  checks['naoSobrepoe'] = refused[id].x === reopened[id].x && refused[id].y === reopened[id].y && refused.announce.includes('Não cabe');
  await drag(refused[id], { x: 0, y: -40 }, async () => {
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    await pause(100);
  });
  const cancelled = await screen();
  checks['escCancela'] = cancelled[id].x === reopened[id].x && JSON.stringify(stored()) === JSON.stringify(saved);

  await js(`(() => {
    const node = document.querySelector('[data-node="${id}"]');
    node.focus();
    node.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true, cancelable: true }));
  })()`);
  await until(() => stored()[direction][id]!.x !== at.x);
  const keyed = stored()[direction][id]!;
  checks['teclado'] = keyed.x > at.x && keyed.y === at.y && (await screen()).announce.includes('para a direita');

  // O arquiteto tira o ERP e cria o relatório: quem ficou continua onde a pessoa pôs.
  const next = mmd
    .replace('  erp["ERP da matriz"]:::external\n', '  relatorio["Relatórios"]:::service\n')
    .replace('api -->|"sincroniza à noite"| erp', 'api -->|"alimenta"| relatorio');
  writeFileSync(join(dir, MMD), next);
  await git.commitAll('arquitetura: troca o ERP por relatórios');
  await revisit();
  const updated = await screen();
  report['novaVersao'] = { depois: updated[id], guardado: keyed, nos: updated.nodes };
  checks['sobreviveNovaVersao'] =
    next !== mmd && updated.nodes === first.nodes && updated[id].x === keyed.x && updated[id].y === moved[id].y && stored()[direction][id]!.x === keyed.x;
  await shot('nova-versao');

  await js(`document.querySelector('[data-testid="diagram-arrange"]').click()`);
  await until(() => !Object.keys(stored().LR).length && !Object.keys(stored().TB).length);
  const arranged = await screen();
  const emptied = stored();
  checks['arruma'] =
    !arranged.arrange && !Object.keys(emptied.LR).length && !Object.keys(emptied.TB).length && arranged[id].y !== keyed.y;
}
