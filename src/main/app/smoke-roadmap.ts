import { commitExample, line, meeting, SECONDS, silence } from './smoke-fixture';
import { smokeUi } from './smoke-ui';
import { cpSync, copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, nativeTheme, type BrowserWindow } from 'electron';
import { FsArtifactFiles, refreshStage } from '../modules/artifacts';
import { GitRepo } from '../platform/git';
import { ARCHITECTURE_FILES } from './smoke-architecture';

const MEETING = '2026-12-10-1400';
/** Mais de 1 MiB de áudio (32 s): o player precisa chegar além do primeiro pedaço lido. */

/** O exemplo da arquitetura, agora com as falas de onde os requisitos saíram. */
export const FILES: Record<string, string> = {
  ...ARCHITECTURE_FILES,
  'requisitos/requisitos.yaml': `projeto: Pedidos
funcionais:
  - id: RF-01
    texto: Quando o cliente confirmar o pedido, o sistema deve enviar um e-mail de confirmação.
    criterios: ["Dado um pedido confirmado, o cliente recebe o e-mail em até 1 minuto."]
    origem: { reuniao: ${MEETING}, t: "01:05", falante: Helena }
  - id: RF-02
    texto: O gerente deve aprovar os pedidos pendentes.
    criterios: [Um pedido pendente fica aprovado depois do gesto do gerente.]
    origem: { reuniao: ${MEETING}, t: "01:12", falante: Helena }
`,
  ...meeting(MEETING, [
    // A fala citada em 01:05 começa em 65,4 s, logo depois desta.
    line(60_000, 'Hoje ninguém avisa o cliente de nada.', 65_200),
    line(65_400, 'Quando o cliente confirma, ele tem que receber um e-mail.', 69_000),
    line(72_000, 'E o gerente aprova o que ficou pendente.', 76_000),
  ]),
};

/** O que as skills `adr` e `roadmap` escreveriam: duas ADRs e duas fases, com tarefas em paralelo. */
export const WRITTEN: Record<string, string> = {
  'adr/adrs.yaml': `modo: completo
adrs:
  - numero: "0001"
    titulo: Enviar os e-mails por uma fila no PostgreSQL
    estado: aceita
    data: 2026-12-22
    decisoes: [D-01]
    contexto: O serviço de e-mail pode demorar ou cair, e a venda não pode esperar por ele.
    decisao: A API grava o e-mail numa tabela de fila, na mesma transação do pedido. Um processo separado o envia.
    alternativas:
      - opcao: Enviar o e-mail dentro da requisição
        porque: A venda ficaria presa à resposta do serviço de e-mail.
    consequencias:
      - O e-mail pode sair alguns segundos depois da venda.
    regras:
      - { origem: src/api/, proibido: nodemailer, motivo: 'A API só grava na fila; quem envia é o processo separado.' }
  - numero: "0002"
    titulo: Guardar pedidos e aprovações no mesmo banco
    estado: proposta
    data: 2026-12-22
    decisoes: [D-02]
    contexto: A aprovação e o pedido mudam juntos.
    decisao: Um PostgreSQL só, com pedidos e aprovações.
    alternativas:
      - opcao: Um banco por assunto
        porque: Pediria coordenar duas gravações.
    consequencias:
      - Se o banco parar, tudo para.
`,
  'roadmap/roadmap.yaml': `projeto: Pedidos
modo: completo
resumo: Pedidos com aviso por e-mail e aprovação do gerente, num serviço só com PostgreSQL.
regras:
  - Todo acesso ao banco passa pela API.
fases:
  - numero: 1
    nome: Pedido confirmado por e-mail
    depende_de: []
    adrs: ["0001"]
    requisitos: [RF-01]
    objetivo: |
      O cliente confirma um pedido e recebe o e-mail.

      - O pedido fica na tabela \`pedidos\`.
      - O envio sai da fila, como na [decisão](../adr/0001-enviar-os-e-mails-por-uma-fila-no-postgresql.md).
    entra:
      - { id: T-01, tarefa: Criar as tabelas de pedidos e da fila de e-mails., depende_de: [] }
      - { id: T-02, tarefa: Montar a tela do pedido com dados de exemplo., depende_de: [] }
      - { id: T-03, tarefa: "Criar o processo que lê a fila e envia.", depende_de: [T-01] }
    fica_fora:
      - A aprovação do gerente, que é a fase 2.
    entregaveis:
      - A tela do pedido e o envio funcionando juntos.
    pronto_quando:
      - criterio: Um pedido confirmado gera um e-mail em até 1 minuto.
        verificar: Teste automático que confirma um pedido e lê a caixa de teste.
    notas: []
  - numero: 2
    nome: Aprovação do gerente
    depende_de: [1]
    adrs: ["0002"]
    requisitos: [RF-02]
    objetivo: O gerente vê os pedidos pendentes e aprova.
    entra:
      - { id: T-04, tarefa: Montar o painel com os pendentes., depende_de: [] }
    fica_fora:
      - Aprovação em lote.
    entregaveis:
      - O painel do gerente.
    pronto_quando:
      - criterio: Um pedido pendente fica aprovado depois do gesto do gerente.
        verificar: Abrir o painel, aprovar um pedido e conferir o estado dele no banco.
    notas: []
`,
};

