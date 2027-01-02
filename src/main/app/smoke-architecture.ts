import { commitExample } from './smoke-fixture';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, nativeTheme, type BrowserWindow } from 'electron';
import { GitRepo } from '../platform/git';

/** Um projeto de exemplo do tamanho de um real, com um chokepoint e uma sugestão de regra. */
export const ARCHITECTURE_FILES: Record<string, string> = {
  'requisitos/requisitos.yaml': `projeto: Pedidos
funcionais:
  - id: RF-01
    texto: Quando o cliente confirmar o pedido, o sistema deve enviar um e-mail de confirmação.
    criterios: ["Dado um pedido confirmado, o cliente recebe o e-mail em até 1 minuto."]
    inferido: true
  - id: RF-02
    texto: O gerente deve aprovar os pedidos pendentes.
    criterios: [Um pedido pendente fica aprovado depois do gesto do gerente.]
    inferido: true
`,
  'requisitos/requisitos.md': '# Requisitos\n\n### RF-01\n\nO sistema deve enviar um e-mail de confirmação.\n\n### RF-02\n\nO gerente deve aprovar os pedidos pendentes.\n',
  'arquitetura/diagrama.mmd': `flowchart LR
  loja["Loja virtual"]:::client
  painel["Painel do gerente"]:::client
  subgraph nuvem["Servidor da empresa"]
    api["API de pedidos"]:::service
    envio["Envio de e-mails"]:::service
    fila["Fila de e-mails"]:::queue
    banco["PostgreSQL"]:::db
  end
  correio["Serviço de e-mail"]:::external
  erp["ERP da matriz"]:::external
  loja -->|"cria pedidos"| api
  painel -->|"aprova pedidos"| api
  api -->|"lê e grava"| banco
  api -->|"enfileira"| fila
  fila -->|"entrega"| envio
  envio -->|"envia"| correio
  api -->|"sincroniza à noite"| erp
  class banco chokepoint
`,
  'arquitetura/decisoes.yaml': `decisoes:
  - id: D-01
    pergunta: Em que momento o e-mail de confirmação é enviado?
    titulo: E-mails saem por uma fila
    decisao: A API grava o e-mail numa tabela de fila do PostgreSQL, e um processo separado o envia.
    motivo: O serviço de e-mail pode demorar ou cair sem travar a venda.
    requisitos: [RF-01]
    nos: [api, fila, envio]
    escolhida:
      opcao: Gravar numa fila e enviar depois
      ganha_se: O serviço de e-mail demora ou cai durante uma venda.
      perde_se: O cliente precisa do e-mail antes de sair da página.
    mudaria_se: Se a RF-01 aceitar o pedido só depois do e-mail entregue, enviar dentro da requisição passa a servir.
    alternativas:
      - opcao: Enviar dentro da requisição
        ganha_se: O cliente precisa saber na hora se o e-mail saiu.
        perde_se: O serviço de e-mail demora ou cai durante uma venda.
        descartada_porque: A venda ficaria presa à resposta do serviço de e-mail.
    tradeoffs: ["O e-mail pode sair alguns segundos depois da venda."]
    fontes:
      - titulo: "PostgreSQL: SELECT, cláusula SKIP LOCKED"
        url: https://www.postgresql.org/docs/current/sql-select.html
  - id: D-02
    pergunta: Os pedidos e as aprovações ficam juntos ou separados?
    titulo: Um banco só para pedidos e aprovações
    decisao: Os pedidos e as aprovações ficam no mesmo PostgreSQL.
    motivo: A aprovação e o pedido mudam na mesma transação.
    requisitos: [RF-02]
    nos: [banco, api]
    escolhida:
      opcao: Um banco para tudo
      ganha_se: A aprovação e o pedido mudam na mesma transação.
      perde_se: Cada assunto precisa crescer ou parar sem afetar o outro.
    mudaria_se: Se as aprovações da RF-02 passarem para o ERP da matriz, um banco por assunto passa a servir.
    alternativas:
      - opcao: Um banco por assunto
        ganha_se: Cada assunto precisa crescer ou parar sem afetar o outro.
        perde_se: A aprovação e o pedido mudam na mesma transação.
        descartada_porque: Pediria coordenar duas gravações (coordenadorDeGravacaoDistribuidaEntreOBancoDePedidosEOBancoDeAprovacoesDaMatriz) sem ganho neste volume.
    tradeoffs: ["Se o banco parar, tudo para."]
    fontes:
      - titulo: "PostgreSQL: transações"
        url: https://www.postgresql.org/docs/current/tutorial-transactions.html
componentes:
  - { no: loja, papel: Onde o cliente compra., requisitos: [RF-01] }
  - { no: painel, papel: Onde o gerente aprova., requisitos: [RF-02] }
  - { no: api, papel: Recebe os pedidos e aplica as regras de venda., requisitos: [RF-01, RF-02] }
  - { no: envio, papel: Tira os e-mails da fila e envia., requisitos: [RF-01] }
  - { no: fila, papel: Guarda os e-mails até o envio., requisitos: [RF-01] }
  - { no: banco, papel: Guarda pedidos e aprovações., requisitos: [RF-02] }
  - { no: correio, papel: Entrega os e-mails., requisitos: [] }
  - { no: erp, papel: Recebe os pedidos do dia., requisitos: [] }
chokepoints:
  - no: banco
    risco: Guarda os pedidos e a fila; se parar, a venda para.
    mitigacao: Backup diário testado e alerta de espaço em disco.
    decisoes: [D-02]
constituicao: []
constituicao_sugerida:
  - regra: O sistema roda no servidor que a empresa já tem.
    proibe: []
    origem: Helena, 14:20
`,
  'arquitetura/arquitetura.md': '# Arquitetura de Pedidos\n\nUma API e um banco atendem a loja e o painel.\n\n## Como um pedido atravessa o sistema\n\nA loja chama a API, que grava o pedido e enfileira o e-mail (D-01).\n',
};

