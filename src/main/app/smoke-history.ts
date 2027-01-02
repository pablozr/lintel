import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { BrowserWindow } from 'electron';
import type { Services } from './container';
import { line, meeting } from './smoke-fixture';
import { smokeUi } from './smoke-ui';

const LONG =
  'requisitos: junta os pedidos de exportação em um só, separa o que é da primeira entrega do que fica para depois e corrige a origem de três regras que apontavam para a reunião errada';

const RULES = [
  'O cliente consulta os pedidos dos últimos doze meses, com filtro por situação e por data.',
  'O portal mostra a nota fiscal e o boleto de cada pedido.',
  'O vendedor aprova o desconto acima de dez por cento antes de o pedido seguir.',
  'O cliente recebe um aviso por e-mail quando a entrega muda de data.',
  'A equipe financeira exporta os títulos em aberto numa planilha.',
  'O cliente abre um chamado a partir do pedido, sem digitar o número de novo.',
];

const requirements = (rules: readonly string[]) =>
  `# Requisitos do portal\n\n## Regras\n\n${rules.map((rule, i) => `- **RF-${String(i + 1).padStart(2, '0')}** ${rule}`).join('\n')}\n\n## Fora do escopo\n\n- Aplicativo para celular.\n`;

/** As doze versões dos requisitos: mensagem, conteúdo e quem aprovou. `null` muda só um arquivo de apoio. */
const VERSIONS: { message: string; text: string | null; by?: string }[] = [
  { message: 'requisitos: requisitos via claude', text: requirements(RULES.slice(0, 3)) },
  { message: 'requisitos: inclui o aviso de entrega', text: requirements(RULES.slice(0, 4)) },
  { message: 'requisitos: inclui a exportação do financeiro', text: requirements(RULES.slice(0, 5)), by: 'Helena Prado' },
  { message: 'requisitos: guarda as perguntas da reunião 2026-12-17-1430', text: null },
  { message: LONG, text: requirements([RULES[0]!, RULES[1]!, RULES[4]!]) },
  { message: 'requisitos: volta para a versão 3f2a91c', text: requirements(RULES.slice(0, 5)) },
  { message: 'projeto: alterações feitas fora do Lintel', text: requirements([...RULES.slice(0, 4), 'O financeiro exporta os títulos.']) },
  { message: 'requisitos: inclui o chamado a partir do pedido', text: requirements(RULES) },
  {
    message: 'requisitos: detalha cada regra por perfil',
    text: requirements(Array.from({ length: 60 }, (_, i) => `${RULES[i % RULES.length]} Vale para o perfil ${i + 1}.`)),
  },
  { message: 'requisitos: volta ao texto curto', text: requirements(RULES) },
  { message: 'requisitos: muda o prazo da consulta', text: requirements([RULES[0]!.replace('doze', 'dezoito'), ...RULES.slice(1)]), by: 'Helena Prado' },
  {
    message: 'requisitos: muda o desconto e tira o chamado',
    text: requirements([RULES[0]!.replace('doze', 'dezoito'), RULES[1]!, RULES[2]!.replace('dez por cento', 'quinze por cento'), ...RULES.slice(3, 5), 'O cliente baixa o contrato assinado.']),
  },
];

/** Um documento com o que a IA costuma escrever, e a versão seguinte: troca palavra, só a ênfase, só o destino de um link e uma tarefa. */
const FORMATTED = `Visão do portal
===============

O portal é **para o cliente** e segue o [contrato](https://exemplo.com.br/v1), não o [site antigo](http://antigo.exemplo.com.br/pedidos).
O prazo é de **24 horas**, ~~sem aviso~~ com o campo \`prazo\` visível.

Regras de acesso
----------------

- **RF-01** O cliente entra com **o código \`CNPJ\` e a [senha](https://exemplo.com.br/senha)**.
- [ ] Conferir o texto do aviso.

> Helena: o aviso é por e-mail.
>
> > Rui: e quem não tem e-mail?
> > - Liga para a central.

| Campo | Regra |
|-------|-------|
| prazo | em **horas** |
| multa | em reais |

![Tela de entrada](https://exemplo.com.br/tela.png)
`;
const REFORMATTED = [
  ['**para o cliente**', 'para o cliente'],
  ['exemplo.com.br/v1', 'exemplo.com.br/v2'],
  ['24 horas', '48 horas'],
  ['- [ ]', '- [x]'],
  ['| multa | em reais |', '| multa | em **reais** por dia |\n| juros | ao mês |'],
].reduce((text, [from, to]) => text.replace(from!, to!), FORMATTED);

