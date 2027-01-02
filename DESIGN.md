---
version: alpha
name: Lintel
description: >
  App desktop que leva um projeto da reunião gravada até o roadmap e as ADRs.
  Ferramenta de trabalho, densa e calma: grafite e papel quentes, um único
  accent verde-petróleo para a ação principal e o estado "atual", e uma camada
  de material (grão, luz de cena, shader) sutil o bastante para não competir
  com o texto.
colors:
  dark:
    sidebar: "#0D0E0F"
    canvas: "#121314"
    surface: "#17181A"
    raised: "#1D1F21"
    hover: "rgb(255 255 255 / .05)"
    selected: "rgb(255 255 255 / .085)"
    border: "#2A2D30"
    border-strong: "#6A6E75"
    text: "#ECEBE7"
    text-muted: "#A6A49D"
    text-subtle: "#8C8A84"
    accent: "#5BC2AE"
    accent-hover: "#79D0BF"
    accent-subtle: "#12302A"
    accent-ink: "#86D6C6"
    on-accent: "#08110F"
    mark: "#3A331E"
    mark-ink: "#F1E2A8"
    success: "#64B96F"
    warning: "#E2AA52"
    danger: "#F07F72"
    info: "#80A9E6"
    hair: "rgb(255 255 255 / .065)"
  light:
    sidebar: "#EBE9E2"
    canvas: "#F5F4F0"
    surface: "#FDFCFA"
    raised: "#FFFFFF"
    hover: "rgb(27 26 23 / .055)"
    selected: "rgb(27 26 23 / .085)"
    border: "#DEDBD3"
    border-strong: "#8E8A82"
    text: "#1B1A17"
    text-muted: "#57534C"
    text-subtle: "#67635B"
    accent: "#1E6B5D"
    accent-hover: "#185A4E"
    accent-subtle: "#DDEBE5"
    accent-ink: "#155247"
    on-accent: "#FFFFFF"
    mark: "#F2E3A4"
    mark-ink: "#1B1A17"
    success: "#2E7A3B"
    warning: "#8E5C0C"
    danger: "#B23A2E"
    info: "#2D5FA6"
    hair: "rgb(27 26 23 / .09)"
materials:
  grain:
    opacity: { light: 0.02, dark: 0.045 }
    blend: { light: multiply, dark: screen }
    source: "SVG feTurbulence fractalNoise, baseFrequency 0.85, 3 oitavas, tile 160px"
  vignette: { light: "rgb(84 70 48 / .08)", dark: "rgb(0 0 0 / .30)" }
  shader:
    kind: "cena contínua em WebGL: aurora, serras e reflexo no lago; 20 fps, até 1 milhão de pixels"
    where: "tela inicial"
typography:
  families:
    sans: "Inter, system-ui, 'Segoe UI', sans-serif"
    mono: "'JetBrains Mono', ui-monospace, Consolas, monospace"
  wordmark: { fontFamily: "{typography.families.sans}", fontSize: 92px, lineHeight: 1, fontWeight: 600, letterSpacing: -0.055em }
  display: { fontFamily: "{typography.families.sans}", fontSize: 22px, lineHeight: 28px, fontWeight: 600, letterSpacing: -0.025em }
  doc-title: { fontFamily: "{typography.families.sans}", fontSize: 26px, lineHeight: 32px, fontWeight: 600, letterSpacing: -0.028em }
  title: { fontFamily: "{typography.families.sans}", fontSize: 18px, lineHeight: 24px, fontWeight: 600, letterSpacing: -0.01em }
  body: { fontFamily: "{typography.families.sans}", fontSize: 14px, lineHeight: 21px, fontWeight: 400 }
  reading: { fontFamily: "{typography.families.sans}", fontSize: 15px, lineHeight: 24px, fontWeight: 400 }
  body-strong: { fontFamily: "{typography.families.sans}", fontSize: 14px, lineHeight: 21px, fontWeight: 550 }
  ui: { fontFamily: "{typography.families.sans}", fontSize: 13px, lineHeight: 18px, fontWeight: 500 }
  caption: { fontFamily: "{typography.families.sans}", fontSize: 12px, lineHeight: 16px, fontWeight: 500 }
  mono: { fontFamily: "{typography.families.mono}", fontSize: 12.5px, lineHeight: 19px, fontWeight: 400 }
rounded:
  sm: 4px
  md: 6px
  lg: 10px
  xl: 12px
  full: 9999px
spacing:
  "1": 4px
  "2": 8px
  "3": 12px
  "4": 16px
  "6": 24px
  "8": 32px
motion:
  fast: 120ms
  base: 180ms
  easing: "cubic-bezier(0.2, 0, 0, 1)"
components:
  titlebar:
    height: 44px
    backgroundColor: "{colors.sidebar}"
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.ui}"
    rounded: "{rounded.md}"
    height: 32px
    padding: 0 12px
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.ui}"
    rounded: "{rounded.md}"
    height: 32px
    padding: 0 12px
  button-ghost:
    backgroundColor: transparent
    textColor: "{colors.text-muted}"
    rounded: "{rounded.md}"
    height: 28px
  sidebar:
    backgroundColor: "{colors.sidebar}"
    width: 264px
  thread-item:
    textColor: "{colors.text-muted}"
    typography: "{typography.ui}"
    rounded: "{rounded.md}"
    height: 44px
    padding: 0 8px 0 6px
  thread-item-active:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.text}"
  stage-rail-dot:
    size: 7px
    color: "{colors.text-subtle}"
  stage-rail-dot-current:
    color: "{colors.accent}"
  composer:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: 12px
  chat-message-agent:
    textColor: "{colors.text}"
    typography: "{typography.body}"
  chat-message-user:
    backgroundColor: "{colors.hover}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
    padding: 8px 12px
  artifact-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
    padding: 12px 16px
  quote-mark:
    backgroundColor: "{colors.mark}"
    textColor: "{colors.mark-ink}"
    rounded: "{rounded.sm}"
  transcript-line:
    textColor: "{colors.text}"
    typography: "{typography.body}"
  transcript-timestamp:
    textColor: "{colors.text-subtle}"
    typography: "{typography.mono}"
  recording-meter:
    textColor: "{colors.danger}"
    typography: "{typography.mono}"
  diagram-node:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
  diagram-node-chokepoint:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.warning}"
