import { smokeUi } from './smoke-ui';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type BrowserWindow, dialog, nativeTheme } from 'electron';
import { GitRepo } from '../platform/git';

const MEETING = '2026-01-05-1000';
/** Mais turnos do que cabem num lote de desenho. */
const LONG_MEETING = '2026-01-04-1000';
const LONG_TURNS = 320;
const LINES = [
  { speaker: 'sistema:0', text: 'Bom dia, pessoal. Hoje a gente fecha o escopo do portal.' },
  { speaker: 'sistema:0', text: 'A nota fiscal vem do çape, e o boleto vem do banco.' },
  { speaker: 'sistema:0', text: 'Eu preciso disso pronto até março.' },
  { speaker: 'sistema:1', text: 'Combinado, a gente começa pela nota fiscal.' },
];
const WRONG = LINES[1]!.text;
const RIGHT = 'A nota fiscal vem do SAP, e o boleto vem do banco.';

/** A Reunião larga e a de uma coluna (janela estreita com a conversa aberta), nos dois temas. Só fotografa. */
async function captureLayouts(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  shot: (name: string) => Promise<void>,
  click: (selector: string) => Promise<unknown>,
): Promise<void> {
  if (!process.env['LINTEL_SMOKE_SCREENSHOT']) return;
  const [width, height] = win.getContentSize() as [number, number];
  const chosen = nativeTheme.themeSource;
  for (const theme of ['light', 'dark'] as const) {
    nativeTheme.themeSource = theme;
    for (const [w, h] of [[1440, 900], [1100, 700]] as const) {
      win.setContentSize(w, h);
      await shot(`reuniao-${w}-${theme}`);
    }
    await click('[data-testid="toggle-conversation"]');
    await shot(`reuniao-estreita-lendo-${theme}`);
    await click('[data-testid="transcript-back"]');
    await shot(`reuniao-estreita-lista-${theme}`);
    await click('[data-testid="open-transcript"]');
    await click('[data-testid="toggle-conversation"]');
    await js(`new Promise((r) => setTimeout(r, 300))`);
  }
  nativeTheme.themeSource = chosen;
  win.setContentSize(width, height);
}