/** As abas Histórico e Fontes em todos os estados, com o git de verdade e o processo principal recusando, falhando e demorando. */
export async function historyThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  project: { id: string; dir: string },
  services: Services,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click, has, text } = smokeUi(win, js, waitForInRenderer);
  const write = (path: string, content: string) => {
    const file = join(project.dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  };
  const git = (args: string[], date: Date) =>
    execFileSync('git', args, { cwd: project.dir, env: { ...process.env, GIT_AUTHOR_DATE: date.toISOString(), GIT_COMMITTER_DATE: date.toISOString() } });
  const commit = (message: string, date: Date) => {
    git(['add', '-A'], date);
    git(['commit', '-q', '-m', message], date);
  };
  const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000);
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  /** Trocar de etapa fecha o painel: cada troca o abre de novo na aba pedida. */
  const stage = async (n: number, tab: 'historico' | 'fontes') => {
    await click(`.trilho .passo:nth-of-type(${n})`);
    await js(`(${waitForInRenderer})('.trilho .passo:nth-of-type(${n})[aria-current]').then(() => true)`);
    await click('[data-testid="toggle-conversation"][aria-pressed="false"]');
    await click(`#aba-${tab}`);
    await pause(900);
  };
  /** Conta na hora, também o que não tem texto, como o marco: `has` só acha elemento com texto. */
  const count = (selector: string) => js<number>(`document.querySelectorAll('app-history-tab ${selector}').length`);
  const version = (n: number) => `[data-testid="stage-version"]:nth-of-type(${n})`;
  const openVersion = async (n: number) => {
    await click(`${version(n)} [data-testid="version-diff"]:not(:disabled)`);
    await pause(700);
  };
  const reload = async () => {
    await stage(2, 'historico');
    await stage(3, 'historico');
  };
  const noSideScroll = (selector: string) =>
    js<boolean>(`(() => { const el = document.querySelector('${selector}'); return el.scrollWidth <= el.clientWidth; })()`);

  const ids = ['2026-11-28-0900', '2026-12-03-1400', '2026-12-10-1000', '2026-12-17-1430', '2026-12-17-1430-2', '2026-12-29-1615'];
  for (const id of ids)
    for (const [path, content] of Object.entries(meeting(id, [line(0, 'Bom dia, pessoal.'), line(5000, 'O portal mostra a nota fiscal.')]))) write(path, content);
  commit('reunioes: grava as reuniões', ago(400));
  write('ata/2026-12-17-1430.md', '# Ata\n\n## Decisões\n\n- O portal mostra a nota fiscal e o boleto. `00:05`\n');
  write('ata/2026-12-10-1000.md', '# Ata da semana anterior\n\n- Ficou para depois o aplicativo.\n');
  commit('ata: ata via claude', ago(390));
  git(['tag', '-a', 'ata-aprovado-v1', '-m', 'Aprovado por Helena Prado'], ago(389));

  win.setContentSize(1440, 900);
  await stage(2, 'historico');
  checks['painelNaTela'] = await js<boolean>(`document.querySelector('#painel-historico').offsetParent !== null`);
  await shot('historico-uma-versao');
  await stage(4, 'historico');
  await shot('historico-vazio');

  let approvals = 0;
  VERSIONS.forEach((v, i) => {
    const date = ago((VERSIONS.length - i) * 30 - 29);
    write(v.text === null ? 'requisitos/perguntas.json' : 'requisitos/requisitos.md', v.text ?? '{"perguntas":[]}\n');
    commit(v.message, date);
    if (v.by) git(['tag', '-a', `requisitos-aprovado-v${++approvals}`, '-m', `Aprovado por ${v.by}`], new Date(date.getTime() + 3_600_000));
  });
  await reload();
  await shot('historico-doze-versoes');
  // A criação do projeto também é uma versão da etapa.
  checks['versoesNaLista'] = (await js<number>(`document.querySelectorAll('[data-testid="stage-version"]').length`)) === VERSIONS.length + 1;
  report['lista'] = await text('app-history-tab ol');

  await openVersion(1);
  await shot('historico-aberta-atual');
  await openVersion(2);
  await shot('historico-aberta-aprovada', version(2));
  await openVersion(4);
  await js(`document.querySelector('${version(4)}').scrollIntoView({ block: 'start' })`);
  await shot('historico-comparacao-grande');
  await openVersion(8);
  await shot('historico-mensagem-longa', version(8));
  await openVersion(9);
  await shot('historico-sem-texto', version(9));
  checks['semRolagemX'] = await noSideScroll('#painel-historico');

  const store = services.projects.store;
  const diff = store.diff.bind(store);
  store.diff = async (...args) => {
    await pause(2500);
    return diff(...args);
  };
  await click(`${version(2)} [data-testid="version-diff"]`);
  await pause(400);
  await shot('historico-lendo', version(2));
  await pause(2600);
  store.diff = () => Promise.reject(new Error('Não deu para ler o histórico deste projeto.'));
  await click(`${version(3)} [data-testid="version-diff"]`);
  await pause(500);
  await shot('historico-erro');
  store.diff = diff;

  const { agentActive } = services.projects;
  services.projects.agentActive = () => true;
  await openVersion(2);
  await click('[data-testid="version-restore"]:not(:disabled)');
  checks['recusaNoLugar'] = await has('[data-testid="restore-refused"]');
  await shot('historico-recusa', version(2));
  services.projects.agentActive = agentActive;
  win.webContents.setZoomFactor(2);
  await pause(400);
  await shot('historico-zoom', version(2));
  checks['zoomSemRolagemX'] = await noSideScroll('#painel-historico');
  win.webContents.setZoomFactor(1);
  win.setContentSize(1100, 700);
  await pause(400);
  await shot('historico-1100', version(2));

  win.setContentSize(1440, 900);
  await click('[data-testid="version-restore"]:not(:disabled)');
  await js(`(${waitForInRenderer})('${version(VERSIONS.length + 2)}').then(() => true)`);
  await pause(900);
  checks['focoVoltou'] = await js<boolean>(`document.activeElement?.matches('app-history-tab .linha') ?? false`);
  git(['tag', '-a', 'requisitos-aprovado-v3', '-m', 'Aprovado por Helena Prado'], new Date());
  await reload();
  checks['aprovacaoVale'] = (await has(`${version(1)} [data-testid="version-approval"].vale`)) && (await count('.marco.vale')) === 1 && (await count('[data-testid="version-outdated"]')) === 0;
  await shot('historico-atual-aprovada');

  // As Fontes: uma, duas e três, com várias reuniões, sem nenhuma lida ainda e com falha.
  await click('#aba-fontes');
  await pause(900);
  await shot('fontes-duas');
  await stage(2, 'fontes');
  await shot('fontes-uma');
  await stage(5, 'fontes');
  await shot('fontes-tres-sem-documento');
  await stage(4, 'fontes');
  await shot('fontes-tres-requisitos');
  win.setContentSize(1100, 700);
  await pause(400);
  await shot('fontes-1100');
  win.webContents.setZoomFactor(2);
  await pause(400);
  await shot('fontes-zoom');
  checks['fontesSemRolagemX'] = await noSideScroll('#painel-fontes');
  checks['rotulosInteiros'] = await js<boolean>(`[...document.querySelectorAll('#painel-fontes .seg button')].every((b) => b.scrollWidth <= b.clientWidth)`);
  win.webContents.setZoomFactor(1);
  win.setContentSize(1440, 900);
  const history = store.history.bind(store);
  store.history = async (...args) => {
    await pause(2500);
    return history(...args);
  };
  await click('#painel-fontes .seg button:nth-of-type(2)');
  await pause(700);
  await shot('fontes-lendo');
  await pause(2600);
  await shot('fontes-ata-dois-arquivos');
  store.history = () => Promise.reject(new Error('Não deu para ler o histórico deste projeto.'));
  await click('#painel-fontes .seg button:nth-of-type(3)');
  await pause(500);
  await shot('fontes-falha');
  store.history = history;
  await click('[data-testid="source-retry"]');
  await click('#painel-fontes .seg button:nth-of-type(1)');
  checks['reunioes'] = await has('#painel-fontes [data-testid="source-meeting"]');
  await shot('fontes-reunioes');

  // A ata muda depois da aprovação: os requisitos ficam na mesma versão, mas a aprovação não vale mais.
  write('ata/2026-12-17-1430.md', '# Ata\n\n## Decisões\n\n- O portal mostra só a nota fiscal. `00:05`\n');
  commit('ata: muda a decisão', new Date());
  await reload();
  checks['aprovacaoNaoVale'] = (await has(`${version(1)} [data-testid="version-outdated"]`)) && (await count('.vale')) === 0;
  await shot('historico-aprovada-desatualizada');

  // O documento e a comparação se leem formatados, e a mudança só de sintaxe ou de destino continua à vista.
  write('requisitos/requisitos.md', FORMATTED);
  commit('requisitos: escreve a visão', new Date());
  write('requisitos/requisitos.md', REFORMATTED);
  commit('requisitos: muda o prazo e o contrato', new Date());
  await reload();
  await shot('documento-formatado');
  report['documento'] = await text('app-markdown-view');
  checks['documentoSemSintaxe'] = await js<boolean>(`!/\\*\\*|~~|===|!\\[|> /.test(document.querySelector('app-markdown-view').textContent)`);
  checks['semImagem'] = await js<boolean>(`!document.querySelector('app-markdown-view img')`);
  await openVersion(1);
  await js(`document.querySelector('${version(1)}').scrollIntoView({ block: 'start' })`);
  await shot('comparacao-formatada');
  report['comparacao'] = await text(`${version(1)} app-version-diff`);
}