---

# Lintel: design

> **Lintel** é a viga sobre a porta: segura tudo o que vem em cima. Aqui, a
> reunião aprovada segura os requisitos, que seguram a arquitetura, que segura
> o roadmap. Nenhuma camada sobe antes da de baixo estar firme.

## Overview

Lintel é uma ferramenta de trabalho para quem vai ler muito texto (transcrição,
ata, requisitos, ADRs) e conversar com uma IA sobre ele. Quatro regras:

1. **O conteúdo é o herói.** A janela é quase toda texto em `{colors.text}`
   sobre `{colors.surface}`. O material fica em volta do conteúdo: a
   cena mora só na tela inicial, e o grão é fino demais para atrapalhar a leitura.
2. **Um só accent.** O verde-petróleo `{colors.accent}` marca só três coisas: a
   ação principal da tela, a etapa atual e o foco do teclado. O amarelo
   `{colors.mark}` não é accent: é marca-texto, só para fala citada da reunião.
3. **Material de leve.** Grão quase invisível no app e uma cena só, na tela
   inicial. No resto, se dá para notar o efeito antes do conteúdo, está forte
   demais.
4. **Denso, mas respirando.** Densidade de ferramenta (linhas de 30px, texto
   de 14px) com espaçamento em múltiplos de 4px.

Sidebar de projetos à esquerda e o documento da etapa (transcrição, ata,
requisitos, diagrama) na área toda, com largura de leitura. O documento é o que
a pessoa revisa; a conversa é como ela pede mudanças e mora num painel à
direita, fechado até ela pedir.

O tema escuro é o padrão.

## Colors

Grafite e papel quentes (matiz ~80, chroma bem baixo) em vez de cinza frio:
lembra papel de prancheta e tinta, e tira a cara de "app de IA azul-roxo". O
petróleo é a única cor de ação.

| Token | Uso |
|---|---|
| `sidebar` | A moldura: sidebar e barra de título, a cor mais funda. |
| `canvas` | Conversa e telas de respiro. |
| `surface` | Documento da etapa: onde se lê. |
| `raised` | O que se toca ou flutua: composer, input, botão, menu. |
| `hover` / `selected` | Véus sobre qualquer fundo: passar por cima e item escolhido. |
| `border` | Divisórias de 1px. Bordas separam; sombra só em coisa que flutua. |
| `border-strong` | Borda de input, de controle e do sinal de etapa por fazer (3:1 sobre `surface`). |
| `text` / `text-muted` / `text-subtle` | Três níveis de texto, ≥4.5:1 nos quatro fundos. Sobre `hover` ou `selected`, use `text-muted` para cima: ali o `text-subtle` cai abaixo disso. |
| `accent` / `on-accent` | Botão primário, etapa atual, anel de foco, som ao vivo na gravação. |
| `accent-subtle` / `accent-ink` | Fundo e texto de seleção leve e da etapa atual. |
| `mark` / `mark-ink` | Fala citada da reunião (o "24 horas antes, no mínimo" dentro de um requisito). |
| `success` / `warning` / `danger` / `info` | Estado: aprovado, desatualizado, erro e gravação, aviso neutro. Nunca decorativo. |

Contraste conferido por script (WCAG 2.x, menor valor nos quatro fundos): texto
4.92:1 no claro e 4.78:1 no escuro; `on-accent` sobre `accent` 6.33:1 e 8.91:1;
`mark-ink` sobre `mark` 13.51:1 e 9.68:1.

## Materials

O que dá "tchan" sem virar enfeite. Todos respeitam
`prefers-reduced-motion` e podem ser desligados em Configurações → Aparência.

- **Grão.** Ruído fractal (SVG `feTurbulence`) num véu por cima da janela
  inteira, a 2% no claro (multiply) e 4,5% no escuro (screen). Acima de 5% já
  parece sujeira. Os botões do Windows ficam numa barra transparente
  (`titleBarOverlay`) para receber o mesmo grão e não virar um retângulo solto.
- **Capa.** Uma aurora sobre serras em camadas e um lago. A luz no céu e
  as ondas se movem lentamente. A paisagem se dissolve antes do texto e da
  lista. Roda a 20 quadros por segundo, com teto de 1 milhão de pixels.
  Pausa fora da tela, sem foco e com movimento reduzido. Sem WebGL, sobra
  o canvas liso.
- **Sem luz de cena nem wash.** Feixe e radiais no resto do app sujavam as
  superfícies; a profundidade vem dos degraus de cor.
- **Nada segue o cursor.** Luz sob o ponteiro e borda que acende no hover
  ficaram com cara de template; o material não reage ao mouse.

## Typography

Uma família só: **Inter**, com `font-optical-sizing: auto`. Os títulos ganham
presença pelo tracking negativo e pelo tamanho, não por fonte decorativa.
**JetBrains Mono** para timestamps, IDs de requisito (RF-01), YAML e código.

- Nome do app (`wordmark`): 92px, ou 44px quando a tela inicial tem projetos;
  600, tracking −5,5%, sempre ao lado do símbolo.
- Títulos de documento (`doc-title`): 600, 26px, −2,8%. Seções em 20/28 e
  16/24; na conversa, em 18 e 15px.