/** Microsserviços: 28 nós em 5 grupos, para ver o desenho grande. */
const LARGE = `flowchart LR
  site["Loja virtual"]:::client
  app["Aplicativo do cliente"]:::client
  painel["Painel do lojista"]:::client
  subgraph borda["Borda"]
    cdn["CDN"]:::service
    gateway["API Gateway"]:::service
    auth["Autenticação"]:::service
  end
  subgraph vendas["Vendas"]
    catalogo["Catálogo"]:::service
    busca["Busca de produtos"]:::service
    carrinho["Carrinho"]:::service
    pedidos["Pedidos"]:::service
    dbcat["PostgreSQL do catálogo"]:::db
    indice["Índice de busca"]:::db
    cache["Redis do carrinho"]:::db
    dbped["PostgreSQL de pedidos"]:::db
  end
  subgraph dinheiro["Pagamentos"]
    pagamentos["Pagamentos"]:::service
    antifraude["Antifraude"]:::service
    dbpag["PostgreSQL financeiro"]:::db
  end
  subgraph logistica["Logística"]
    estoque["Estoque"]:::service
    entrega["Entregas"]:::service
    dbest["PostgreSQL de estoque"]:::db
  end
  subgraph plataforma["Plataforma"]
    eventos["Barramento de eventos"]:::queue
    avisos["Notificações"]:::service
    relatorios["Relatórios"]:::service
    lake["Armazém de dados"]:::db
  end
  adquirente["Adquirente de cartão"]:::external
  correios["Transportadora"]:::external
  email["Serviço de e-mail e SMS"]:::external
  nota["Emissor de nota fiscal"]:::external
  site -->|"HTTPS"| cdn
  app -->|"HTTPS"| gateway
  painel -->|"HTTPS"| gateway
  cdn -->|"repassa"| gateway
  gateway -->|"valida o token"| auth
  gateway -->|"lista produtos"| catalogo
  gateway -->|"pesquisa"| busca
  gateway -->|"monta a compra"| carrinho
  gateway -->|"fecha o pedido"| pedidos
  gateway -->|"consulta relatórios"| relatorios
  catalogo -->|"lê e grava"| dbcat
  busca -->|"consulta"| indice
  carrinho -->|"guarda a sessão"| cache
  pedidos -->|"lê e grava"| dbped
  pedidos -->|"pede a cobrança"| pagamentos
  pedidos -->|"reserva itens"| estoque
  pedidos -->|"publica pedido criado"| eventos
  pagamentos -->|"avalia o risco"| antifraude
  pagamentos -->|"grava transações"| dbpag
  pagamentos -->|"autoriza"| adquirente
  pagamentos -->|"publica pagamento"| eventos
  estoque -->|"lê e grava"| dbest
  estoque -->|"publica saldo"| eventos
  eventos -->|"pedido pago"| entrega
  eventos -->|"avisa mudanças"| avisos
  eventos -->|"atualiza o índice"| busca
  eventos -->|"alimenta"| lake
  relatorios -->|"consulta"| lake
  entrega -->|"pede a coleta"| correios
  entrega -->|"emite a nota"| nota
  avisos -->|"envia"| email
  class gateway,eventos chokepoint
`;

/** Com grupos, a etapa abre pela Geral (ADR-0048): espera por ela e passa ao desenho inteiro. Roda na tela, com `waitFor`. */
export const WHOLE = `(await waitFor('[data-testid="view-name"]'), document.querySelector('[data-testid="view-all"]').click())`;

/**
 * Os botões do diagrama que a pessoa não alcança. Roda só o que ela consegue rolar (`overflow` auto ou
 * scroll): o `scrollIntoView` rola também o que tem `hidden`, e passava com o botão fora de alcance.
 */
const UNREACHABLE_BUTTONS = `(() => {
  const all = [...document.querySelectorAll('app-diagram-view .topo button')];
  if (!all.length) return ['nenhum botão'];
  // O que está num menu só conta com o menu aberto.
  const menu = document.querySelector('#salvar-diagrama');
  menu.showPopover();
  const buttons = [...all.filter((button) => !button.closest('[popover]')), ...menu.querySelectorAll('button')];
  const order = (button) => (button.closest('[popover]') ? 0 : 1);
  buttons.sort((a, b) => order(a) - order(b));
  const scrolls = (value) => value === 'auto' || value === 'scroll';
  return buttons.filter((button) => {
    if (!button.closest('[popover]') && menu.matches(':popover-open')) menu.hidePopover();
    for (let el = button.parentElement; el; el = el.parentElement) {
      const style = getComputedStyle(el);
      const box = button.getBoundingClientRect();
      const frame = el.getBoundingClientRect();
      if (scrolls(style.overflowX)) el.scrollLeft += box.left + box.width / 2 - (frame.left + frame.width / 2);
      if (scrolls(style.overflowY)) el.scrollTop += box.top + box.height / 2 - (frame.top + frame.height / 2);
    }
    const { left, top, width, height } = button.getBoundingClientRect();
    return !button.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  }).map((button) => button.getAttribute('aria-label') || button.textContent.trim());
})()`;