/** Conserta uma palavra e troca o falante pela tela, vê a ata aprovada ficar desatualizada e volta ao original (ADR-0034). */
export async function correctionThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  project: { id: string; dir: string },
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click } = smokeUi(win, js, waitForInRenderer);
  const set = (selector: string, value: string, event: string) =>
    js(`(${waitForInRenderer})('${selector}').then((el) => { el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('${event}')); })`);
  const until = (condition: string) =>
    js<boolean>(`(async () => {
      for (let i = 0; i < 100; i++) { if (${condition}) return true; await new Promise((r) => setTimeout(r, 100)); }
      return false;
    })()`);
  // Cada correção é um commit, e o app espera o git por até 30 s: dar 10 s à tela reprovava o passo numa
  // máquina ocupada. O salvamento acabou quando "Trocar palavra" destrava, ou quando a falha aparece.
  const saveDone = () =>
    js(`(async () => {
      for (let i = 0; i < 350; i++) {
        await new Promise((r) => setTimeout(r, 100));
        if (document.querySelector('[data-testid="replace-open"]:not(:disabled)')) return;
        if (document.querySelector('[role="alert"]') && !document.querySelector('[data-testid="line-save"]')?.textContent.includes('Salvando…')) return;
      }
    })()`);
  const step = (n: number) => js(`document.querySelectorAll('.trilho .passo')[${n}].click()`);
  const edit = (line: number) => js(`document.querySelectorAll('[data-testid="line-edit"]')[${line}].click()`);
  const file = (name: string) => readFileSync(join(project.dir, 'reunioes', MEETING, name), 'utf8');

  seed(project.dir);
  const git = new GitRepo(project.dir);
  await git.commitAll('reunioes: exemplo');
  writeFileSync(join(project.dir, 'ata', 'ata.md'), `# Ata\n\nA nota fiscal vem do çape [00:06].\n`);
  await git.commitAll('ata: exemplo');
  await js(`window.api.projects.approve(${JSON.stringify(project.id)}, 'ata', 'Marina')`);
  await step(2);
  await js(`(${waitForInRenderer})('.trilho .passo:nth-of-type(3)[aria-current]', 10000)`);
  await step(0);

  await click('[data-testid="open-transcript"]');
  await js(`(${waitForInRenderer})('[data-testid="transcript-line"]')`);
  // Turno que fica com content-visibility some do leitor de tela ligado depois de o app abrir.
  checks['falasNoLeitorDeTela'] = await until(`[...document.querySelectorAll('.turno')].every((e) => getComputedStyle(e).contentVisibility === 'visible')`);
  await shot('corrigir-antes');
  await captureLayouts(win, js, shot, click);
  // O lápis só aparece com o ponteiro na fala.
  const hover = async (line: number) => {
    const at = await js<{ x: number; y: number }>(`(() => { const r = document.querySelectorAll('[data-testid="transcript-line"]')[${line}].getClientRects()[0]; return { x: Math.round(r.x + 40), y: Math.round(r.y + 8) }; })()`);
    win.webContents.sendInputEvent({ type: 'mouseMove', ...at });
    return until(`getComputedStyle(document.querySelectorAll('[data-testid="line-edit"]')[${line}]).opacity === '1'`);
  };
  const single = await hover(3);
  await shot('corrigir-lapis-uma-linha');
  checks['lapisNoPonteiro'] = (await hover(1)) && single;
  await shot('corrigir-lapis');
  // Ele começa onde o texto acaba: nem em cima do ponto final, nem longe dele.
  const gaps = await js<number[]>(`[...document.querySelectorAll('[data-testid="transcript-line"]')].map((line, i) => {
    const text = document.createRange();
    text.selectNodeContents(line);
    return document.querySelectorAll('[data-testid="line-edit"]')[i].getBoundingClientRect().left - [...text.getClientRects()].at(-1).right;
  })`);
  report['vaoDoLapis'] = gaps;
  checks['lapisNaoCobreAFala'] = gaps.length === LINES.length && gaps.every((gap) => gap >= -0.5 && gap <= 4);

  await edit(1);
  await set('[data-testid="line-text"]', RIGHT, 'input');
  await shot('corrigir-editor');
  // Sair da reunião com a correção aberta pergunta antes, e cancelar a mantém como estava.
  checks['voltarAVista'] = await js<boolean>(`document.querySelector('[data-testid="transcript-back"]').checkVisibility()`);
  await click('[data-testid="transcript-back"]');
  const asked = await until(`!!document.querySelector('[data-testid="confirm-dialog"][open]')`);
  await shot('corrigir-descartar');
  await click('[data-testid="confirm-no"]');
  checks['avisaAntesDePerder'] = asked && (await until(`document.querySelector('[data-testid="line-text"]')?.value === ${JSON.stringify(RIGHT)} && !document.querySelector('[data-testid="confirm-dialog"][open]')`));
  // O lápis de outra fala trocaria o editor: a mesma pergunta, e o "não" devolve o foco ao que se digitava.
  await edit(2);
  const askedPencil = await until(`!!document.querySelector('[data-testid="confirm-dialog"][open]')`);
  await click('[data-testid="confirm-no"]');
  checks['avisaAoTrocarDeFala'] = askedPencil && (await until(`document.activeElement?.dataset.testid === 'line-text' && document.activeElement.value === ${JSON.stringify(RIGHT)}`));
  // Trocar de etapa também desmonta o editor: a mesma pergunta.
  await step(1);
  const askedStage = await until(`!!document.querySelector('[data-testid="confirm-dialog"][open]')`);
  await click('[data-testid="confirm-no"]');
  checks['avisaAoTrocarDeEtapa'] = askedStage && (await until(`document.querySelector('[data-testid="line-text"]')?.value === ${JSON.stringify(RIGHT)} && !document.querySelector('[data-testid="confirm-dialog"][open]')`));
  // O salvamento é rápido demais para olhar depois: anota se o editor chegou a ficar travado.
  await js(`window.__travou = false; new MutationObserver(() => {
    const save = document.querySelector('[data-testid="line-save"]');
    if (save?.textContent.includes('Salvando…') && document.querySelector('[data-testid="line-text"]').readOnly && document.querySelector('[data-testid="line-speaker"]').disabled) window.__travou = true;
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })`);
  await click('[data-testid="line-save"]');
  await saveDone();
  checks['textoNaTela'] = await until(`document.querySelectorAll('[data-testid="transcript-line"]')[1].textContent.includes('SAP')`);
  await until(`!document.querySelector('[data-testid="line-editor"]')`);
  checks['travaEnquantoSalva'] = await js<boolean>(`window.__travou`);
  await edit(2);
  await set('[data-testid="line-speaker"]', 'sistema:1', 'change');
  await click('[data-testid="line-save"]');
  await saveDone();
  checks['falanteNaTela'] = await until(`document.querySelectorAll('.turno').length === 2 && document.querySelectorAll('.turno')[1].textContent.includes('março')`);
  // Já falhou uma vez sem dizer por quê: guarda o que a tela mostrava.
  if (!checks['falanteNaTela'])
    report['falanteNaTelaFalhou'] = await js(`({
      avisos: [...document.querySelectorAll('[role="alert"]')].map((el) => el.textContent.trim()),
      editor: document.querySelector('[data-testid="line-editor"]')?.textContent.trim() ?? null,
      pergunta: document.querySelector('[data-testid="confirm-dialog"][open]')?.textContent.trim() ?? null,
      turnos: [...document.querySelectorAll('.turno')].map((el) => el.textContent.trim()),
    })`);
  await shot('corrigir-depois');
  // O lápis aberto sem mudar nada não segura ninguém.
  await until(`!document.querySelector('[data-testid="line-editor"]')`);
  await edit(0);
  await step(1);
  checks['lapisSemMudarNaoPergunta'] = await until(`!!document.querySelector('[data-testid="artifact-doc"]') && !document.querySelector('[data-testid="confirm-dialog"][open]')`);
  await step(0);
  await js(`(${waitForInRenderer})('[data-testid="transcript-line"]')`);

  const saved = file('transcricao.json');
  checks['transcricaoCorrigida'] = saved.includes(RIGHT) && !saved.includes(WRONG) && file('transcricao.md').includes(RIGHT);
  checks['originalGuardado'] = file('correcoes.json').includes(WRONG);
  checks['tempoIgual'] = (JSON.parse(saved) as { segmentos: { inicioMs: number }[] }).segmentos.map((s) => s.inicioMs).join() === '0,6000,12000,18000';
  const log = await git.log();
  report['commit'] = log[0]?.message;
  checks['commit'] = log[0]?.message === `reunioes: corrige a transcrição de ${MEETING}`;

  await step(1);
  checks['ataDesatualizada'] = await until(`document.querySelector('[data-testid="approval"]')?.textContent.includes('Uma etapa anterior mudou')`);
  await shot('corrigir-ata');
  // Ver uma fonte não tira o documento da etapa da tela.
  await click('[data-testid="toggle-conversation"]');
  await click('#aba-fontes');
  const consulting = await until(`!!document.querySelector('#painel-fontes [data-testid="source-meeting"]')`);
  checks['voltaAoDocumento'] = consulting && (await until(`!!document.querySelector('[data-testid="artifact-doc"]')`));
  await click('#painel-fontes [data-testid="source-meeting"]');
  checks['fonteSoLeitura'] =
    (await until(`!!document.querySelector('#painel-fontes [data-testid="transcript-line"]')`)) &&
    !(await js(`!!document.querySelector('#painel-fontes :is([data-testid="replace-open"], [data-testid="line-edit"], [data-testid="speaker-names"], .falante-btn)')`));
  await click('[data-testid="panel-close"]');

  await step(0);
  // A reunião continua aberta na etapa.
  await js(`(${waitForInRenderer})('[data-testid="transcript-line"]')`);
  await edit(1);
  await click('[data-testid="line-restore"]');
  await saveDone();
  checks['voltouAoOriginal'] = await until(`document.querySelectorAll('[data-testid="transcript-line"]')[1].textContent.includes('çape')`);
  checks['soFicouUmaCorrecao'] = (JSON.parse(file('correcoes.json')) as { correcoes: unknown[] }).correcoes.length === 1;

  // Corrigir uma palavra numa fala oferece a mesma troca na outra que a tem.
  const texts = () => (JSON.parse(file('transcricao.json')) as { segmentos: { texto: string }[] }).segmentos.map((s) => s.texto);
  const confirmLabel = (label: string) => until(`document.querySelector('[data-testid="replace-confirm"]')?.textContent.includes('${label}')`);
  await edit(3);
  await set('[data-testid="line-text"]', 'Combinado, a gente começa pela NF.', 'input');
  // "nota fiscal." virou "NF.": a oferta é da expressão, sem o ponto.
  await click('[data-testid="line-save"]');
  await saveDone();
  checks['ofereceTrocarNasOutras'] = await until(`document.querySelector('[data-testid="replace-offer"]')?.textContent.includes('em mais 1 fala')`);
  await shot('corrigir-oferta');
  await click('[data-testid="replace-offer-open"]');
  checks['ofertaNaoTrocaSozinha'] = (await confirmLabel('em 1 fala')) && texts()[1] === WRONG;
  await click('[data-testid="replace-confirm"]');
  await saveDone();
  checks['trocouPelaOferta'] = await until(`!document.querySelector('[data-testid="replace-dialog"]') && document.querySelectorAll('[data-testid="transcript-line"]')[1].textContent.includes('A NF vem')`);

  // Pela ação do painel: a prévia mostra cada fala, e dá para desmarcar.
  const commits = (await git.log()).length;
  await click('[data-testid="replace-open"]');
  await set('[data-testid="replace-term"]', 'nf', 'input');
  await set('[data-testid="replace-with"]', 'nota', 'input');
  const both = await confirmLabel('em 2 falas');
  await js(`document.querySelector('[data-testid="replace-item"] input').click()`);
  checks['desmarcaUmaFala'] = both && (await confirmLabel('em 1 fala'));
  await js(`document.querySelector('[data-testid="replace-item"] input').click()`);
  await confirmLabel('em 2 falas');
  await shot('corrigir-todas');
  // Cancelar logo depois de confirmar, com a gravação no ar: a caixa fecha, o foco fica no painel e a troca chega igual.
  await js(`(() => { document.querySelector('[data-testid="replace-confirm"]').click(); document.querySelector('[data-testid="replace-cancel"]').click(); })()`);
  checks['fechaSalvando'] = await until(`!document.querySelector('[data-testid="replace-dialog"]') && document.activeElement?.dataset.testid === 'transcript-back'`);
  await saveDone();
  await until(`document.querySelectorAll('[data-testid="transcript-line"]')[3].textContent.includes('pela nota.')`);
  checks['trocouEmTodas'] = texts()[1] === 'A nota vem do çape, e o boleto vem do banco.' && texts()[3] === 'Combinado, a gente começa pela nota.';
  checks['umCommitPeloLote'] = (await git.log()).length === commits + 1;
  await closeWithEdit(win, js, until, edit, set, checks);
  await longMeeting(win, js, until, click, shot, checks);
}

