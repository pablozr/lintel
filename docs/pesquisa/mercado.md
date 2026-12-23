# Pesquisa de mercado e open source

Verifiquei os números de licença e estrelas nas páginas do GitHub em 15/12/2026. O GitHub mostra as estrelas arredondadas. Preço que só achei em sites de terceiros vai marcado como "(3º)". Onde a página não confirmou um dado, escrevi "não confirmado".

## 1. Produtos comerciais

### Gravação e notas de reunião

| Produto | O que faz / onde processa | Preço aprox. (usuário/mês) | Ideias para copiar |
|---|---|---|---|
| **Granola** ([preços](https://www.granola.ai/pricing)) | Bloco de notas com IA. Captura o áudio do próprio dispositivo, sem bot na chamada. Processa na nuvem. Tem app para Windows 10+ ([blog](https://www.granola.ai/blog/granola-for-windows-setup-teams-and-zoom-capture-and-what-it-controls)). | Grátis; Business US$14; Enterprise a partir de US$35 | (a) O usuário escreve notas soltas durante a reunião e a IA as **completa** com o transcript no fim. (b) **Recipes**: prompts salvos chamados com "/" no chat. |
| **Otter** | Transcrição e resumo na nuvem, com bot. | Pro US$8,33 (anual), Business US$19,99 (3º, [eesel](https://www.eesel.ai/blog/otter-pricing)) | Clicar num trecho do transcript leva ao ponto do áudio. |
| **Fireflies** ([preços](https://fireflies.ai/pricing)) | Bot na nuvem, com integração a CRM. | Planos Free/Pro/Business/Enterprise; a página não mostra os valores | Busca nas reuniões por tema e por quem falou. |
| **tl;dv** ([preços](https://tldv.io/pricing/)) | Bot na nuvem. | Pro €18, Business €29 (anual) | Clipes e destaques por timestamp. |
| **Fathom** ([preços](https://www.fathom.ai/pricing)) | Bot na nuvem. | Grátis; Premium US$16 a 20 | Lista de itens de ação gerada pela IA. |
| **Read.ai** ([preços](https://www.read.ai/plans-pricing)) | Nuvem, com métricas da reunião. | Pro US$15 a 19,75 | Métricas de participação por pessoa. |
| **Krisp** ([preços](https://krisp.ai/pricing/)) | Tira o ruído no próprio aparelho e faz notas sem bot. | Core US$8 (anual) ou US$16 (mensal) | Limpar o ruído do áudio **antes** de transcrever. |
| **Jamie** | Sem bot, para Mac e Windows. Grava offline e presencial e processa na nuvem quando volta a conexão (3º, [tldv](https://tldv.io/blog/meetjamie-alternatives/)). | Fontes divergem (cerca de €21 a 47) | Um modo presencial de primeira classe. |
| **Bluedot** ([preços](https://www.bluedothq.com/pricing)) | Nuvem, com app desktop para Mac e Windows, webhooks e MCP. | US$14 a 39, sem rótulo claro de anual ou mensal | Expor as reuniões via **MCP** para outros agentes. |

Nenhum deles transcreve 100% local por padrão.

### Specs e PRD com IA

| Produto | O que faz | Preço | Ideias para copiar |
|---|---|---|---|
| **Kiro** (AWS) ([docs](https://kiro.dev/docs/specs/)) | IDE orientado a spec. Gera `requirements.md`, depois `design.md` (com diagramas de sequência) e depois `tasks.md`. | Grátis; Pro US$20; Pro+ US$40; Power US$200 (por créditos) | (a) Botão **Review** com comentários em trechos do documento, enviados à IA todos juntos. (b) As tarefas rodam em **ondas** montadas a partir do grafo de dependências. |
| **Tessl** ([blog](https://tessl.io/blog/tessl-launches-spec-driven-framework-and-registry/)) | Registro público de specs e skills, mais um framework (em beta fechado) que conecta aos agentes via MCP. | Não publicado | Um registro de specs de bibliotecas para o arquiteto consultar. |
| **ChatPRD** ([preços](https://www.chatprd.ai/pricing)) | Copiloto de PM que escreve PRDs e user stories. Nuvem. | Cerca de US$15 (3º, não confirmado) | Templates de PRD por tipo de produto. Não confirmei que gere PRD a partir de reunião. |

## 2. Open source

| Projeto | Licença | Stack | Estrelas | O que aproveitar |
|---|---|---|---|---|
| [Meetily](https://github.com/Zackriya-Solutions/meeting-minutes) | MIT | Tauri, Rust, Next.js | 33,5k | O mais próximo do seu app. Captura microfone e sistema ao mesmo tempo, com ducking e proteção contra clipping. Usa whisper.cpp com Vulkan no Windows, Parakeet em ONNX e LLM via Ollama ou Claude. O método de loopback no Windows não confirmei. A diarização é recurso PRO. |
| [anarlog (ex-Hyprnote; "Char" hoje é outro produto)](https://github.com/fastrepl/hyprnote) | MIT (comunidade) | Rust/GPUI, SQLite | 10,2k | Captura sem bot. Whisper local em lote no Windows, ainda beta. Tem CLI e MCP server. |
| [OpenWhispr](https://github.com/OpenWhispr/openwhispr) | MIT | **Electron**, React, TS, better-sqlite3, **whisper.cpp + sherpa-onnx + onnxruntime-node** | 13,4k | **A stack mais parecida com a sua.** Diarização ao vivo, impressão digital de voz entre reuniões e detecção automática de chamadas no Zoom e no Teams. |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Apache-2.0 | C++ com bindings | 16,6k | Diarização, identificação e verificação de falante. Pacote npm `sherpa-onnx-node`. |
| [Vibe](https://github.com/thewh1teagle/vibe) | MIT | Tauri, whisper.cpp | 8,4k | Diarização; o método não confirmei. Aceleração por GPU no Windows. |
| [Handy](https://github.com/cjpais/Handy) | MIT (a marca não é aberta) | Tauri v2 | 42,6k | **Silero VAD** antes do Whisper. Gerenciador de modelos (Whisper e Parakeet). |
| [Buzz](https://github.com/chidiwilliams/buzz) | MIT | Python/Qt | 23,5k | Junta whisper.cpp com Vulkan, `whisper_diarization` e `ctc_forced_aligner` (submódulos). |
| [WhisperX](https://github.com/m-bain/whisperX) | BSD-2 | Python, pyannote | 26,8k | Referência de alinhamento forçado por palavra e da função `assign_word_speakers`. Exige token do Hugging Face. |
| [Scriberr](https://github.com/rishikanthc/Scriberr) | MIT | Go, WhisperX, SQLite, PWA | 3,2k | Seguir o texto durante a reprodução, pular para o áudio clicando no texto, destaques e chat com o transcript. |
| [Screenpipe](https://github.com/mediar-ai/screenpipe) | **Licença comercial, código disponível** (evitar copiar código) | Tauri, Rust, SQLite FTS5 | 22,8k | Só ideias: busca FTS5 e API local. |
| [Amurex](https://github.com/thepersonalaicompany/amurex) | **AGPL-3.0** (evitar copiar código) | Extensão de Chrome | 2,9k | Resumo para quem entrou atrasado e e-mail de follow-up. |
| [Spec Kit](https://github.com/github/spec-kit) | MIT | Python/uv, scripts PowerShell | 155,6k | Fluxo em fases: constitution, specify, plan, tasks, implement, converge. A **constitution** guarda os princípios do projeto. |
| [BMAD-METHOD](https://github.com/bmad-code-org/BMAD-METHOD) | MIT (nome é marca registrada) | Prompts e agentes | 56,7k | Personas nomeadas por etapa e dois caminhos: Fast Lane e Full Depth. |
| [cc-sdd](https://github.com/gotalab/cc-sdd) | MIT | Skills para Claude Code, Codex e OpenCode | 3,8k | **Requisitos em EARS** com critérios de aceite, `design.md` com Mermaid, `roadmap.md` quando há várias specs, e "steering" (o que faz não confirmei). |
| [Agent OS](https://github.com/buildermethods/agent-os) | MIT | Prompts | 5,7k | Extrai padrões do código para documentos de standards e injeta os que importam em cada spec. |

## 3. T3 Code

Fontes: [repositório](https://github.com/pingdotgg/t3code) e [t3.codes](https://t3.codes).

- **O que é:** um painel de controle open source para agentes de código (Claude Code, Codex, OpenCode e qualquer agente ACP). Usa a assinatura que a pessoa já tem: "No keys resold".
- **Licença e tamanho:** MIT, só para o código; nome e marca não são liberados. 100,8k estrelas.
- **Stack** (deduzida dos arquivos do repo): monorepo pnpm, TypeScript, Vite, partes nativas em Rust e apps para iOS e Android.
- **Padrões de UI confirmados:**
  - a unidade é a **thread**;
  - dá para trocar de modelo no meio da thread e passar o trabalho de um agente para outro;
  - cada thread tem a sua **git worktree ou branch**;
  - revisão de diff inline antes do push, e commit, push e PR com um clique (⌘⏎);
  - a mesma thread aparece no desktop e no celular, inclusive para aprovar comandos pelo celular.
- **Não confirmado nas páginas:** layout de sidebar, agrupamento por projeto e modo plano.

## 4. Lacuna de mercado

Os note-takers param na ata e nas tarefas, e quase todos processam na nuvem. Os locais (Meetily, anarlog, OpenWhispr) também param no resumo. As ferramentas de spec (Kiro, Spec Kit, cc-sdd, BMAD) começam de um prompt digitado, nunca de uma reunião gravada, e são pensadas para quem programa.

Não achei nenhum produto que faça a cadeia inteira: **gravação presencial ou online, transcrição e diarização locais, ata, documento formal de requisitos e regras de negócio aprovado por humano (PDF assinado), arquiteto com diagrama, decisões e chokepoints, e por fim roadmap e ADRs versionados em git**, tudo local e usando a assinatura de IA do usuário.

O diferencial é ligar cada requisito e cada ADR ao trecho da reunião que o originou. Isso dá uma trilha de auditoria que vai da fala do cliente até a decisão técnica.

## Top 8 ideias para aproveitar

1. **Captura e pipeline do OpenWhispr** (Electron, whisper.cpp, sherpa-onnx-node, impressão digital de voz entre reuniões), somada à captura microfone + sistema do Meetily com ducking e anticlipping. Fase **3**.
2. **Silero VAD antes do Whisper** (Handy) e redução de ruído antes de transcrever (ideia do Krisp). Fase **3**.
3. **Notas manuais completadas pelo transcript** (Granola): o que o usuário escreveu durante a reunião serve de âncora para a ata. Fase **4**.
4. **Requisitos em EARS com critérios de aceite** (cc-sdd) dentro do documento formal. Isso deixa as regras testáveis e alimenta o eval. Fase **4**.
5. **Revisão por comentários em trechos, enviados em lote** (Kiro Review) antes de gerar o PDF de aprovação. Fase **4**.
6. **Constitution e standards do projeto** (Spec Kit e Agent OS), lidos pelo arquiteto antes de decidir. Mais `design.md` com Mermaid (cc-sdd). Fase **5**.
7. **Thread com worktree ou branch, troca de modelo e repasse entre agentes** (T3 Code), com cada etapa num chat próprio e artefatos commitados com um clique. Fases **1 e 2**.
8. **`roadmap.md` a partir de várias specs e tarefas em ondas por dependência** (cc-sdd e Kiro), mais personas por etapa e os caminhos Fast Lane e Full Depth (BMAD). Fase **6**.

**Cuidados de licença:** não copie código do Screenpipe (licença comercial) nem do Amurex (AGPL). O WhisperX exige aceitar os termos do modelo pyannote. Fora esses, todos os projetos citados são MIT, BSD ou Apache.


## 5. Atualização de 23/12/2026

Pesquisa feita para montar o [backlog](../roadmap/backlog.md). "(3º)" é dado lido só em site de terceiro ou em resumo de busca, sem conferir na fonte.

### O que mudou no mercado

- **O Google entrou no nicho local.** O AI Edge Foresight, anunciado em outubro de 2026, faz notas offline, só no Mac com Apple Silicon ([TechCrunch](https://techcrunch.com/2026/10/08/google-releases-a-new-local-first-granola-competitor/)). No Windows, o espaço continua aberto.
- **Gravar sem bot virou o padrão.** O Fathom lançou o modo sem bot em abril de 2026 ([TechCrunch](https://techcrunch.com/2026/04/15/fathom-adds-a-bot-less-meeting-mode-in-a-bid-to-take-on-granola/)); Otter e Fireflies também têm um (3º). Isso já não diferencia o Lintel.
- **O que os usuários do Granola pedem** ([lista oficial](https://docs.granola.ai/help-center/feature-requests)): mais idiomas, editar a transcrição, início automático, guardar o áudio, modelo padrão, pastas e exportação automática. O Lintel já guarda o áudio; editar a transcrição e o início automático estão no backlog.
- **Nomes dos falantes no Granola** ([ajuda](https://docs.granola.ai/help-center/taking-notes/speaker-attribution)): lidos da interface do Meet, do Zoom e do Teams pela API de acessibilidade, no Mac e no Windows.
- **Privacidade virou processo.** Há ações nos EUA contra Fireflies, Otter (3º) e Granola. A do Granola (30/7/2026) alega captura sem aviso e treino com os dados por padrão; são alegações, sem decisão ([análise do escritório btlaw](https://btlaw.com/en/insights/alerts/2026/what-the-granola-class-action-means-for-companies-building-and-deploying-conversation-capture-tools)).

### Transcrição e falantes

- **Parakeet v3 em português:** WER (percentual de palavras erradas) de 4,76% no FLEURS e 7,50% no MLS, segundo a [página do modelo](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3). No MLS, o Whisper large-v3 faz 5,96% ([artigo da NVIDIA](https://arxiv.org/pdf/2509.14128)) (3º).
- **Parakeet v3, Whisper large-v3-turbo e Qwen3-ASR 1.7B em pt-BR:** médias de 13,64%, 13,51% e 13,64% em três bases, num [teste único de uma pessoa](https://huggingface.co/Daniel178452/parakeet-tdt-0.6b-v3-gguf) com o Parakeet comprimido (3º). É empate: não há motivo, hoje, para trocar o modelo da ADR-0026.
- **Podcast em português, fala solta:** Whisper large-v3 com 20,91% e Parakeet v3 com 23,30% ([Tagarela](https://arxiv.org/pdf/2603.15326)) (3º).
- **Diarização:** o pyannote community-1 (CC-BY-4.0, com aceite de termos) e o Nemotron 3 Diarization (até 8 falantes, licença OpenMDW-1.1, [artigo](https://arxiv.org/abs/2611.12246)) são os candidatos. O suporte ao Nemotron no sherpa-onnx estava aberto em 23/12 ([#4032](https://github.com/k2-fsa/sherpa-onnx/pull/4032), [#4119](https://github.com/k2-fsa/sherpa-onnx/pull/4119)).

### Requisitos, specs e código

- **Pontuar por trecho, não pela reunião inteira:** no [Inter2US](https://arxiv.org/html/2510.08622), casar cada história com o trecho da entrevista deu F1 de 0,841, contra 0,489 com a transcrição inteira. Ele mede fidelidade (história com trecho que a apoia) e cobertura (trecho com história que o atende).
- **Perguntas que faltaram:** guiado por erros comuns de entrevistador, o GPT-4o fez perguntas melhores que as humanas ([estudo](https://arxiv.org/abs/2507.02858)). Já conduzir a entrevista sozinho ainda vai mal ([ReqElicitGym](https://arxiv.org/html/2602.18306)) (3º). Ou seja: a IA sugere, a pessoa pergunta.
- **A crítica às specs é que elas envelhecem** ([site do Martin Fowler](https://www.martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html), [artigo](https://arxiv.org/html/2602.00180)). O [OpenSpec](https://github.com/Fission-AI/OpenSpec) responde com **deltas**: cada mudança descreve só o que entra, muda e sai, e é incorporada à spec ao ser arquivada.

### Repositórios conferidos na API do GitHub em 23/12/2026

| Projeto | Licença | Estrelas | O que aproveitar |
|---|---|---|---|
| [OpenSpec](https://github.com/Fission-AI/OpenSpec) | MIT | 77.684 | Mudança como delta sobre a spec vigente |
| [LikeC4](https://github.com/likec4/likec4) | MIT | 6.628 | Várias vistas C4 de um modelo só |
| [Structurizr](https://github.com/structurizr/structurizr) | Apache-2.0 | 627 | Idem, com exportação para Mermaid e PlantUML |
| [node-llama-cpp](https://github.com/withcatai/node-llama-cpp) | MIT | 2.220 | Modelo de linguagem local dentro do Node |
| [sqlite-vec](https://github.com/asg017/sqlite-vec) | Apache-2.0 | 8.318 | Busca por sentido no SQLite; sem commit desde maio de 2026 |
| [loopback-capture](https://github.com/WerdoxDev/loopback-capture) | MIT | 14 | Captura do áudio de um processo só; projeto pequeno, serve mais de referência |
| [claude-agent-acp](https://github.com/agentclientprotocol/claude-agent-acp) | Apache-2.0 | 2.883 | Exemplo de adaptador ACP, o protocolo comum entre editores e agentes |
| [electron/llm](https://github.com/electron/llm) | não identificada pela API | 100 | Só ideias, até a licença ser confirmada |