- Documento lê em 15/24 (`reading`); a conversa, em 14/21.
- Pesos: 400 texto, 500 interface, 550 ênfase, 600 títulos. Nada acima de 600.
- Números em tabela e timer com `tabular-nums`.
- Rótulo mono maiúsculo de 11px só onde o texto é técnico ("MUDANÇAS").

## Layout

- **Moldura.** Sidebar e barra de título são uma peça só, na cor mais funda; o
  conteúdo se encaixa nela com filete e canto de 12px em cima à esquerda.
- Janela mínima 1100×700. Sidebar 264px; abaixo de 1440px de janela ela
  recolhe sozinha para 56px (símbolo, busca, novo projeto e os anéis dos
  projetos). O botão da sidebar fixa a escolha: aberta ou recolhida fica
  gravada até a pessoa voltar ao automático.
- **Documento e painel.** O painel à direita começa fechado a cada etapa
  aberta. Abre pelo campo embaixo do documento, pelo botão no fim da barra de
  título ou por Ctrl+J (Ctrl+\ também vale); fecha pelo mesmo botão, pelo "×",
  por Esc com o foco dentro dele ou pelo mesmo atalho. Os atalhos não agem com
  diálogo, confirmação ou busca abertos. Fechado, ele some da tela e continua
  montado: o rascunho e a execução não se perdem. Aberto, tem 400px e uma fila
  de abas de 56px no alto: "Conversa", "Pendências" (só nos Requisitos com
  documento), "Fontes" e "Histórico"; setas, Home e End trocam de aba. Botão, atalho e campo embaixo do documento abrem na Conversa. O
  aviso de envio ao provedor abre o painel sozinho (ou traz a Conversa para a
  frente), com o foco no aviso. Por Esc, um seletor aberto dentro do painel
  fecha antes dele.
- **Sem espaço para os dois.** Com menos de 760px de área (os 400px do painel
  mais os 360px do documento), o que só acontece com o app ampliado, o painel
  aberto cobre o documento, sem divisor: uma coisa de cada vez, na largura
  toda, em vez de duas colunas ilegíveis. O documento coberto guarda a rolagem
  e não recebe foco; o foco que estava nele vai para a aba. Fechar volta a ele,
  e sair dos detalhes de um item volta à caixa do diagrama. Um diálogo aberto
  de dentro do documento continua à vista. Aqui o Esc fecha o
  painel antes da tela ampliada do diagrama, que está atrás dele, mesmo que o
  foco tenha se perdido ou esteja na barra do alto: sem dono, ele volta para a
  aba. O menu "Mais ações" aberto fecha antes, sozinho. Com o foco na barra
  lateral, o Esc não mexe no painel nem no documento coberto. Na Reunião, uma fala
  achada pela busca fecha o painel, porque a transcrição é o documento.
- **Palavra sem espaço** (caminho, endereço, nome técnico) quebra no documento e
  no painel; o texto nunca rola para o lado. Diagrama e tabela rolam por dentro.
- **Fontes.** De onde o documento veio, só para ler: ele não sai da tela. Um
  controle segmentado escolhe a Reunião ou uma das duas etapas anteriores, e
  abre na mais próxima; no painel estreito ele quebra a linha, sem cortar nome.
  Leitura que passa de 400ms diz "Lendo a fonte…". A fonte tem título de 18px e a
  situação da aprovação em `caption`. Um tempo citado ou um requisito citado pela arquitetura abre a aba
  já no trecho. Na Reunião não há fonte anterior, e a transcrição é o próprio
  documento. A transcrição aberta aqui é para ler e ouvir: corrigir fala, trocar
  palavra e dar nome ficam na etapa Reunião. O áudio para quando a aba sai da
  vista.
- **Histórico.** As versões da etapa aberta, da mais nova para a mais antiga,
  numa linha do tempo: um fio de 2px em `selected` liga os marcos. O marco é um
  ponto (cheio na atual) e, na versão aprovada, um círculo de 18px com um visto:
  cheio em `success` só se ela for a atual e a etapa estiver aprovada (ADR-0011);
  nas antigas, na desatualizada e enquanto as aprovações são conferidas, só o
  contorno. Na desatualizada, uma linha diz "Essa aprovação não vale mais: uma
  etapa anterior mudou". O título diz o que a versão fez, sem a
  pasta nem o hash da mensagem gravada ("Escrita pelo agente, com Claude Code"),
  em até duas linhas até abrir. Embaixo, em `caption`, número e data, e quem
  aprovou e quando. Clicar numa abre ali, nas anteriores, "Voltar para esta
  versão", que grava uma versão nova, e depois o que ela mudou: o botão vem antes
  para não ficar no fim de uma comparação longa. Com o agente trabalhando no
  projeto, o botão fica desligado e o motivo vem embaixo dele. Se a volta for
  recusada mesmo assim, o motivo vem no mesmo lugar, em `danger`. Sem versão,
  "Nenhuma versão ainda.".
- **Comparação de versões.** Cada documento diz quantas linhas entraram e
  saíram. Na margem, "+" no que entrou (sobre `accent-subtle`) e "−" no que saiu
  (sobre `hover`): o sinal diz o mesmo que a cor. O hífen de lista aparece como
  "•", para não parecer outro sinal. A linha que saiu não é riscada
  inteira, para continuar legível; só as palavras mudadas são.
  A linha aparece formatada (título, negrito, célula de tabela), mas a
  formatação não esconde mudança: se só a sintaxe mudou, como um `**` ou o
  destino de um link, a linha sai como foi escrita; na tabela, só as células
  dela, sem sair das colunas. Também sai assim a linha com link, título ou
  citação em que não deu para marcar as palavras mudadas. Link ali não abre; o
  destino fica no `title`.
