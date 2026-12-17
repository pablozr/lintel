# Lintel

Lintel leva um projeto da reunião gravada até o roadmap e as ADRs. O nome vem da viga sobre a porta, que segura tudo o que vem em cima: a reunião aprovada segura os requisitos, que seguram a arquitetura, que segura o roadmap. A interface é uma ferramenta de leitura e conversa: grafite e papel quentes, um único accent verde-petróleo e uma camada de material bem leve em volta do conteúdo. O arquivo-fonte deste sistema é o `DESIGN.md` do projeto; esta página é a versão navegável dele.

## Princípios

1. **O conteúdo é o herói.** A janela é quase toda `text` sobre `surface`. Material (grão, luz, shader) fica em volta do texto, nunca atrás de um parágrafo.
2. **Um só accent.** `accent` marca só o botão primário, a etapa atual e o anel de foco. `mark` não é accent: é marca-texto para fala citada da reunião.
3. **Material de leve.** Se o efeito aparece antes do conteúdo, está forte demais.
4. **Estados por luminosidade e ícone.** `success` (aprovada), `warning` (desatualizada), `danger` (erro e gravação) sempre com ícone.

## Conteúdo e voz

Português direto. Botões no infinitivo: "Gerar ata", "Enviar para aprovação", "Exportar PDF". Etapas com uma palavra: Reunião, Ata, Requisitos, Arquitetura, Roadmap. A IA aparece pelo nome do provedor (Claude, Codex, OpenCode), nunca como "o agente".

## Fundamentos visuais

- **Cor:** neutros quentes de chroma baixo. Escuro é o padrão. Texto ≥4.66:1 no claro e ≥4.79:1 no escuro em todos os fundos; `on-accent` sobre `accent` 6.33:1 e 8.91:1.
- **Tipo:** uma família só, Inter, com tracking negativo nos títulos (`wordmark` −5,5%, `doc-title` −2%) e peso máximo 600. JetBrains Mono em timestamps, IDs (RF-01), YAML e código. Nenhuma fonte serifada ou decorativa.
- **Materiais:**
  - Grão fractal a 3,5% (claro) e 4,5% (escuro), só no canvas e na sidebar.
  - Luz de cena: feixe diagonal de 116° vindo de cima à esquerda, vinheta nas bordas e o mesmo feixe cruzando a janela bem fraco.
  - Shader WebGL lento só no hero e nas telas vazias; para com reduced-motion.
- **Espaço:** grade de 4px.
- **Forma:** `radius-md` em botões, `radius-lg` em cartões, `radius-xl` na janela.
- **Layout:** três colunas (sidebar 244px, conversa até 720px, painel 372–560px). Barra de título de 44px dividida pelas colunas: projeto, depois thread com trilho de 5 pontos e "Requisitos 3/5", depois abas do artefato e os controles do Windows.
- **Movimento:** 120ms hover, 180ms painéis, `cubic-bezier(0.2, 0, 0, 1)`, sem bounce.

## Iconografia

Lucide, traço 1.5px, 16px. O símbolo é um lintel: uma viga sobre dois pilares, em `accent-ink`, sempre ao lado do nome em `wordmark`.

## Referências

T3 Code (thread como unidade), Linear (base + accent em LCH, Inter com tracking negativo), Granola (notas do usuário destacadas), Refero Styles: Things e Standards (neutro + um accent).