/** Fechar a janela de verdade com uma fala mudada: a pergunta é a nativa, e "Voltar" deixa tudo como estava. */
async function closeWithEdit(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  until: (condition: string) => Promise<boolean>,
  edit: (line: number) => Promise<unknown>,
  set: (selector: string, value: string, event: string) => Promise<unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const typed = 'texto por salvar';
  const asked: string[] = [];
  /** Tenta fechar e diz se a janela perguntou. Sem pergunta ela fecharia: quem a segura é o smoke. */
  const guarded = async () => {
    await js(`new Promise((r) => setTimeout(r, 300))`);
    asked.length = 0;
    const original = dialog.showMessageBox;
    dialog.showMessageBox = (async (...args: unknown[]) => {
      asked.push((args.at(-1) as { message: string }).message);
      return { response: 0, checkboxChecked: false };
    }) as typeof dialog.showMessageBox;
    const hold = (event: Electron.Event) => event.preventDefault();
    win.on('close', hold);
    try {
      win.close();
      await js(`new Promise((r) => setTimeout(r, 300))`);
    } finally {
      win.off('close', hold);
      dialog.showMessageBox = original;
    }
    return asked.join() === 'Descartar o que você está editando?';
  };
  await until(`!document.querySelector('[data-testid="replace-dialog"]') && !document.querySelector('[data-testid="line-edit"]').disabled`);
  // "Trocar palavra" só segura a janela com algo digitado. O aviso vem da caixa de verdade.
  await js(`document.querySelector('[data-testid="replace-open"]').click()`);
  await until(`!!document.querySelector('[data-testid="replace-dialog"][open]')`);
  const empty = await guarded();
  await set('[data-testid="replace-term"]', 'nota', 'input');
  const filled = await guarded();
  await js(`document.querySelector('[data-testid="replace-cancel"]').click()`);
  checks['trocaVaziaNaoSegura'] = !empty && filled && !(await guarded());
  await edit(0);
  await set('[data-testid="line-text"]', typed, 'input');
  checks['fecharPerguntaPelaEdicao'] =
    (await guarded()) && (await js<string>(`document.querySelector('[data-testid="line-text"]')?.value`)) === typed;
  await js(`document.querySelector('[data-testid="line-editor"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
  await until(`!document.querySelector('[data-testid="line-editor"]')`);
}

/** A primeira pintura de uma reunião longa adia os turnos de baixo, e logo depois não sobra nenhum adiado. */
async function longMeeting(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  until: (condition: string) => Promise<boolean>,
  click: (selector: string) => Promise<unknown>,
  shot: (name: string) => Promise<void>,
  checks: Record<string, boolean>,
): Promise<void> {
  await click('[data-testid="transcript-back"]');
  await until(`document.querySelectorAll('[data-testid="open-transcript"]').length === 2`);
  await js(`window.__adiados = 0; new MutationObserver(() => {
    window.__adiados = Math.max(window.__adiados, document.querySelectorAll('.turno.adiado').length);
  }).observe(document.body, { subtree: true, childList: true })`);
  await js(`document.querySelectorAll('[data-testid="open-transcript"]')[1].click()`);
  const drawn = await until(`document.querySelectorAll('.turno').length === ${LONG_TURNS} && !document.querySelector('.turno.adiado')`);
  checks['reuniaoLongaEmLotes'] = drawn && (await js<number>(`window.__adiados`)) === LONG_TURNS;
  for (const [w, h] of [[1440, 900], [1100, 700]] as const) {
    if (process.env['LINTEL_SMOKE_SCREENSHOT']) win.setContentSize(w, h);
    await shot(`reuniao-longa-${w}`);
  }
}

function seed(dir: string): void {
  seedMeeting(dir, MEETING, LINES);
  seedMeeting(dir, LONG_MEETING, Array.from({ length: LONG_TURNS }, (_, i) => LINES[i % 2 ? 3 : (i / 2) % 3]!));
}

export function seedMeeting(dir: string, id: string, lines: typeof LINES): void {
  const folder = join(dir, 'reunioes', id);
  mkdirSync(folder, { recursive: true });
  mkdirSync(join(dir, 'ata'), { recursive: true });
  writeFileSync(
    join(folder, 'meta.yaml'),
    `id: ${id}\nmode: online\nheadphones: true\nmicLabel: Microfone\nstartedAt: ${id.slice(0, 10)}T10:00:00\nendedAt: ${id.slice(0, 10)}T10:${String(Math.floor((lines.length * 6) / 60)).padStart(2, '0')}:${String((lines.length * 6) % 60).padStart(2, '0')}\ndurationSec: ${lines.length * 6}\ninterrupted: false\n`,
  );
  const segmentos = lines.map(({ speaker, text }, i) => {
    const words = text.split(' ');
    const at = (n: number) => i * 6_000 + Math.round((n * 5_000) / words.length);
    return {
      inicioMs: at(0),
      fimMs: at(words.length),
      falante: speaker,
      trilha: 'sistema',
      texto: text,
      palavras: words.map((texto, n) => ({ inicioMs: at(n), fimMs: at(n + 1), texto })),
    };
  });
  const falantes = { 'sistema:0': 'Ana', 'sistema:1': 'Bruno' };
  writeFileSync(join(folder, 'transcricao.json'), JSON.stringify({ versao: 2, modelo: 'smoke', falantes, segmentos }));
}