- **Link e imagem no documento.** Só link `https` e documento do projeto parecem
  clicáveis, porque a janela não abre outro endereço. O `http` é texto, com o
  endereço entre parênteses. Imagem nunca é baixada: aparece "Imagem: " e a
  descrição, com o link se for `https`.
- **Palavras mudadas.** No Histórico e na mudança para aprovar, quando a linha
  que saiu e a que entrou são a mesma frase (metade das palavras em comum), as
  palavras mudadas ficam em `<del>` ou `<ins>` dentro dela: peso 600, riscadas
  ou sublinhadas, sobre `selected` (no "Depois" da mudança, `accent-subtle`),
  para não depender só de cor. A frase continua inteira para o leitor de tela.
  Sem par, ou num documento longo demais, fica só a marca da linha. O PDF da
  mudança usa a mesma marca, com as cores do tema claro; sem par, fica sem marca.
- **Pendências.** Três seções em lista, separadas por filete: mudança para
  aprovar, falas sem requisito e pauta da próxima reunião. A aba leva a soma do
  que espera uma decisão; sem nada, fica sem número e a lista diz "Nada
  pendente". Com o painel fechado ou na Conversa, um aviso de uma linha sob o
  título do documento diz quantas são, com "Resolver". Erro de gravação fica na
  própria seção, em `danger`, com "Tentar de novo"; o item não sai da lista.
- **Divisor** de 1px entre os dois, com área de pegar de 8px. Arrastar muda a
  largura do painel (o documento fica com no mínimo 360px) e ela fica gravada
  (fração da área); duplo clique volta aos 400px; setas com o divisor em foco
  movem 32px. Arrastar até menos de 200px da borda direita fecha o painel.
- Grade de 4px; espaçamentos usados: 4, 8, 12, 16, 24, 32.
- **Barra de título de 44px**, de uma peça só sobre o documento e o painel:
  título do projeto e o trilho das etapas com os cinco nomes (abaixo de 600px
  de barra, só o da etapa na tela; a última aparece como "Roadmap"); no fim,
  quando gravando, a forma de onda ao vivo e o timer em mono `danger`, o menu
  do projeto, o botão do painel e os controles de janela do Windows. O botão é
  um contorno de painel, com a faixa cheia quando aberto; fechado e com um
  pedido que falhou, leva um ponto `warning`. Sem pílulas grandes, sem seletor
  segmentado de modo nem texto de status sobrando.
- Ctrl+K abre a paleta de comandos para projetos, threads e ações.

## Elevation & Depth

Profundidade por cor: `sidebar` < `canvas` < `surface` < `raised`. Sombra só no
composer (`shadow-low`) e em coisa que flutua (`shadow-float`: menu, paleta,
toast), sempre com borda.

## Shapes

Raios: 4px em chips, 6px em botões e itens de lista, 10px em cartões e
composer, 12px na janela e nos cartões de material. Pílula só para estado.
Ícones de traço 1.5px, 16px (Lucide). O símbolo combina o L de Lintel com
um pórtico. Os dois cortes diagonais separam o L da viga e do pilar direito.
Na interface, use `lintelMark` em `accent-ink` sobre o fundo do tema.
O [ícone do Windows](design/lintel.svg) usa o símbolo em `on-accent` sobre
um quadrado verde-petróleo. O degradê dá contraste ao ícone na barra de
tarefas. O favicon e o instalador compartilham o mesmo arquivo ICO.

## Motion & Micro-interaction

Movimento só para explicar mudança de estado: 120ms para hover, 180ms para
painéis. O botão cede 3% ao clique e o menu entra subindo 4px. Sem bounce. A forma de onda da gravação segue o nível do
áudio de verdade, na barra de título e numa faixa em cima do composer
(as barras mais velhas apagam). Texto da IA entra em streaming sem animação extra, só o
cursor piscando no fim; o raciocínio ao vivo tem o brilho nas letras de "Pensando". O shader
anda devagar o bastante para ninguém perceber que se mexe a não ser olhando.

## Voice & Content Strategy

Português direto, frases curtas, verbo no infinitivo em botões ("Gerar ata",
"Enviar para aprovação", "Exportar PDF"). Etapas com nomes de uma palavra:
Reunião, Ata, Requisitos, Arquitetura, Roadmap. A IA é chamada pelo provedor
("Claude", "Codex", "OpenCode"), nunca "o agente". Erro diz o que houve e o que
fazer.

## Components

- **Sidebar de projetos:** grupos em `caption` pelo que pedem de você
  ("Esperando você", "Em andamento", "Concluídos" e, fechado no fim,
  "Arquivados"). Cada projeto tem duas linhas em 52px: o nome em 13,5px/550 e,
  embaixo, o que fazer em `caption` `text-muted` ("Revisar requisitos",
  "Atualizar o roadmap", "Falta a ata", "Concluído"). A Reunião não tem
  aprovação e não conta. Recolhida, a linha tem 44px. Item ativo em `selected`.
- **Anel de etapas:** a inicial do projeto dentro de cinco arcos, um por etapa.
  Aprovada em `text-muted`, esperando você em `warning` e atual do projeto
  aberto em `accent`, com 2,5px; o resto em `text-subtle`, com 1px: a
  espessura diz o mesmo que a cor. A Reunião conta como feita quando já há ata;
  antes disso fica sem estado, porque a lista não sabe se há gravação. Aberta, a etapa vem escrita ao
  lado. Aberta e recolhida usam o mesmo anel na mesma coluna: ao
  recolher, só o texto some.