/** A etapa Roadmap pela tela: o modo, as fases, da ADR ao áudio (ADR-0016), os documentos e o pacote. */
export async function roadmapThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  project: { id: string; dir: string },
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { dir } = project;
  const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
  const shot = async (name: string) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    if (shots) writeFileSync(join(shots, `roadmap-${name}.png`), (await win.webContents.capturePage()).toPNG());
  };
  const both = async (name: string) => {
    const theme = nativeTheme.themeSource;
    for (const source of ['light', 'dark'] as const) {
      nativeTheme.themeSource = source;
      await shot(`${name}-${source === 'light' ? 'claro' : 'escuro'}`);
    }
    nativeTheme.themeSource = theme;
  };
  const git = new GitRepo(dir);
  const write = (files: Record<string, string>) => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
  };
  const { reopen } = smokeUi(win, js, waitForInRenderer);
  const openRoadmap = (selector: string) => reopen('roadmap', selector);
  /** Onde estão o seletor de páginas e a coluna de leitura: trocar de página não pode mexer neles. */
  const measure = async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    return js(`(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      const select = box('select[aria-label="Arquivo"]');
      const column = box('[data-testid="reading-column"], section[aria-label="Fases"], app-markdown-view:not([data-testid="phase-facts"] *)');
      return { seletor: [select.x, select.y, select.width].map(Math.round), coluna: [column.x, column.width].map(Math.round) };
    })()`);
  };
  win.setContentSize(1440, 900);
  const sample = process.env['LINTEL_SMOKE_SAMPLE'];

  await openRoadmap('[data-testid="roadmap-blocked"]');
  checks['semArquiteturaExplica'] = true;
  await both('bloqueado');

  const artifacts = { files: new FsArtifactFiles() };
  if (sample) {
    cpSync(sample, dir, { recursive: true, filter: (path) => !/[\\/](\.git|adr|roadmap|AGENTS\.md)$/.test(path) });
    for (const stage of ['requisitos', 'arquitetura'] as const) await refreshStage(artifacts, stage, dir, stage);
  } else {
    write(FILES);
    // O áudio é silêncio: o que se confere é o tempo em que ele abre.
    for (const track of ['mic', 'sistema']) writeFileSync(join(dir, 'reunioes', MEETING, `${track}.wav`), silence(SECONDS));
  }
  await commitExample(js, project, 'roadmap', 'arquitetura: exemplo');
  await openRoadmap('[data-testid="roadmap-start"]');
  report['modo'] = await js(`(async () => {
    const inicio = document.querySelector('[data-testid="roadmap-start"]');
    return { texto: inicio.querySelector('p').textContent.trim(), escolhido: document.querySelector('[name="modo"]:checked')?.dataset.testid, skill: document.querySelector('[data-testid="chat-skill"]').textContent.trim() };
  })()`);
  const mode = report['modo'] as { escolhido?: string; skill: string };
  checks['sugereModo'] = !!sample || mode.escolhido === 'mode-rapido';
  checks['skillDaEtapa'] = mode.skill.includes('adr');
  const primaries = await js<string[]>(`[...document.querySelectorAll('.btn-primary')].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim())`);
  report['primarios'] = primaries;
  checks['umPrimarioPorTela'] = primaries.length <= 1;
  await both('modo');

  if (sample) for (const path of ['adr', 'roadmap']) cpSync(join(sample, path), join(dir, path), { recursive: true });
  else write(WRITTEN);
  const refreshed = await refreshStage(artifacts, 'roadmap', dir, 'roadmap');
  report['gerados'] = refreshed.written.length;
  if (!sample) {
    // O que o time escreve à mão na fase: um link no estado e uma decisão que mora fora do projeto.
    const phase = join(dir, 'roadmap', 'fase-1-pedido-confirmado-por-e-mail.md');
    writeFileSync(phase, readFileSync(phase, 'utf8').replace(/^Estado: .*$/m, 'Estado: em andamento, no [quadro](https://example.com/quadro)  ').replace(/^(ADRs: .*)$/m, '$1, [0100](https://example.com/adr/0100), [0101](http://intranet.local/adr)'));
  }
  await git.commitAll('roadmap: exemplo');
  await openRoadmap('[data-testid="phase"]');
  const shown = await js<Record<string, unknown>>(`(() => {
    const all = (id) => [...document.querySelectorAll('[data-testid="' + id + '"]')];
    all('phase')[0].open = true;
    return {
      problemas: document.querySelector('[data-testid="roadmap-problems"]')?.textContent.trim() ?? '',
      avisos: document.querySelector('[data-testid="roadmap-warnings"]')?.textContent.replace(/\\s+/g, ' ').trim() ?? '',
      fases: all('phase').length,
      adrs: all('adr').length,
      ondas: [...all('phase')[0].querySelectorAll('[data-testid="wave"]')].map((w) => w.children.length),
    };
  })()`);
  report['tela'] = shown;
  checks['semProblemas'] = shown['problemas'] === '';
  checks['fases'] = sample ? Number(shown['fases']) >= 1 : shown['fases'] === 2 && JSON.stringify(shown['ondas']) === '[2,1]';
  checks['adrs'] = sample ? Number(shown['adrs']) >= 1 : shown['adrs'] === 2;
  if (!sample) {
    const goal = await js<{ texto: string; codigo: number; itens: number }>(`(() => {
      const goal = document.querySelector('[data-testid="phase"] .objetivo');
      return { texto: goal.textContent, codigo: goal.querySelectorAll('code').length, itens: goal.querySelectorAll('li').length };
    })()`);
    report['objetivo'] = goal;
    checks['objetivoSemMarkdownCru'] = goal.codigo === 1 && goal.itens === 2 && !/[`\]]/.test(goal.texto);
  }
  await both('fases');
  const places: Record<string, unknown> = { fases: await measure() };
  const click = (id: string) => js(`document.querySelector('[data-testid="${id}"]').click()`);
  await click('deliver');
  await both('entregar');
  await click('deliver');
  win.setContentSize(1100, 700);
  await both('fases-estreita');
  await click('deliver');
  await both('entregar-estreita');
  await click('deliver');
  await js(`document.querySelector('[data-testid="adr"]').scrollIntoView({ block: 'start' })`);
  await both('decisoes-embaixo');
  await js(`document.querySelector('.rolagem').scrollTo({ top: 0 })`);
  win.setContentSize(1440, 900);

  // Da visão geral à fala: abrir a ADR e clicar no tempo.
  await js(`(() => {
    document.querySelectorAll('[data-testid="phase"]').forEach((p) => (p.open = false));
    const adr = document.querySelector('[data-testid="adr"]');
    adr.querySelector('summary').click();
    adr.scrollIntoView({ block: 'center' });
  })()`);
  await both('adr');
  const rules = await js<string>(`document.querySelector('[data-testid="adr"][open] [data-testid="adr-rules"]')?.textContent.replace(/\\s+/g, ' ').trim() ?? ''`);
  report['regrasDaAdr'] = rules;
  if (!sample) checks['adrMostraRegra'] = rules === 'Arquivos em src/api/ não podem importar o pacote nodemailer. A API só grava na fila; quem envia é o processo separado.';
  const heard = await js<Record<string, unknown>>(`(async () => {
    const waitFor = ${waitForInRenderer};
    const time = document.querySelector('[data-testid="adr"][open] [data-testid="adr-time"]');
    const pedido = time.textContent.trim();
    const quote = time.closest('p').textContent.split('“')[1]?.split('”')[0]?.trim();
    time.click();
    await waitFor('[data-testid="transcript-line"]', 20000);
    // "Pausar" aparece ao pedir para tocar; "tocando", só quando o som começa. Se não começar, isto falha.
    await waitFor('[data-testid="transcript"][data-state="tocando"]', 20000);
    const position = () => Number(document.querySelector('[data-testid="transcript-wave"]')?.getAttribute('aria-valuenow') ?? -1);
    const inicio = position();
    await new Promise((r) => setTimeout(r, 1200));
    return {
      pedido, quote, inicio,
      citada: document.querySelector('[data-testid="transcript-line"].citada')?.textContent.trim() ?? '',
      segundos: position(),
    };
  })()`);
  report['cliquesAteAFala'] = 2;
  report['fala'] = heard;
  const asked = String(heard['pedido']).split(':').reduce((total, part) => total * 60 + Number(part), 0);
  const expected = sample ? String(heard['quote'] ?? '') : 'Quando o cliente confirma, ele tem que receber um e-mail.';
  checks['falaCitada'] = !!expected && String(heard['citada']).includes(expected);
  const start = Number(heard['inicio']);
  const end = Number(heard['segundos']);
  checks['audioNoTempo'] = start >= asked - 1 && end <= asked + 5 && end > start + 0.2;
  await shot('fala');

  // Do índice das ADRs a uma delas, pelo link do documento.
  await openRoadmap('[data-testid="phase"]');
  const linked = await js<Record<string, unknown>>(`(async () => {
    const waitFor = ${waitForInRenderer};
    document.querySelector('[data-testid="phase"]').open = true;
    document.querySelector('[data-testid="open-phase"]').click();
    const link = await waitFor('app-roadmap-document [data-testid="document-link"]', 10000);
    const fase = document.querySelector('.doc-title').textContent.trim();
    return { fase, link: link.textContent.trim() };
  })()`);
  const focused = () => js<string>(`document.activeElement?.className ?? ''`);
  const focus: Record<string, string> = { fase: await focused() };
  await both('fase');
  if (!sample) {
    const links = await js<string[]>(`[...document.querySelectorAll('[data-testid="phase-facts"] a')].map((a) => a.href)`);
    report['linksDosFatos'] = links;
    const facts = await js<string>(`document.querySelector('[data-testid="phase-facts"]').textContent`);
    // A janela só abre https: o endereço http aparece, mas sem prometer o clique.
    checks['fatosGuardamODestino'] = links.join() === 'https://example.com/quadro,https://example.com/adr/0100' && facts.includes('http://intranet.local/adr');
  }
  places['fase'] = await measure();
  await js(`document.querySelector('.rolagem').scrollTo({ top: 99999 })`);
  await both('fase-fim');
  await js(`document.querySelector('.rolagem').scrollTo({ top: 0 })`);
  // Comentar um trecho da fase leva o texto dele para a revisão.
  linked['comentado'] = await js<string>(`(async () => {
    const waitFor = ${waitForInRenderer};
    const block = [...document.querySelectorAll('.bloco')].find((b) => b.textContent.includes('T-01') && b.querySelector('[data-testid="block-comment"]'));
    block.querySelector('[data-testid="block-comment"]').click();
    await waitFor('[data-testid="review-note"]', 10000);
    const text = document.querySelector('[data-testid="review"]').textContent.replace(/\\s+/g, ' ').trim();
    return block.classList.contains('marcado') ? text : 'sem marca: ' + text;
  })()`);
  await shot('fase-comentada');
  await js(`document.querySelector('[aria-label="Tirar o comentário"]').click()`);
  checks['comentaAFase'] = /^Revisão.*T-01/.test(linked['comentado'] as string);
  await js(`document.querySelector('[data-testid="toggle-conversation"]').click()`);
  await both('fase-conversa');
  await js(`document.querySelector('[data-testid="toggle-conversation"]').click()`);
  win.setContentSize(1100, 700);
  await both('fase-estreita');
  win.webContents.setZoomFactor(2);
  await both('fase-zoom');
  const sideways = await js<number>(`(() => { const el = document.querySelector('.rolagem'); return el.scrollWidth - el.clientWidth; })()`);
  checks['faseAmpliadaNaoRolaDeLado'] = sideways <= 0;
  win.webContents.setZoomFactor(1);
  win.setContentSize(1440, 900);
  linked['aberto'] = await js<string>(`(async () => {
    const before = document.querySelector('.doc-title').textContent;
    document.querySelector('[data-testid="document-link"]').click();
    for (let i = 0; i < 100 && document.querySelector('.doc-title').textContent === before; i++) await new Promise((r) => setTimeout(r, 50));
    return document.querySelector('.doc-title').textContent.trim();
  })()`);
  report['documentos'] = linked;
  checks['linkEntreDocumentos'] = linked['aberto'] !== linked['fase'];
  focus['documento'] = await focused();
  // Pelo seletor, quem escolhe continua nele.
  await js(`(() => {
    const select = document.querySelector('select[aria-label="Arquivo"]');
    select.focus();
    select.value = '';
    select.dispatchEvent(new Event('change'));
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 300));
  focus['seletor'] = await focused();
  await js(`(() => {
    const select = document.querySelector('select[aria-label="Arquivo"]');
    select.value = [...select.options].find((option) => option.value.startsWith('adr/0001')).value;
    select.dispatchEvent(new Event('change'));
  })()`);
  report['foco'] = focus;
  checks['focoNoTituloAberto'] = [focus['fase'], focus['documento']].every((name) => name?.includes('doc-title'));
  checks['seletorFicaComOFoco'] = !!focus['seletor']?.includes('arquivo');
  await both('documento-adr');
  places['adr'] = await measure();
  report['lugares'] = places;
  checks['trocarDePaginaNaoDesloca'] = new Set(Object.values(places).map((place) => JSON.stringify(place))).size === 1;

  const target = join(dirname(app.getPath('userData')), 'smoke.zip');
  await openRoadmap('[data-testid="phase"]');
  await js(`(async () => {
    const waitFor = ${waitForInRenderer};
    document.querySelector('[data-testid="deliver"]').click();
    (await waitFor('[data-testid="export-package"]')).click();
    await waitFor('[data-testid="package-saved"]', 30000);
  })()`);
  const names = existsSync(target) ? zipNames(readFileSync(target)) : [];
  report['pacote'] = { bytes: existsSync(target) ? statSync(target).size : 0, arquivos: names };
  if (shots && existsSync(target)) copyFileSync(target, join(shots, 'pacote.zip'));
  checks['pacoteCompleto'] =
    ['requisitos.pdf', 'arquitetura.png', 'AGENTS.md', 'roadmap/README.md', 'adr/README.md'].every((name) => names.includes(name)) &&
    names.filter((name) => /^roadmap\/fase-/.test(name)).length === shown['fases'] &&
    names.filter((name) => /^adr\/\d{4}-/.test(name)).length === shown['adrs'];
  if (!sample) checks['pacoteComRegras'] = ['.github/lintel/dependencias.json', '.github/lintel/dependencias-exports.json', '.github/workflows/lintel-dependencias.yml'].every((name) => names.includes(name));
  checks['pacoteSemAudio'] = names.length > 0 && !names.some((name) => /reunioes|\.wav$/.test(name));
}

/** Os caminhos do diretório central do zip. */
function zipNames(bytes: Buffer): string[] {
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const names: string[] = [];
  let at = bytes.readUInt32LE(end + 16);
  while (at < end) {
    const length = bytes.readUInt16LE(at + 28);
    names.push(bytes.toString('utf8', at + 46, at + 46 + length));
    at += 46 + length + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
  }
  return names;
}
