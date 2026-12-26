# Fase UI: Interface do DESIGN.md

Estado: pronta
Depende de: 1
ADRs: 0004
Guia: `DESIGN.md` e a prévia em `design/previa/index.html` (o mock da janela é o alvo)

## Objetivo
O app ganha a cara da prévia: janela sem moldura com a barra de título dividida pelas colunas, três colunas (sidebar, conversa da etapa e painel do artefato), composer e materiais do `DESIGN.md`. Até aqui cada fase fez a tela mínima da sua funcionalidade; esta fase junta tudo no layout desenhado.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [x] Janela sem moldura (`titleBarStyle: 'hidden'` com `titleBarOverlay` nas cores do tema): os controles são os do Windows, com snap layouts. Barra de título de 44px dividida pelas colunas: símbolo e "Lintel" sobre a sidebar (o projeto já está na barra da conversa); nome do projeto, trilho das etapas e "Etapa n/5" sobre a conversa; abas do artefato sobre o painel.
- [x] Três colunas: sidebar de 244px (recolhível para 56px), conversa com leitura máxima de 720px e painel do artefato de 372 a 560px, que abre e fecha.
- [x] Sidebar: busca com atalho Ctrl K, projetos como grupos, a etapa atual de cada um à direita, ponto `accent` no ativo e rodapé com Configurações, versão e arquivados.
- [x] Painel do artefato: lê os `.md` da pasta da etapa (IPC novo) e mostra o rótulo mono ("ATA · V3"), `doc-title`, metadados em `caption` e o markdown renderizado sem `innerHTML`. Na Reunião, o painel mostra as reuniões gravadas e as notas.
- [x] Gravação na barra de título: enquanto grava, forma de onda que segue o nível de verdade e timer em mono `danger`, visíveis de qualquer etapa; clicar volta à Reunião.
- [x] Composer como no `DESIGN.md`: provedor e skill em chips à esquerda, "Enviar" primário com Ctrl ↵ à direita.
- [x] Paleta Ctrl+K: projetos, etapas do projeto aberto e ações (novo projeto, gravar, configurações).
- [x] Materiais: grão no canvas e na sidebar, wash na sidebar, luz de cena atrás da janela e shader na tela inicial e no projeto vazio. Tudo pausa com `prefers-reduced-motion` e com a janela sem foco. Mudanças combinadas: o projeto vazio ficou sem shader (só tipografia e sugestões); o shader cobre a coluna inteira da tela inicial como um campo em ASCII e não segue o mouse; o wash fica só no escuro; o tema padrão é o escuro.
- [x] Configurações → Aparência: tema (sistema, claro ou escuro) e materiais ligados ou não.
- [x] Tela inicial com o hero da prévia (símbolo, wordmark e shader).
- [x] Verificar se a etapa tem documento sem transferir o conteúdo pelo IPC. Com 200 reuniões simuladas, a mediana da consulta passou de 543 para 3 ms.
- [x] Pedido no meio da fase: "Novo projeto" abre o seletor de pasta do Windows (como no T3 Code). A pasta escolhida ou criada vira o projeto com o nome dela; uma pasta que já é projeto do Lintel volta para a lista. Gravando, uma onda do áudio de verdade corre em cima do composer. Evidência: `npm run smoke` → `gitLog: true` (criado pelo seletor); `npm run smoke -- gravar` → `ondaNoChat: true`.
- [x] Pedido no meio da fase (polimento): datas humanas no lugar de ids e ISO ("hoje, 23:58", "ontem", "17 de dez.") na lista de reuniões, na transcrição, no seletor e nos títulos das notas, em `core/format.ts` com testes; conversa vazia com título, composer e sugestões no meio, e o composer desce ao rodapé na primeira mensagem (180 ms, sem animação com movimento reduzido); seletor de modelo como um chip só ("Opus 5.5 Medium") que abre para baixo quando não cabe em cima; plural nos arquivos alterados e sem texto de carregamento duplicado nas Configurações. Evidência (2026-12-18): `npm test` → 146 passaram; `npm run smoke -- tour` → `composerNoMeio: true` e `composerNoRodape: true` nos dois temas; `npm run smoke -- gravar` → `ok: true` nos dois temas.
- [x] Pedido no meio da fase (layout C): documento à esquerda e conversa à direita (44% da área, mínimo 400px), com divisor arrastável que grava a largura, volta aos 44% no duplo clique e esconde um lado quando arrastado até a borda (a alça de 8px traz de volta). Botão de painel sempre visível na barra de título, com o estado no ícone, mostra e esconde a conversa (Ctrl+\, no tooltip). Etapa sem documento: só a conversa; a tela se divide uma vez quando chega o primeiro documento, no fim da execução. Sidebar recolhe sozinha abaixo de 1440px e pode ficar fixa aberta ou recolhida. Sem seletor segmentado de modo. Evidência (2026-12-18): `npm run smoke -- tour` → `ok: true` nos dois temas, com `documentoAEsquerda`, `sidebarAuto1280`, `atalhoEsconde/Mostra`, `iconeEsconde/Mostra`, `arrastoAlarga` (539 → 659px, grava 0.5384), `arrastoRecolhe`, `alcaTraz`, `duploCliquePadrao`, `lado1920`, `soConversa`, `sidebarFixa` e `sidebarVoltaAuto`; capturas em 1280×800, 1920×1080 e 1100×700 conferidas; `npm run smoke -- gravar` e `-- janela` → `ok: true`; `npm test` → 148 passaram.
- [x] Pedido no meio da fase (redesign): moldura única de sidebar e barra de título, com o conteúdo encaixado; quatro degraus de cor; trilho com os nomes das etapas no lugar de "Etapa n/5"; "Consultar" no lugar das abas; versões por número, sem hash; conversa vazia que muda com o estado da etapa; capa nova em WebGL (cinco pórticos na névoa) no lugar do campo em ASCII; controles do Windows sobre a barra transparente. Substitui, nos itens acima, as abas, o wash, a luz de cena e o ASCII. Evidência (2026-12-21): `npm run smoke -- tour` → `ok: true` nos dois temas, 17 capturas por tema; `npm run smoke`, `-- aprovar`, `-- gravar` e `-- janela` → `ok: true`; `npm test` → 244 passaram.
- [x] Identidade visual (2026-12-26). Aplicar o novo símbolo à tela inicial, à sidebar e ao ícone do Windows. Levar o recorte do L aos cinco pórticos em WebGL e aos banners dos READMEs nos dois idiomas e temas. `npm run build` passou, `npm run smoke -- tour` retornou `ok: true` nos dois temas (17 capturas por tema, movimento reduzido conferido) e `npm run lint:deps` passou. Conferidos os quatro SVGs e os dez tamanhos do ICO no build.
- [x] Arte da tela inicial (2026-12-26). Substituir os pórticos pela aurora sobre um lago, mantendo o layout e os controles. `npm run build`, `npm run smoke -- tour`, `npm run smoke -- primeiros-passos` e `npm run lint:deps` passaram. Capturas conferidas nos temas claro e escuro.
- [x] Banners dos READMEs (2026-12-26). Usar o quadro fixo da aurora do app em português e inglês. Conferidos os quatro banners nos temas claro e escuro. O Pillow abriu os quatro WebPs referenciados pelos READMEs e confirmou 2560 × 720 px.