- **Sinal de etapa (`app-stage-mark`):** 16px, uma forma por estado. Aprovada:
  disco `text-subtle` com visto; revisar: anel `warning` com miolo; atualizar:
  anel `warning` com exclamação; rodando: anel `accent` aberto; por fazer: anel
  vazio em `border-strong`; sem estado (a Reunião antes da ata): ponto em
  `text-subtle`, sem texto. O texto do estado fica sempre ao lado, na frase ou,
  no trilho, na dica e no nome acessível.
- **Configurações:** índice de 216px preso à moldura, em `canvas`, com filete à
  direita; a página, de até 640px, fica centrada em `surface` e só ela rola. Com
  menos de 640px (zoom alto), o índice vira uma faixa em cima. Cada seção abre com título de 28px e uma
  frase de 15px; blocos do mesmo assunto têm subtítulo de 15px e um painel
  `raised` de 12px, com filete entre as linhas: nome (14px, 550) e explicação
  curta (13px) à esquerda, controle à direita. O que vale para o painel todo vai
  numa frase embaixo dele. Comandos de instalação e login ficam fechados atrás de
  "Como instalar" ou "Como conectar". O tema se escolhe pela amostra, de 150px,
  com anel `accent` e o nome em 600 no escolhido.
- **Início:** com projetos, a paisagem vira uma faixa de 200 a 280px (um quarto
  da janela), com a marca e as ações à esquerda, e a lista começa na primeira
  tela. Atrás da frase a paisagem fica a 12% e só
  cresce depois dela: o texto mantém 4,5:1 em qualquer largura e zoom. Os projetos vêm separados como na sidebar, em painéis `surface`
  de raio 10px, na coluna central de 1040px; quem rola é a página inteira. A
  linha tem 64px: anel, nome com o que fazer embaixo, o sinal das cinco etapas
  (com os nomes uma vez só, em cima) e, em quem espera você, "Revisar" ou
  "Atualizar". Nome longo usa duas linhas. A linha inteira é o botão e abre a
  etapa citada. O que não coube (seis) abre pela paleta, em "Ver os outros N".
  Os primeiros passos vêm depois, na mesma largura, com o número de cada passo
  num círculo.
- **Paleta de comandos:** campo de 52px e linhas de 40px, com ícones, anéis e sinais na
  mesma coluna. Os grupos vêm nesta ordem, que é a das setas: Projetos, etapas do
  projeto aberto, Ações e Falas. O projeto leva o anel e, à direita, a
  mesma etapa da sidebar; a etapa leva o seu sinal e o estado por escrito. A fala vem primeiro, em até duas linhas, com o começo
  das palavras procuradas em `mark`; quem falou, onde e quando ficam embaixo.
  Sem resultado, a frase diz o que tentar. O rodapé mostra ↑↓, ↵ e Esc, e
  fechar devolve o foco a quem abriu.
- **Painel que abre (`.dobra`):** o que o app calcula sobre o documento
  (issues) fica num painel `raised` com borda e raio 10px. Sem o painel, a pessoa confundia o aviso do app com o texto do documento.