/** A etapa Arquitetura pela tela: a constituição, o diagrama, um nó, os três formatos e a volta ao requisito. */
export async function architectureThroughUi(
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
    if (shots) writeFileSync(join(shots, `arquitetura-${name}.png`), (await win.webContents.capturePage()).toPNG());
  };
  const git = new GitRepo(dir);
  win.setContentSize(1440, 900);

  // Antes de rodar o arquiteto: a regra é escrita pela tela e vira um commit.
  await js(`(async () => {
    const waitFor = ${waitForInRenderer};
    document.querySelectorAll('.trilho .passo')[3].click();
    (await waitFor('[data-testid="constitution-edit"]')).click();
    const set = async (id, value) => {
      const el = await waitFor('[data-testid="' + id + '"]');
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    await set('constitution-text', 'O banco é só PostgreSQL.');
    await set('constitution-forbids', 'MySQL, MongoDB');
  })()`);
  await shot('regra');
  await js(`(async () => {
    const waitFor = ${waitForInRenderer};
    (await waitFor('[data-testid="constitution-save"]')).click();
    await waitFor('[data-testid="constitution-rule"]');
  })()`);
  const rules = readFileSync(join(dir, 'projeto', 'constituicao.md'), 'utf8');
  checks['constituicao'] = rules.includes('- **C-01:** O banco é só PostgreSQL. (proíbe: MySQL, MongoDB)');
  checks['constituicaoNoGit'] = (await git.log()).length === 2;

  for (const [path, text] of Object.entries(ARCHITECTURE_FILES)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  await commitExample(js, project, 'arquitetura', 'arquitetura: exemplo');
  const card = await js<string[]>(`(async () => {
    const waitFor = ${waitForInRenderer};
    document.querySelectorAll('.trilho .passo')[2].click();
    await waitFor('app-markdown-view');
    document.querySelectorAll('.trilho .passo')[3].click();
    await waitFor('[data-testid="view-name"]');
    await waitFor('[data-node="nuvem"]');
    return [...document.querySelectorAll('[data-node="nuvem"] text')].map((t) => t.textContent.trim());
  })()`);
  report['cartao'] = card;
  checks['cartaoDoGrupo'] = ['API de pedidos', 'Envio de e-mails', 'Fila de e-mails'].every((name) => card.includes(name)) && !card.includes('PostgreSQL');
  const before = nativeTheme.themeSource;
  for (const source of ['light', 'dark'] as const) {
    nativeTheme.themeSource = source;
    await shot(source === 'light' ? 'geral-claro' : 'geral-escuro');
  }
  nativeTheme.themeSource = before;
  const drawn = await js<Record<string, unknown>>(`(async () => {
    const waitFor = ${waitForInRenderer};
    ${WHOLE};
    await waitFor('[data-node="banco"]');
    // No CI a letra já saiu com 5 px medida no instante da troca: "medidas" mostra se foi o zoom ou o momento.
    const size = () => {
      const svg = document.querySelector('[data-testid="diagram"]');
      return [document.querySelector('.no text').getBoundingClientRect().height, svg.getAttribute('viewBox'), svg.getAttribute('width'), svg.getBoundingClientRect().width].join(' | ');
    };
    const medidas = [size()];
    await new Promise((r) => setTimeout(r, 200));
    medidas.push(size());
    const frame = document.querySelector('.quadro');
    const drawing = {
      medidas,
      nos: document.querySelectorAll('[data-testid="diagram-node"]').length,
      problemas: document.querySelector('[data-testid="architecture-problems"]')?.textContent ?? '',
      letra: document.querySelector('.no text').getBoundingClientRect().height,
      altura: frame.clientHeight,
      skill: document.querySelector('[data-testid="chat-skill"]').textContent.trim(),
      textoCabe: [...document.querySelectorAll('.no')].every((no) => {
        const box = no.querySelector('.caixa').getBoundingClientRect();
        return [...no.querySelectorAll('text')].every((t) => t.getBoundingClientRect().right <= box.right);
      }),
    };
    // As decisões do sistema ficam na vista delas.
    document.querySelector('[data-testid="arch-view-decisoes"]').click();
    await waitFor('[data-testid="decision"]');
    const decisoes = document.querySelectorAll('[data-testid="decision"]').length;
    document.querySelector('[data-testid="arch-view-diagrama"]').click();
    await new Promise((r) => setTimeout(r, 200));
    return { ...drawing, decisoes };
  })()`);
  report['desenho'] = drawn;
  // A regra C-01 ainda não tem a linha "como é respeitada": é o único ponto a corrigir.
  checks['desenho'] = drawn['nos'] === 8 && drawn['decisoes'] === 2 && Number(drawn['letra']) >= 11 && Number(drawn['altura']) >= 220 && drawn['textoCabe'] === true;
  checks['skillDaEtapa'] = String(drawn['skill']).includes('arquiteto');
  checks['apontaRegra'] = String(drawn['problemas']).includes('C-01');
  await shot('claro-ou-sistema');
  // Cada decisão (ADR-0052): fechada mostra a pergunta; aberta, as opções antes da escolha.
  const neutral = await js<Record<string, unknown>>(`(async () => {
    const waitFor = ${waitForInRenderer};
    document.querySelector('[data-testid="arch-view-decisoes"]').click();
    const first = await waitFor('[data-testid="decision"]');
    const fechada = first.querySelector('summary .nome').textContent.trim();
    first.querySelector('summary').click();
    const parts = [...first.querySelectorAll('[data-testid="decision-option"], [data-testid="decision-chosen"], [data-testid="decision-changes"]')];
    const larguras = parts.slice(0, 2).map((el) => Math.round(el.getBoundingClientRect().width));
    return { fechada, ordem: parts.map((el) => (el.querySelector('strong') ?? el).textContent.trim()), iguais: larguras[0] === larguras[1] };
  })()`);
  report['ordemNeutra'] = neutral;
  checks['ordemNeutra'] = JSON.stringify(neutral) === JSON.stringify({
    fechada: 'Em que momento o e-mail de confirmação é enviado?',
    ordem: [
      'Enviar dentro da requisição',
      'Gravar numa fila e enviar depois',
      'Gravar numa fila e enviar depois.',
      'Se a RF-01 aceitar o pedido só depois do e-mail entregue, enviar dentro da requisição passa a servir.',
    ],
    iguais: true,
  });
  await shot('decisoes');
  // Nome técnico comprido, em zoom 200%: quebra em vez de criar rolagem para o lado.
  win.setContentSize(1100, 700);
  win.webContents.setZoomFactor(2);
  report['decisaoVaza'] = await js<number[]>(`(async () => {
    await new Promise((r) => setTimeout(r, 500));
    document.querySelectorAll('[data-testid="decision"]').forEach((d) => (d.open = true));
    document.querySelector('[data-testid="decision"]:last-of-type .motivo ~ ul').scrollIntoView({ block: 'center' });
    return [...document.querySelectorAll('[data-testid="decision"] .corpo')].map((el) => el.scrollWidth - el.clientWidth);
  })()`);
  checks['decisaoCabeEm200'] = (report['decisaoVaza'] as number[]).every((extra) => extra <= 0);
  await shot('decisoes-200');
  win.webContents.setZoomFactor(1);
  win.setContentSize(1440, 900);
  await js(`document.querySelector('[data-testid="arch-view-diagrama"]').click()`);
  const expanded = await js<Record<string, unknown>>(`(async () => {
    document.querySelector('[data-testid="diagram-expand"]').click();
    await new Promise((r) => setTimeout(r, 200));
    const frame = document.querySelector('.quadro');
    return { largura: frame.clientWidth, janela: innerWidth, cabe: frame.scrollWidth <= frame.clientWidth + 1 && frame.scrollHeight <= frame.clientHeight + 1 };
  })()`);
  report['ampliado'] = expanded;
  checks['amplia'] = expanded['cabe'] === true && Number(expanded['largura']) > Number(expanded['janela']) - 60;
  await shot('ampliado');
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);

  const files: Record<string, string> = {};
  for (const format of ['svg', 'png', 'pdf']) {
    const target = join(dirname(app.getPath('userData')), `smoke.${format}`);
    await js(`(async () => {
      const waitFor = ${waitForInRenderer};
      document.querySelector('[data-testid="diagram-export-${format}"]').click();
      for (let i = 0; i < 100 && document.querySelector('[data-testid="diagram-saved"]'); i++) await new Promise((r) => setTimeout(r, 20));
      await waitFor('[data-testid="diagram-saved"]', 20000);
    })()`);
    files[format] = existsSync(target) ? readFileSync(target).subarray(0, 5).toString('latin1') : 'nada';
    if (shots && existsSync(target)) copyFileSync(target, join(shots, `diagrama.${format}`));
    if (format === 'svg') {
      const svg = readFileSync(target, 'utf8');
      checks['svgSozinho'] = svg.includes('@font-face') && !/var\(|_ngcontent|data-testid|<!--/.test(svg);
    }
  }
  report['exportados'] = files;
  checks['exporta'] = files['svg'] === '<svg ' && files['png']?.slice(1, 4) === 'PNG' && files['pdf'] === '%PDF-';

  const node = await js<Record<string, unknown>>(`(async () => {
    const waitFor = ${waitForInRenderer};
    document.querySelector('[data-node="banco"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const point = await waitFor('[data-testid="chokepoint"]');
    return { risco: point.textContent.trim(), decisoes: [...document.querySelectorAll('[data-testid="decision"] .codigo')].map((el) => el.textContent) };
  })()`);
  report['no'] = node;
  checks['noMostraDecisoes'] = String(node['risco']).includes('se parar, a venda para') && JSON.stringify(node['decisoes']) === '["D-02"]';
  const beside = await js<Record<string, unknown>>(`(async () => {
    document.querySelector('[data-testid="diagram-expand"]').click();
    await new Promise((r) => setTimeout(r, 300));
    const details = document.querySelector('[data-testid="architecture-details"]').getBoundingClientRect();
    return { desenho: document.querySelector('.quadro').getBoundingClientRect().right, detalhes: details.left, largura: details.width };
  })()`);
  report['ampliadoComItem'] = beside;
  checks['ampliadoMostraDetalhes'] = Number(beside['largura']) > 300 && Number(beside['desenho']) <= Number(beside['detalhes']);
  await shot('ampliado-com-item');
  const levels = await js<Record<string, unknown>>(`(async () => {
    const waitFor = ${waitForInRenderer};
    const pause = () => new Promise((r) => setTimeout(r, 400));
    const state = () => ({
      ampliado: !!document.querySelector('app-diagram-view.ampliado'),
      item: !!document.querySelector('[data-testid="architecture-details"]'),
      cobre: document.querySelector('.quadro').getBoundingClientRect().right > document.querySelector('#aba-fontes').closest('[role="tablist"]').getBoundingClientRect().left,
    });
    const id = () => document.querySelector('[data-testid="architecture-details"] .id');
    id().focus();
    id().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await pause();
    const esc = state();
    document.querySelector('[data-testid="diagram-expand"]').click();
    await pause();
    id().click();
    await pause();
    const fontes = { ...state(), foco: document.activeElement.id };
    document.querySelector('#aba-item').click();
    document.querySelector('[data-testid="all-decisions"]').click();
    await pause();
    (await waitFor('[data-testid="arch-view-diagrama"]')).click();
    await pause();
    const volta = !!document.querySelector('app-diagram-view.ampliado');
    document.querySelector('[data-node="banco"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await waitFor('[data-testid="chokepoint"]');
    return { esc, fontes, volta };
  })()`);
  report['ampliadoPorNivel'] = levels;
  checks['ampliadoPorNivel'] = JSON.stringify(levels) === JSON.stringify({
    esc: { ampliado: false, item: true, cobre: false },
    fontes: { ampliado: true, item: true, cobre: false, foco: 'aba-fontes' },
    volta: false,
  });
  win.setContentSize(1100, 700);
  // Abrir os detalhes estreita o quadro, e a caixa rola um ou dois quadros de tela depois: numa máquina lenta,
  // passa de qualquer tempo fixo. Só vale com o painel já na posição e o desenho parado: antes de estreitar, a caixa
  // também está à vista. Para na primeira que falhar, para o limite de tempo não se somar.
  // Com movimento reduzido, que é quando a posição das peças já animou e a rolagem errou o alvo.
  report['movimentoReduzidoNaMaquina'] = await js(`matchMedia('(prefers-reduced-motion: reduce)').matches`);
  win.webContents.debugger.attach('1.3');
  await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const hidden = await js<unknown[]>(`(async () => {
    const all = (part) => [...document.querySelectorAll(part)];
    const rect = (part) => {
      const r = document.querySelector(part)?.getBoundingClientRect();
      return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
    };
    const panel = '[data-testid="architecture-details"]';
    const state = (id) => {
      const frame = document.querySelector('.quadro');
      const svg = document.querySelector('[data-testid="diagram"]');
      return {
        caixa: rect('[data-node="' + id + '"]'),
        quadro: rect('.quadro'),
        painel: rect(panel),
        rolagem: [frame.scrollLeft, frame.scrollTop],
        maxima: [frame.scrollWidth - frame.clientWidth, frame.scrollHeight - frame.clientHeight],
        viewBox: svg?.getAttribute('viewBox'),
        desenho: rect('[data-testid="diagram"]'),
        escolhido: all('[data-node].escolhido').map((el) => el.getAttribute('data-node')),
      };
    };
    const ids = all('[data-node]').map((el) => el.getAttribute('data-node'));
    if (!ids.length) return [{ falha: 'o desenho não tem nenhuma caixa' }];
    // Separa "o app não pediu a rolagem" de "pediu, e ela não bastou".
    const scrolls = [];
    const scroll = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (...args) {
      const frame = document.querySelector('.quadro');
      const before = frame.scrollTop;
      const altura = (el) => Math.round(el?.getBoundingClientRect().height ?? 0);
      const medida = [altura(this), altura(this.querySelector('.caixa'))];
      scroll.apply(this, args);
      scrolls.push({ em: performance.now(), no: this.getAttribute('data-node'), de: before, para: frame.scrollTop, medida });
    };
    const closed = (s) => (s.painel ? 'o painel não fechou' : '');
    const inView = ({ caixa, quadro, painel }) => {
      if (!painel) return 'o painel não abriu';
      if (quadro.right > painel.left) return 'o quadro não estreitou';
      if (!caixa) return 'a caixa sumiu do desenho';
      return caixa.top >= quadro.top - 1 && caixa.bottom <= quadro.bottom + 1 && caixa.left >= quadro.left - 1 && caixa.right <= quadro.right + 1
        ? '' : 'a caixa está fora do quadro';
    };
    // Devolve o que houve, com o caminho até ali, ou null quando a condição vale com o desenho parado.
    const settled = async (id, wrong) => {
      const start = performance.now();
      const path = [];
      let last = '';
      let lastStep = '';
      let frames = 0;
      for (let still = 0; still < 5; ) {
        // Com a janela escondida não há quadro de tela: sem este prazo, o smoke morreria sem relatório.
        frames += await Promise.race([new Promise((r) => requestAnimationFrame(() => r(1))), new Promise((r) => setTimeout(() => r(0), 1000))]);
        const now = state(id);
        const text = JSON.stringify(now);
        const ms = Math.round(performance.now() - start);
        // Sem o painel: a animação dele encheria o caminho de passos iguais.
        const step = JSON.stringify({ quadro: now.quadro, desenho: now.desenho, rolagem: now.rolagem, maxima: now.maxima, escolhido: now.escolhido });
        if (step !== lastStep) path.push({ ms, ...JSON.parse(step) });
        lastStep = step;
        still = !wrong(now) && text === last ? still + 1 : 0;
        last = text;
        if (still < 5 && ms > 5000) {
          const asked = scrolls.filter((c) => c.em >= start).map((c) => ({ ...c, em: Math.round(c.em - start) }));
          const node = document.querySelector('[data-node="' + id + '"]');
          if (node) scroll.call(node, { block: 'nearest', inline: 'nearest' });
          return {
            id, falha: wrong(now) || 'o desenho não parou', ...now, ms, quadrosDeTela: frames, mudancas: path.length, caminho: path.slice(-12),
            rolagensPedidas: asked.slice(-12), rolandoDeNovo: inView(state(id)) || 'a caixa fica à vista',
            janela: [innerWidth, innerHeight, devicePixelRatio, document.visibilityState],
          };
        }
      }
      return null;
    };
    try {
      for (const id of ids) {
        document.querySelector('[data-testid="panel-close"]')?.click();
        const open = await settled(id, closed);
        if (open) return [open];
        document.querySelector('[data-node="' + id + '"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        const out = await settled(id, inView);
        if (out) return [out];
      }
      // Uma rolagem seguinte às vezes conserta a que mirou errado: a medida errada reprova mesmo com a caixa à vista.
      const stretched = scrolls.filter(({ medida: [node, box] }) => node > box + 1);
      if (stretched.length) return [{ falha: 'a rolagem mediu uma peça da caixa no lugar velho', rolagens: stretched.slice(-12) }];
      return [];
    } finally {
      Element.prototype.scrollIntoView = scroll;
    }
  })()`);
  win.webContents.debugger.detach();
  report['foraDaVista'] = hidden;
  checks['escolhidoAVista'] = hidden.length === 0;
  // Os controles não cobrem o desenho: ficam todos acima do quadro, a 8px dele.
  const controls = () => js<{ emCima: number; topo: number }>(`(async () => {
    await new Promise((r) => setTimeout(r, 400));
    const box = (part) => document.querySelector('app-diagram-view ' + part).getBoundingClientRect();
    return { emCima: box('.quadro').top - box('.topo').bottom, topo: box('.topo').height };
  })()`);
  const apart = (c: { emCima: number }) => Math.abs(c.emCima - 8) < 1;
  const oneRow = await controls();
  await shot('escolhido-1100');
  // Em 200% o painel cobre o diagrama, que fica com a largura toda; em 300% os de cima quebram em mais linhas, e o quadro encolhe junto.
  win.webContents.setZoomFactor(2);
  const covered = await controls();
  await shot('controles-200');
  win.webContents.setZoomFactor(3);
  const wrapped = await controls();
  report['folgaDosControles'] = { oneRow, covered, wrapped };
  checks['controlesForaDoQuadro'] = apart(oneRow) && apart(covered) && apart(wrapped) && wrapped.topo > oneRow.topo + 20;
  win.webContents.setZoomFactor(1);
  win.setContentSize(1440, 900);
  await js(`(async () => {
    await new Promise((r) => setTimeout(r, 400));
    document.querySelector('[data-node="banco"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 400));
  })()`);
  const theme = nativeTheme.themeSource;
  for (const source of ['light', 'dark'] as const) {
    nativeTheme.themeSource = source;
    await shot(source === 'light' ? 'no-claro' : 'no-escuro');
  }
  await js(`document.querySelector('[data-testid="architecture-details"]').scrollIntoView()`);
  await shot('detalhe-escuro');
  nativeTheme.themeSource = theme;

  const requirement = await js<string>(`(async () => {
    const waitFor = ${waitForInRenderer};
    document.querySelector('[data-testid="architecture-details"] .id').click();
    for (let i = 0; i < 100 && document.querySelector('.fonte-titulo')?.textContent !== 'Requisitos'; i++) await new Promise((r) => setTimeout(r, 50));
    return document.querySelector('.fonte-titulo').textContent;
  })()`);
  report['requisito'] = requirement;
  checks['abreRequisito'] = requirement === 'Requisitos';

  // O debate no chat grava outra versão: o que mudou aparece linha a linha.
  const document = join(dir, 'arquitetura', 'arquitetura.md');
  writeFileSync(document, readFileSync(document, 'utf8').replace('enfileira o e-mail (D-01)', 'marca o e-mail para a tarefa agendada (D-01)') + Array.from({ length: 8 }, (_, i) => `\nO passo ${i + 1} do pedido fica registrado, com quem fez e quando.\n`).join(''));
  await git.commitAll('arquitetura: troca a fila por cron');
  const diff = await js<Record<string, unknown>>(`(async () => {
    const waitFor = ${waitForInRenderer};
    document.querySelectorAll('.trilho .passo')[2].click();
    await new Promise((r) => setTimeout(r, 500));
    document.querySelectorAll('.trilho .passo')[3].click();
    ${WHOLE};
    await waitFor('[data-node="banco"]');
    document.querySelector('[data-testid="toggle-conversation"]').click();
    (await waitFor('#aba-historico')).click();
    (await waitFor('[data-testid="version-diff"]:not(:disabled)')).click();
    return { entrou: (await waitFor('[data-testid="diff-added"]')).textContent, saiu: (await waitFor('[data-testid="diff-removed"]')).textContent };
  })()`);
  report['diff'] = diff;
  checks['diffDaVersao'] = String(diff['entrou']).includes('tarefa agendada') && String(diff['saiu']).includes('enfileira o e-mail');
  await shot('diff');
  await js(`document.querySelector('[data-testid="version-diff"][aria-expanded="true"]').click(); document.querySelector('[data-testid="panel-close"]').click()`);

  writeFileSync(join(dir, 'arquitetura', 'diagrama.mmd'), LARGE);
  await git.commitAll('arquitetura: diagrama grande');
  const large = await js<Record<string, unknown>>(`(async () => {
    const waitFor = ${waitForInRenderer};
    const nodes = () => document.querySelectorAll('[data-testid="diagram-node"]').length;
    const until = async (n) => { for (let i = 0; i < 200 && nodes() !== n; i++) await new Promise((r) => setTimeout(r, 50)); return nodes(); };
    // A etapa já é a Arquitetura, com os requisitos nas Fontes: sai e volta para reler os arquivos.
    document.querySelectorAll('.trilho .passo')[2].click();
    await new Promise((r) => setTimeout(r, 500));
    document.querySelectorAll('.trilho .passo')[3].click();
    const recolhido = await until(12);
    // Grande assim, abre pela vista Geral (ADR-0048); o que segue é o desenho inteiro.
    document.querySelector('[data-testid="view-all"]').click();
    await new Promise((r) => setTimeout(r, 800));
    document.querySelector('[data-node="dinheiro"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const umGrupoAberto = await until(14);
    return { recolhido, umGrupoAberto };
  })()`);
  await shot('grande-recolhido');
  await js(`document.querySelector('[data-testid="diagram-expand"]').click()`);
  await shot('grande-ampliado');
  // O primeiro clique abre todos os grupos.
  large['aberto'] = await js<number>(`(async () => {
    document.querySelector('[data-testid="diagram-fold"]').click();
    for (let i = 0; i < 200 && document.querySelectorAll('[data-testid="diagram-node"]').length !== 28; i++) await new Promise((r) => setTimeout(r, 50));
    return document.querySelectorAll('[data-testid="diagram-node"]').length;
  })()`);
  await shot('grande-aberto');
  await js(`document.querySelector('[data-node="pedidos"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  await shot('grande-escolhido');
  // Em 200%, com a vista de um grupo, o painel cobre o diagrama. Fechado o painel, todo botão do diagrama tem de ser alcançável.
  win.setContentSize(1100, 700);
  win.webContents.setZoomFactor(2);
  const ready = await js<string[]>(`(async () => {
    const pause = () => new Promise((r) => setTimeout(r, 800));
    document.querySelector('[data-testid="view-all"]').click();
    await pause();
    document.querySelector('[data-node="dinheiro"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await pause();
    const out = [];
    if (!document.querySelector('[data-testid="view-back"]')) out.push('fora da vista de um grupo');
    const close = document.querySelector('[data-testid="panel-close"]');
    // Fechado, o painel continua montado: só conta o que está à vista.
    if (!close?.checkVisibility()) return [...out, 'painel fechado'];
    if (document.querySelector('app-diagram-view .quadro').checkVisibility({ visibilityProperty: true })) out.push('o painel não cobriu o diagrama');
    close.click();
    await pause();
    if (close.checkVisibility()) out.push('o painel não fechou');
    if (!document.querySelector('app-diagram-view.ampliado')) out.push('sem ampliar');
    return out;
  })()`);
  const expandedReach = [...ready, ...(await js<string[]>(UNREACHABLE_BUTTONS))];
  const drawingHeight = () => js<number>(`document.querySelector('app-diagram-view .quadro').clientHeight`);
  const expandedHeight = await drawingHeight();
  await shot('ampliado-200');
  await js(`(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise((r) => setTimeout(r, 800));
  })()`);
  const inlineReady = await js<boolean>(
    `!document.querySelector('app-diagram-view.ampliado') && !!document.querySelector('[data-testid="view-back"]') && !document.querySelector('[data-testid="panel-close"]').checkVisibility()`,
  );
  const inlineReach = [...(inlineReady ? [] : ['cenário sem ampliar não montou']), ...(await js<string[]>(UNREACHABLE_BUTTONS))];
  const inlineHeight = await drawingHeight();
  await shot('sem-ampliar-200');
  win.webContents.setZoomFactor(1);
  win.setContentSize(1440, 900);
  report['foraDoAlcance'] = { ampliado: expandedReach, semAmpliar: inlineReach };
  report['alturaDoQuadro'] = { ampliado: expandedHeight, semAmpliar: inlineHeight };
  checks['desenhoNaoSome'] = expandedHeight >= 100 && inlineHeight >= 100;
  checks['rodapeAlcancavel'] = expandedReach.length === 0;
  checks['controlesAlcancaveisSemAmpliar'] = inlineReach.length === 0;
  report['grande'] = large;
  checks['grande'] = JSON.stringify(large) === JSON.stringify({ recolhido: 12, umGrupoAberto: 14, aberto: 28 });

  // Na janela mínima, com comentários na fila, quem encolhe é a revisão: nem o diagrama nem a coluna rolam.
  win.setContentSize(1100, 700);
  const queued = await js<Record<string, number>>(`(async () => {
    const waitFor = ${waitForInRenderer};
    const pause = () => new Promise((r) => setTimeout(r, 400));
    (await waitFor('[data-testid="arch-view-texto"]')).click();
    await waitFor('[data-testid="block-comment"]');
    for (let i = 0; i < 3; i++) {
      document.querySelectorAll('[data-testid="block-comment"]')[i].click();
      await pause();
    }
    document.querySelector('[data-testid="arch-view-diagrama"]').click();
    await waitFor('app-diagram-view .quadro');
    // A trilha e os avisos da vista chegam depois do desenho.
    await pause();
    await pause();
    await pause();
    const over = (el) => el.scrollHeight - el.clientHeight;
    const column = document.querySelector('app-artifact-panel');
    return { itens: column.querySelectorAll('.revisao .item').length, coluna: over(column), area: over(column.querySelector('.rolagem')), diagrama: over(column.querySelector('app-diagram-view')) };
  })()`);
  await shot('revisao-1100');
  report['diagramaComRevisao'] = queued;
  // Quanto da coluna fica para o desenho, dentro de um grupo (trilha, nota e pontos a corrigir à vista).
  checks['dentroDeUmGrupo'] = await js(`!!document.querySelector('[data-testid="view-back"]')`);
  const room = async (name: string) => {
    const out: Record<string, { quadro: number; coluna: number }> = {};
    for (const [width, height] of [[1600, 900], [1280, 800], [1100, 700]] as const) {
      win.setContentSize(width, height);
      await shot(`${name}-${width}`);
      out[`${width}x${height}`] = await js(`(() => {
        const height = (selector) => Math.round(document.querySelector(selector).getBoundingClientRect().height);
        return { quadro: height('app-diagram-view .quadro'), coluna: height('app-artifact-panel') };
      })()`);
    }
    return out;
  };
  const withComments = await room('espaco-comentarios');
  // Um comentário aberto por vez; abrir leva o foco ao campo, e o Esc o devolve à linha sem sair da vista.
  const tray = await js<Record<string, unknown>>(`(async () => {
    const pause = () => new Promise((r) => setTimeout(r, 150));
    const rows = () => [...document.querySelectorAll('[data-testid="review-row"]')];
    const open = () => rows().map((row) => row.getAttribute('aria-expanded')).join();
    const where = () => document.activeElement.dataset.review ? 'campo' : document.activeElement.dataset.testid ?? document.activeElement.tagName;
    const out = { aoChegar: open() };
    rows()[0].click();
    await pause();
    out.aberto = [open(), where()].join(' ');
    const field = document.activeElement;
    field.value = 'Diga o que acontece quando o serviço de e-mail fica fora do ar por mais de uma hora, quem recebe o aviso e em quanto tempo a fila volta ao normal. '.repeat(4);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await pause();
    out.cresceAteOLimite = field.clientHeight <= 94;
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await pause();
    out.fechado = [open(), where(), !!document.querySelector('[data-testid="view-back"]')].join(' ');
    return out;
  })()`);
  report['comentarios'] = tray;
  checks['umComentarioPorVez'] = JSON.stringify(tray) === JSON.stringify({
    aoChegar: 'false,false,true',
    aberto: 'true,false,false campo',
    cresceAteOLimite: true,
    fechado: 'false,false,false review-row true',
  });
  await shot('comentarios-fechados');
  // Os dois flutuantes do desenho: abrem por cima, sem tirar altura dele, e o Esc fecha só o flutuante.
  // Em 200% sobra pouca janela: inteiros do mesmo jeito, de qualquer lado do botão, e com altura de uso.
  const floats: Record<string, unknown> = {};
  const places: Record<string, unknown> = {};
  for (const zoom of [1, 2]) for (const [name, trigger, list] of [['salvar', '[data-testid="diagram-save"]', '#salvar-diagrama'], ['pontos', '[data-testid="architecture-problems"] button', '#pontos-a-corrigir']] as const) {
    win.webContents.setZoomFactor(zoom);
    await js(`(async () => {
      await new Promise((r) => setTimeout(r, 400));
      const button = document.querySelector('${trigger}');
      button.scrollIntoView({ block: 'nearest' });
      button.focus();
      button.click();
    })()`);
    await shot(`flutuante-${name}-${zoom}00`);
    places[`${name}-${zoom}00`] = await js(`(() => {
      const box = (selector) => { const { left, top, right, bottom } = document.querySelector(selector).getBoundingClientRect(); return [left, top, right, bottom].map(Math.round).join(); };
      return { janela: [innerWidth, innerHeight].join(), botao: box('${trigger}'), menu: box('${list}') };
    })()`);
    floats[`${name}-${zoom}00`] = await js(`(async () => {
      const list = document.querySelector('${list}');
      const box = list.getBoundingClientRect();
      const botao = document.querySelector('${trigger}').getBoundingClientRect();
      const alinhado = Math.abs(box.left - botao.left) < 2 || Math.abs(box.right - botao.right) < 2;
      const juntoDoBotao = ${zoom} === 1
        ? Math.abs(box.top - botao.bottom) <= 8 && alinhado
        : Math.min(Math.abs(box.top - botao.bottom), Math.abs(botao.top - box.bottom)) <= 8 && box.left < botao.right && box.right > botao.left && box.height >= 90;
      const naJanela = juntoDoBotao && box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
      const aberto = list.matches(':popover-open');
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 150));
      return [aberto, naJanela, !list.matches(':popover-open'), document.activeElement === document.querySelector('${trigger}'), !!document.querySelector('[data-testid="view-back"]')];
    })()`);
  }
  win.webContents.setZoomFactor(1);
  report['flutuantes'] = floats;
  report['lugarDosFlutuantes'] = places;
  checks['flutuantes'] = Object.values(floats).every((f) => (f as boolean[]).every(Boolean));
  // Voltar mostra a caixa do grupo; clicar nela entra; arrastar o fundo só rola: a dica é de quem arrasta uma caixa.
  // Com e sem movimento reduzido: sem a animação, a vista nova é medida em outra ordem.
  const mouse = (type: 'mouseDown' | 'mouseMove' | 'mouseUp', at: { x: number; y: number }) =>
    win.webContents.sendInputEvent(type === 'mouseMove' ? { type, ...at, button: 'left', modifiers: ['leftbuttondown'] } : { type, ...at, button: 'left', clickCount: 1 });
  const settled = `async (what, done) => {
    const limit = performance.now() + 15000;
    for (;;) {
      await new Promise((r) => requestAnimationFrame(r));
      const moving = document.querySelector('app-diagram-view svg[data-testid="diagram"]')?.getAnimations().some((a) => a.playState === 'running');
      const found = !moving && done();
      if (found) return found;
      if (performance.now() > limit) throw new Error('não aconteceu: ' + what);
    }
  }`;
  // A lista de pontos pelo teclado, com teclas de verdade: Tab entra nela e End vai ao fim. O Esc fecha só a lista,
  // mesmo com o foco já adiante, e a tela ampliada e a vista do grupo ficam.
  const key = (keyCode: string, text?: string) => {
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode });
    if (text) win.webContents.sendInputEvent({ type: 'char', keyCode: text });
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode });
  };
  const keyed = <T>(what: string, done: string) => js<T>(`(async () => {
    const button = document.querySelector('[data-testid="architecture-problems"] button');
    const list = document.querySelector('#pontos-a-corrigir');
    return (${settled})('${what}', () => ${done});
  })()`);
  const keyboard: Record<string, unknown> = {};
  win.webContents.focus();
  for (const where of ['na coluna', 'ampliado']) {
    if (where === 'ampliado') await js(`document.querySelector('[data-testid="diagram-expand"]').click()`);
    const place = `!!document.querySelector('app-diagram-view.ampliado') === ${where === 'ampliado'} && !!document.querySelector('[data-testid="view-back"]')`;
    await keyed(`o botão dos pontos com o foco (${where})`, `${place} && (button.focus(), document.activeElement === button)`);
    for (const beyond of [false, true]) {
      key('Return', '\r');
      await keyed(`Enter abre a lista (${where})`, `list.matches(':popover-open')`);
      key('Tab');
      await keyed(`Tab entra na lista (${where})`, 'document.activeElement === list');
      const ring = await keyed(`o anel de foco da lista (${where})`, `getComputedStyle(list).outlineStyle === 'solid' && parseFloat(getComputedStyle(list).outlineWidth) >= 2`);
      const hidden = await keyed<number>(`a lista maior que o lugar dela (${where})`, 'list.scrollHeight - list.clientHeight');
      key('End');
      await keyed(`End chega ao fim da lista (${where})`, 'list.scrollTop >= list.scrollHeight - list.clientHeight - 1');
      if (!beyond) await shot(`pontos-teclado-${where === 'ampliado' ? 'ampliado' : 'coluna'}`);
      if (beyond) {
        key('Tab');
        await keyed(`outro Tab passa da lista aberta (${where})`, `list.matches(':popover-open') && document.activeElement !== document.body && !list.contains(document.activeElement) && document.activeElement !== button`);
      }
      key('Escape');
      await keyed(`Esc fecha a lista e devolve o foco (${where}${beyond ? ', foco adiante' : ''})`, `!list.matches(':popover-open') && document.activeElement === button`);
      keyboard[`${where}${beyond ? ', foco adiante' : ''}`] = { anel: ring, rolou: hidden, ficouOndeEstava: await js(place) };
    }
  }
  await js(`document.querySelector('[data-testid="diagram-expand"]').click()`);
  report['listaPeloTeclado'] = keyboard;
  checks['listaPeloTeclado'] = Object.values(keyboard).every((k) => (k as { ficouOndeEstava: boolean }).ficouOndeEstava);
  const drags: Record<string, unknown> = {};
  win.webContents.debugger.attach('1.3');
  for (const motion of ['no-preference', 'reduce']) {
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: motion }] });
    const group = await js<{ x: number; y: number }>(`(async () => {
      const settled = ${settled};
      document.querySelector('[data-testid="view-back"]').click();
      return settled('a caixa do grupo com o foco e à vista (${motion})', () => {
        const node = document.querySelector('[data-node="dinheiro"]');
        if (!node || document.activeElement !== node) return null;
        const b = node.getBoundingClientRect();
        const at = { x: Math.round(b.left + 20), y: Math.round(b.top + 12) };
        return node.contains(document.elementFromPoint(at.x, at.y)) ? at : null;
      });
    })()`);
    mouse('mouseDown', group);
    mouse('mouseUp', group);
    const from = await js<{ x: number; y: number }>(`(async () => {
      const settled = ${settled};
      return settled('a vista do grupo (${motion})', () => {
        if (!document.querySelector('[data-testid="view-back"]') || !document.querySelector('[data-node="pagamentos"]')) return null;
        const quadro = document.querySelector('app-diagram-view .quadro');
        const b = quadro.getBoundingClientRect();
        for (let y = Math.round(b.top) + 10; y < b.bottom - 30; y += 8) for (let x = Math.round(b.left) + 10; x < b.right - 80; x += 8) {
          const hit = document.elementFromPoint(x, y);
          if (quadro.contains(hit) && !hit.closest('.no')) {
            window.fundo = [];
            for (const type of ['pointermove', 'pointerup']) quadro.addEventListener(type, (e) => window.fundo.push(type + e.buttons), { once: true });
            return { x, y };
          }
        }
        return null;
      });
    })()`);
    const to = { x: from.x + 40, y: from.y + 10 };
    mouse('mouseDown', from);
    mouse('mouseMove', to);
    mouse('mouseUp', to);
    drags[motion] = await js(`(async () => {
      const settled = ${settled};
      await settled('o arraste do fundo (${motion})', () => window.fundo.includes('pointerup0'));
      return { eventos: window.fundo.join(), notas: !!document.querySelector('[data-testid="view-notes"]') };
    })()`);
    await shot(`arraste-do-fundo-${motion}`);
  }
  win.webContents.debugger.detach();
  report['arrasteDoFundo'] = drags;
  checks['arrasteDoFundoNaoExplica'] = Object.values(drags).every((d) => JSON.stringify(d) === JSON.stringify({ eventos: 'pointermove1,pointerup0', notas: true }));
  // Arrastar uma caixa na vista não a abre: explica onde dá para mover.
  const spot = await js<{ x: number; y: number }>(`(() => { const b = document.querySelector('[data-node="pagamentos"]').getBoundingClientRect(); return { x: Math.round(b.left + 20), y: Math.round(b.top + 12) }; })()`);
  win.webContents.sendInputEvent({ type: 'mouseDown', ...spot, button: 'left', clickCount: 1 });
  win.webContents.sendInputEvent({ type: 'mouseMove', x: spot.x + 12, y: spot.y + 6, button: 'left', modifiers: ['leftbuttondown'] });
  win.webContents.sendInputEvent({ type: 'mouseUp', x: spot.x + 12, y: spot.y + 6, button: 'left', clickCount: 1 });
  await shot('arraste-na-vista');
  checks['arrasteExplica'] = await js(`document.querySelector('[data-testid="diagram-blocked"]').getBoundingClientRect().width > 100 && !document.querySelector('[data-testid="architecture-details"]')`);
  // Dez comentários, no app normal e em 200%: a lista rola por dentro, e enviar continua à vista.
  await js(`(async () => {
    document.querySelector('[data-testid="arch-view-texto"]').click();
    await new Promise((r) => setTimeout(r, 300));
    for (const button of [...document.querySelectorAll('[data-testid="block-comment"]')].slice(3, 10)) button.click();
    await new Promise((r) => setTimeout(r, 300));
    document.querySelector('[data-testid="arch-view-diagrama"]').click();
  })()`);
  await shot('comentarios-todos');
  const many = await js<Record<string, unknown>>(`(() => {
    const column = document.querySelector('app-artifact-panel');
    const send = column.querySelector('[data-testid="review-send"]').getBoundingClientRect();
    const field = document.querySelector('[data-testid="review-note"]:not([hidden])').getBoundingClientRect();
    const list = column.querySelector('.revisao .itens');
    return { itens: column.querySelectorAll('.revisao .item').length, listaRola: list.scrollHeight > list.clientHeight, enviarAVista: send.top >= 0 && send.bottom <= innerHeight, abertoNaLista: field.height > 0, quadro: column.querySelector('.quadro').clientHeight };
  })()`);
  report['dezComentarios'] = many;
  checks['dezComentarios'] = many['itens'] === 10 && many['listaRola'] === true && many['enviarAVista'] === true;
  win.webContents.setZoomFactor(2);
  await shot('comentarios-200');
  win.webContents.setZoomFactor(1);
  checks['diagramaComRevisao'] = queued['itens'] === 3 && queued['coluna'] === 0 && queued['area'] === 0 && queued['diagrama'] === 0;
  await js(`[...document.querySelectorAll('.revisao button')].find((b) => b.textContent.trim() === 'Descartar').click()`);
  report['espacoDoDesenho'] = { comComentarios: withComments, semComentarios: await room('espaco') };
  const tight = withComments['1100x700']!;
  checks['desenhoTemMetadeDaColuna'] = tight.quadro >= tight.coluna / 2;
  win.setContentSize(1440, 900);

  writeFileSync(join(dir, 'arquitetura', 'diagrama.mmd'), 'isto não é um diagrama');
  await git.commitAll('arquitetura: diagrama inválido');
  const broken = await js<Record<string, unknown>>(`(async () => {
    const waitFor = ${waitForInRenderer};
    document.querySelectorAll('.trilho .passo')[2].click();
    await new Promise((r) => setTimeout(r, 500));
    document.querySelectorAll('.trilho .passo')[3].click();
    await waitFor('.sem-diagrama');
    return { problemas: (await waitFor('[data-testid="architecture-problems"]')).open, desenho: !!document.querySelector('app-diagram-view') };
  })()`);
  report['invalido'] = broken;
  checks['invalidoMostraProblemas'] = broken['problemas'] === true && broken['desenho'] === false;
  await shot('invalido');
}