## Fica fora
- Mini janela de gravação (backlog).
- Cartão de artefato com aprovação e "Enviar para aprovação" (fase 4, portão humano).
- Citações da transcrição como chip clicável (depende da transcrição da 3a).
- Vista do diagrama (fase 5).
- Várias threads por etapa: o modelo continua uma conversa por etapa.

## Entregáveis
- `src/renderer/app/shell/` com barra de título, sidebar, painel do artefato e paleta.
- `projects.documents(id, stage)` no contrato.
- Capturas de tela dos smokes nos dois temas.

## Pronto quando
- [x] As capturas dos smokes (`LINTEL_SMOKE_SCREENSHOT`) nos temas claro e escuro batem com o mock da prévia: mesmas colunas, barra de título, composer e painel. Evidência (2026-12-17): `LINTEL_SMOKE_THEME=dark|light LINTEL_SMOKE_SCREENSHOT=<pasta> npm run smoke -- tour` → `ok: true` nos dois temas, 11 capturas por tema (início, início sem materiais, configurações, reunião, menu do provedor, requisitos, novo projeto, paleta, recolhida, mínima) conferidas à mão.
- [x] A janela em 1100×700 não tem rolagem horizontal nem texto cortado na barra de título. Evidência: `npm run smoke -- janela` → `semRolagemX: true` (html, sidebar, conversa, painel, as duas barras e o composer sem estouro) e `paleta: true`.
- [x] Arrastar pela barra de título move a janela; os botões, o trilho e as abas continuam clicáveis. Evidência (2026-12-23): conferido à mão pelo dono do projeto, porque o smoke não arrasta janela.
- [x] Os smokes `criar`, `reabrir`, `reconstruir` e `gravar` continuam passando. Evidência (2026-12-17, depois da fatia 1): `npm run smoke` → criar, reabrir e reconstruir `ok: true`; `npm run smoke -- gravar` → gravar, gravar-queda e gravar-reabrir `ok: true`, também com `LINTEL_SMOKE_THEME=light`.
- [x] Com `prefers-reduced-motion` ou os materiais desligados, nenhum shader roda (conferido pelo smoke). Evidência: `npm run smoke -- tour` → `shaderReduzido: true` (movimento reduzido emulado pelo CDP deixa o shader `parado`) e `shaderSemMateriais: true` (sem materiais o shader nem existe), nos dois temas.

## Notas para o agente
- `titleBarOverlay` deixa a área dos controles com a cor que o main passa; troque a cor junto com o tema (`win.setTitleBarOverlay`).
- Partes arrastáveis com `-webkit-app-region: drag`; botões, inputs e abas com `no-drag`.
- O shader da prévia (`design/previa/index.html`) pode ser copiado: é deste repositório.