- **Etapa Roadmap:** todas as páginas têm 1040px (808px com a janela até 1240px),
  e o seletor delas, de até 320px, vem antes do título: trocar de página não
  desloca o seletor nem a coluna de leitura. A visão geral leva o título do índice
  e o resumo. Com três fases ou mais, a coluna começa pelo mapa: o total ("6 fases ·
  15 tarefas · 1 pode começar já") e uma linha de 36px por fase, com o número no
  círculo, o nome, "depois da 1 e da 3" e o número de tarefas. À esquerda, linhas em
  `border-strong` ligam cada fase às que ela espera, em faixas que não passam por
  cima de outra; as da linha sob o ponteiro ou com foco vão para `text`. Clicar
  leva à fase. O mapa não mostra o que já foi feito: o app não tem esse dado.
  Abaixo, as fases ficam abertas numa linha do tempo: número num círculo (em
  `accent-subtle` quando não espera nenhuma), nome, tamanho, o que ela espera e o
  que libera, objetivo e as ondas em linhas "Primeiro"
  e "Depois"; "Fica fora" e "Pronto quando" abrem embaixo. "Decisões técnicas"
  ficam numa coluna de 272px à direita, cada uma com número e estado (`success`
  para aceita, `warning` para proposta); abaixo de 1240px de janela, ou com a
  coluna estreita, vão para baixo das fases. "Abrir a fase" leva à página dela:
  objetivo em 17px, as mesmas ondas, cada critério de pronto com o "Como verificar"
  embaixo e, na coluna da direita, estado, dependências e decisões com link (em
  coluna única, uma linha por fato, antes do objetivo). Abrir uma página por botão ou
  link põe o foco no título dela; pelo seletor, o foco fica no seletor. As instruções para o agente
  dos devs ficam em `caption` no fim. O arquivo não muda, e o que a tela não
  reconhece aparece como markdown, no lugar. Tarefa não tem caixa de marcar: o app
  não guarda progresso. Com fases, "Exportar PDF" dá lugar
  a "Entregar" na barra (primário só com o roadmap aprovado), com PDF, pacote
  dos devs e issues. O painel das issues só aparece quando pedido ali. No menu,
  setas percorrem os itens e Esc fecha e devolve o foco.
- **Confirmação:** diálogo de 420px no lugar do aviso do Windows. Diz o que
  acontece e o que se perde, o botão repete o verbo ("Apagar", "Arquivar") e o
  foco começa em Cancelar. Botão que apaga de vez usa o texto em `danger`.
- **Trilho de etapas:** cinco nomes em `ui` na barra de título, cada um com o
  seu sinal de etapa (`app-stage-mark`), o mesmo do início e da paleta, sem
  filete entre eles. A da tela fica sobre `selected`. O estado vai por escrito
  na dica e no nome acessível ("Ata: esperando você").
- **Campo embaixo do documento:** com o painel fechado, uma caixa `raised` de
  até 520×46px, centrada no rodapé do documento, sem cobrir a revisão nem as
  versões: o símbolo do provedor, "Peça uma mudança nos requisitos" (conforme a
  etapa) e "Ctrl J". Clicar abre o painel com o cursor no composer. Com uma
  execução em curso vira "O Claude está escrevendo…" com "Acompanhar" e
  "Parar" (se parar falhar, o erro entra no lugar da frase); com um pedido que
  falhou, alerta `warning`, "Ver" e "Tentar de novo".
- **Comentários por enviar:** uma linha de 28px cada, com o trecho e o que foi
  escrito (ou "Falta escrever"), e um só aberto por vez, com o campo embaixo.
  Abrir leva o foco ao campo; Esc fecha e o devolve à linha. Com muitos, a lista
  rola e "Enviar revisão" fica à vista. Sobre o diagrama, ela tem no máximo um
  quarto da coluna: em 1100x700 o desenho fica com mais da metade.
- **Rascunho e revisão:** "Enviar revisão" não apaga o que estava sendo escrito
  na conversa. O rascunho sai do composer, uma linha acima dele avisa que volta
  depois do envio, com "Trazer agora", e ele volta quando a revisão sai. Com um
  pedido em andamento, a revisão entra embaixo do rascunho e espera o envio; um
  pedido com barra (`/cobertura`) toma o campo, e o rascunho espera por ele.
- **Etapa sem documento:** uma abertura só para as cinco etapas, alinhada à
  esquerda na coluna do documento: "Etapa 3 de 5" em `caption`, o que a etapa
  responde em `titulo-vazio`, uma frase, o botão "Gerar …" e, entre filetes, o
  que entra e o que sai. "Gerar …" abre o painel com o pedido escrito no
  composer: quem envia é a pessoa. Se a etapa anterior não está aprovada, um
  aviso em `warning` diz o que falta nela e leva até lá ("Abrir Ata"), e o
  botão de gerar perde o destaque. No Roadmap, a escolha do tamanho vem embaixo, com
  botão secundário: o primário é só "Gerar roadmap". Não há campo embaixo, salvo execução ou erro.
- **Depois de aprovar:** a tela vai para a etapa seguinte na hora. Se ela falta
  gerar, ficou desatualizada ou espera aprovação numa versão anterior à mudança,
  a conversa abre e o pedido sai sozinho; a barra avisa antes ("O agente
  gera a arquitetura em seguida."). Se já tem documento em dia, só a tela
  muda. Aprovar uma versão que já nasce desatualizada não sai da etapa. O
  rascunho do composer fica guardado em cada etapa, também ao ir ao Início ou às
  Configurações e voltar. Só na memória: fechar o app o apaga.
- **Conversa vazia:** o título e as sugestões ficam embaixo, sobre o composer,
  e seguem o estado da etapa. Sem
  documento, convida a gerar; com documento, a revisar ("O que mudar em
  Requisitos?"); aprovada, avisa que uma mudança pede nova aprovação.
- **Conversa:** mensagens da IA sem balão; do usuário, balão `hover` à
  direita. Citações da transcrição viram chip mono com o timestamp e o falante,
  que leva ao trecho do áudio.
- **Acompanhar o fim:** a conversa só desce sozinha para quem está no fim. Quem
  subiu, ou abriu um bloco, fica onde está, e um botão `raised` com borda e
  `shadow-low` flutua sobre o fim dela: "Ir para o fim", "Ver resposta nova" ou
  "Ver o erro". Chegar perto do fim, enviar, trocar de etapa ou abrir o painel
  volta a acompanhar. O botão não tira o foco do campo.
- **Turno da IA:** cabeçalho em `caption` (símbolo da empresa, o modelo e o
  que está fazendo: na fila, trabalhando nos arquivos, escrevendo). O raciocínio vem num bloco
  "Pensando 4s" com brilho correndo pelas letras; o texto dele em `ui`
  `text-muted`, atrás de um filete `border` à esquerda, acompanha o fim e
  recolhe sozinho em "Pensou 6s" quando a resposta começa (clicar abre). As
  ferramentas viram uma linha do tempo de pontos ligados por um fio, com o
  verbo no passado ("Leu", "Criou") e o alvo em mono; a que falhou fica com
  ponto e "falhou" em `danger`. Enquanto escreve, um cursor `accent` pisca no
  fim do texto.
- **Erro na conversa:** um bloco só, em `hover` com raio 10px, no ponto da
  conversa em que falhou: o que não deu certo em destaque, o detalhe em
  `text-muted` e "Tentar de novo". Só o erro mais recente tem o botão, nunca
  com uma execução em curso. Quando repetir envia um pedido, a legenda diz
  de onde sai o texto. Nada é reenviado sozinho. O erro de um envio espera na
  etapa dele, mesmo que a pessoa tenha saído, e some ao enviar de novo ou apagar
  o texto com o erro à vista. "Tentar de novo" repete o mesmo pedido (texto,
  skill, provedor e modelo); se o campo ou os chips mudaram, a legenda diz qual
  é, e o que eles mostram sai pelo botão de enviar.
- **Composer:** caixa `raised` com borda e `shadow-low`; provedor e modelo
  ("Claude · Opus") e o recipe ativo ("/requisitos") em chips à esquerda;
  enviar à direita, um círculo de 30px em `text` com uma seta para cima, que
  vira um quadrado de parar durante a execução. Enter envia e Shift+Enter quebra
  a linha. Sem espaço, os chips encurtam com reticências; o botão nunca sai da
  caixa.
- **Seletor de modelo:** o chip do provedor abre um popover só, no molde do
  T3 Code: provedores numa coluna de ícones à esquerda (o aberto com um traço
  `accent`), busca com sublinhado `accent` e os modelos com Ctrl+1 a 9 no meio,
  e os níveis de "Raciocínio" à direita. A lista vem do próprio CLI; "Padrão"
  não manda nada e vale o que está configurado nele.
- **Cartão de artefato:** nome do arquivo, versão, quem revisou e estado
  (rascunho, em revisão, aprovado com hash).
- **Barra da etapa:** 56px no alto do documento, com filete embaixo; não rola
  com o texto. À esquerda, duas linhas: a situação em destaque ("**Leia e
  aprove**") e o próximo passo em `caption` ("O agente gera a arquitetura em
  seguida."). À direita, "Versão N" (abre
  a aba Histórico), "Exportar PDF" e "Aprovar", o portão humano. "Aprovar" pede o
  nome na própria barra. Aprovada: visto em `success`, quem aprovou e quando.
  Desatualizada: alerta em `warning`. Conferindo as aprovações, "Aprovar" fica
  desligado. Com comentários por enviar ele perde o destaque, e o primário é
  "Enviar revisão". Sem documento, ou na Reunião durante uma gravação, não há
  barra. Com menos de 620px, "Versão 3" vira "v3" e "Exportar PDF" vira ícone. Na
  Arquitetura, com menos de 760px, as vistas e os botões dividem a primeira linha
  e a frase desce para a segunda.
  Com menos de 400px (app muito ampliado), a frase e os botões ficam cada um na sua
  linha. O documento nunca tem menos de 160px de altura: a revisão encolhe antes.
- **Painel do documento:** `doc-title` e itens com ID em mono. Fala citada em
  `mark`. Tabela com cabeçalho em 600, filete entre linhas e rolagem própria: a
  página não rola para o lado. Lista dentro de lista recua um nível.
- **Versões:** "Versão 3", nunca o hash (que fica no tooltip), com "atual" em
  selo e "Aprovada por" quando foi. Ficam na aba Histórico.
- **Reuniões:** sem nenhuma, a abertura das etapas com "Nova gravação",
  "Importar..." e os três modos numa lista com borda: cada um abre a preparação
  já no modo. Com reuniões, a lista é uma coluna de 272px ao lado da
  transcrição, cada uma com a sua rolagem. No alto, "Reuniões" com o total, o
  prazo do áudio, "Importar..." e "Nova gravação"; embaixo, as reuniões por mês.
  Cada item traz a data, duração e modo, os selos e, enquanto transcreve, a
  porcentagem com a barra; a aberta fica em `selected`. "Transcrever" e "Apagar
  áudio" ficam no menu "…"; "Tentar de novo" fica à vista quando a transcrição
  falha. Com menos de 720px na etapa, lista e transcrição se alternam. "Voltar",
  no alto da transcrição, aparece em qualquer largura: leva à lista na estreita
  e ao documento da etapa na larga. Preparar e gravar ficam na coluna da direita.
- **Preparar a gravação:** "Como é a reunião?" com os três modos em cartões, o
  escolhido com contorno `accent`; embaixo, microfone, "Estou de fone" e um
  medidor em segmentos por fonte, que diz "Ouvindo" ou "Sem som". Se o áudio
  não abre, a preparação continua na tela com o erro no alto e "Tentar de novo".
- **Gravando:** ponto `danger`, o tempo em 56px, a onda em `accent` e "Parar e
  transcrever" como único primário. Depois, "Suas notas" (a mais nova em cima)
  e "Ao vivo", com o rascunho. A faixa em cima do composer segue as mesmas
  cores.
- **Transcrição:** título, "Trocar palavra" e o player no alto; o player
  acompanha a rolagem. Enquanto o som não começa, "Carregando…" toma o lugar do
  tempo, depois de 400 ms; se o áudio falha, "Áudio falhou" fica ali até
  tocar de novo, e o botão volta a "Tocar". Para o leitor de tela, o valor da
  posição sempre começa pelo tempo, com o estado depois. Uma linha por fala: falante em `body-strong` e timestamp
  mono, numa calha à esquerda quando há largura, texto em `body`. Notas
  digitadas pelo usuário durante a reunião aparecem destacadas e alinhadas ao
  tempo em que foram escritas. Trocar de reunião com uma fala editada e não
  salva pergunta antes de descartar, e para o áudio. Fechar a janela ou
  atualizar o app também pergunta, no diálogo do sistema, com "Voltar" como
  padrão; "Trocar palavra" aberta sem nada digitado não pergunta. O lápis
  começa onde o texto da fala acaba, sem cobrir o ponto final, e fica
  desabilitado enquanto uma correção é gravada.
- **Quem falou?:** cartão `surface` acima das falas, abaixo do player, enquanto
  falta nome a algum falante. Cada linha traz ouvir (ghost), o campo de nome e a
  primeira fala em `caption`. Um nome certo pela voz já vem no campo; um nome em
  dúvida vira botão ghost "Ana?". "Agora não" (ghost) e "Salvar nomes" (o
  primário). Depois de fechar, o nome no turno reabre o cartão, com o que já
  tinha sido digitado.
- **Etapa Arquitetura:** abre no diagrama, que ocupa a área toda abaixo da
  barra da etapa, no mesmo `surface` dela e sem moldura. Um controle segmentado na barra troca entre
  "Diagrama", "Decisões" (decisões técnicas, mudanças no código e constituição)
  e "Texto"; sem documento, não há seletor. Acima do desenho, a trilha à esquerda
  (o nível atual em `text`) e, à direita, as ações, "Salvar" (abre PNG, SVG e
  PDF, cada um com o seu uso) e o zoom com a porcentagem. Na linha de baixo, os
  avisos: "N pontos a corrigir" em `warning`, que abre a lista por cima do
  desenho; "Diagrama salvo"; e a nota da vista ou a dica. São texto e botões
  ghost, sem caixa nem sombra: o que tem moldura é o desenho. Ele começa abaixo
  dos controles e vai até o fim da área; nada fica embaixo dele além da revisão.
  Quando não dá para mover, o motivo toma o lugar da dica; numa vista com nota,
  ele aparece quando se tenta arrastar. Nas Decisões, os pontos a corrigir ficam
  numa faixa no alto; sem diagrama válido, a faixa vem aberta no Diagrama e o
  Texto continua ao alcance. Escolher
  um item abre o painel na aba "Detalhes", a primeira enquanto há item, sem
  sair do diagrama e sem levar o foco (salvo se o painel cobre o documento): o que ele faz, o alerta de chokepoint,
  as decisões dele e "Ver todas as decisões". Na tela ampliada, o diagrama
  estreita e o painel aberto fica ao lado, se couber. Com a lista de pontos ou o menu
  Salvar aberto, Esc fecha só ele e devolve o foco ao botão. Sem eles, Esc sai
  do arraste, da tela ampliada, da vista do grupo ou do item, e só depois fecha
  o painel.
- **Decisão da arquitetura** (ADR-0052): fechada, mostra a pergunta, não a
  escolha. Aberta: as opções lado a lado, com "Ganha se" e "Perde se"; a escolha
  e o motivo; "Mudaria se"; e então requisitos, descartado, custo e fontes. As
  opções têm a mesma moldura `hair`, largura e cor, em ordem alfabética, e
  nenhuma marca diz qual foi a escolhida; no painel estreito, uma embaixo da
  outra. Sem esses campos, a decisão mostra o título e começa pela escolha.
  Quando a pessoa respondeu a essa pergunta (ADR-0054), "Seu palpite: X" fica
  entre as opções e a escolha, em `text-muted`, sem ícone, cor nem comparação.
  Embaixo, em `caption` e `text-subtle`, a pergunta respondida: "Você respondeu a: …".
- **Palpite** (ADR-0054): cartão opcional acima da doca, na mesma largura, com uma
  pergunta por vez. As opções têm a mesma moldura, em ordem alfabética; "Não sei"
  e as saídas são `btn-ghost`. Não mostra quantas faltam, não toma o foco e some
  sem aviso. O leitor de tela ouve uma vez que há uma pergunta opcional. Sem a
  doca, guarda `space-4` até o fim da janela. O filtro do texto reduz perguntas
  que induzem, não garante.
- **Diagrama:** nós `raised` com borda `border`; chokepoint com borda
  e ícone `warning`; serviço externo com borda tracejada; arestas em
  `border-strong`, com o rótulo interrompendo a linha, sem pílula. Três setas ou
  mais do mesmo nó com o mesmo rótulo saem num tronco só. Título de grupo que não
  cabe quebra em linhas. Todo texto do desenho tem 13px (a nota do arquivo exportado, 12px), e peso e cor
  separam o nome do resto. Ele não abre abaixo de 85%, que dá 11px: sem caber,
  rola; menor que isso, só se a pessoa reduzir o zoom. O tipo do nó tem cor
  (`kind-*`) só no quadrado do ícone: num diagrama de 30 nós, é o que separa
  banco, fila e serviço de longe. A direção (deitado ou em pé) é a que couber
  melhor no espaço. Havendo grupos para separar (sem grupos, só acima de 16 nós), o diagrama abre por
  vistas (ADR-0048). Na Geral, cada grupo é um cartão: nome e contagem no alto, uma linha
  fina e até três itens com o ícone do tipo; o resto vira "e mais N", e o alerta de
  chokepoint fica na linha do item; a seta depois da contagem diz que o cartão abre
  (só na tela, não no arquivo exportado). Clicar entra no bloco, com "Voltar" e o caminho em `caption`
  acima do quadro; Esc volta. O bloco cresce da caixa clicada em `motion-base`; na
  volta, só esmaece; com movimento reduzido, troca direto. No bloco, vizinho de fora do grupo tem fundo `canvas`, borda `border` e texto
  `text-muted`, e o chokepoint dele fica só no ícone. Em "Tudo de uma vez", acima de 16 nós, os grupos abrem
  recolhidos, nos mesmos cartões. Nenhuma seta atravessa caixa, e nenhum rótulo
  ou título fica embaixo de uma seta ou de outro.

## Do's and Don'ts

- Faça: um botão primário por tela.
- Faça: diferencie estados por luminosidade e ícone, não só por matiz.
- Faça: teste cada tela nos dois temas e com os materiais desligados.
- Não faça: fonte serifada ou decorativa em lugar nenhum, nem para "dar cara
  de documento".
- Não faça: grão acima de 5%, gradiente colorido chamativo, glassmorphism,
  brilho neon, emoji em título, cartão com borda colorida à esquerda.
- Não faça: cena ou luz atrás de parágrafo.
- Não faça: usar o accent como cor de link, gráfico ou destaque genérico.
- Não faça: texto abaixo de 11px (só rótulo mono) ou 12px (resto).

## Referências

- T3 Code: thread como unidade, sidebar por projeto, troca de provedor no meio da thread. https://github.com/pingdotgg/t3code
- Linear: tema gerado de base + accent + contraste em LCH, Inter com tracking negativo, densidade. https://linear.app/now/how-we-redesigned-the-linear-ui
- Granola: tela limpa durante a reunião, notas do usuário destacadas, chat ao lado. https://zapier.com/blog/granola-ai
- Refero Styles (Things, Standards): neutro com um único accent reservado à ação. https://styles.refero.design
- Neutros em OKLCH e ferramentas: https://evilmartians.com/chronicles/exploring-the-oklch-ecosystem-and-its-tools
- Formato deste arquivo: https://github.com/google-labs-code/design.md
