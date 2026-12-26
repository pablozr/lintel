<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/capa-escura.webp">
  <img alt="Lintel. Da reunião ao roadmap. Você aprova cada etapa." src="docs/assets/capa-clara.webp" width="100%">
</picture>

<p align="center">
  <strong>Português</strong> | <a href="README.en.md">English</a>
</p>

<p align="center">
  <img alt="Status: em desenvolvimento" src="https://img.shields.io/badge/status-em%20desenvolvimento-E2AA52?labelColor=1D1F21">
  <a href="https://github.com/pablozr/lintel/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/pablozr/lintel?label=release&amp;labelColor=1D1F21&amp;color=1E6B5D"></a>
  <a href="https://github.com/pablozr/lintel/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/pablozr/lintel/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Plataforma: Windows 10 e 11" src="https://img.shields.io/badge/plataforma-Windows%2010%20%7C%2011-155247?labelColor=1D1F21">
  <a href="LICENSE"><img alt="Licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-1E6B5D.svg?labelColor=1D1F21"></a>
</p>

O Lintel é um app desktop para Windows. Ele grava a reunião, transcreve no próprio notebook e leva o projeto por etapas com agentes de IA: ata, requisitos, arquitetura, roadmap e ADRs. Cada etapa passa por um portão humano antes da próxima começar.

> [!WARNING]
> **Em desenvolvimento.** O caminho da reunião até o roadmap já funciona no código deste repositório, mas faltam testes com gente e máquinas diferentes. A última versão publicada (v0.0.4) ainda não tem projetos nem reuniões: para experimentar hoje, [rode pelo código](docs/guias/primeiros-passos.md#rodar-pelo-código).

> *Lintel* é a viga sobre a porta: segura tudo o que vem em cima. A reunião aprovada segura os requisitos, que seguram a arquitetura, que segura o roadmap.

## Sumário

- [O problema](#o-problema)
- [O que o Lintel faz](#o-que-o-lintel-faz)
- [Princípios](#princípios)
- [Como funciona](#como-funciona)
- [Estado atual](#estado-atual)
- [Arquitetura](#arquitetura)
- [Instalação](#instalação)
- [Desenvolvimento](#desenvolvimento)
- [Documentação](#documentação)
- [Privacidade](#privacidade)
- [Contribuir](#contribuir)
- [Agradecimentos](#agradecimentos)
- [Licença](#licença)

## O problema

Um projeto começa numa reunião. O cliente explica a demanda, alguém anota o que consegue e, semanas depois, ninguém lembra de onde veio aquela regra de negócio.

As ferramentas que existem resolvem metade do caminho:

- Os note-takers (Otter, Fireflies, Granola e outros) param na ata e nas tarefas. Quase todos processam o áudio na nuvem.
- Os note-takers locais (Meetily, OpenWhispr, anarlog) também param no resumo.
- As ferramentas de spec (Kiro, Spec Kit, cc-sdd, BMAD) começam de um prompt digitado, nunca de uma reunião gravada.

Nenhuma liga o requisito à fala que o originou. A análise completa está em [docs/pesquisa/mercado.md](docs/pesquisa/mercado.md).

## O que o Lintel faz

Um app desktop para Windows que leva o projeto por etapas, cada uma com um portão humano:

1. **Reunião.** Grava microfone e áudio do sistema em trilhas separadas. Funciona em reunião online, presencial ou híbrida.
2. **Transcrição.** Transcreve no próprio notebook com o Parakeet e separa os falantes, os dois pelo sherpa-onnx. Reconhece vozes de reuniões anteriores.
3. **Ata.** Gera a ata a partir da transcrição.
4. **Requisitos.** Escreve requisitos e regras de negócio em [EARS](docs/adr/0016-requisitos-ears-e-rastreabilidade.md), com critério de aceite e a origem na reunião (data, tempo e falante). Exporta um PDF para aprovação.
5. **Arquitetura.** Um arquiteto propõe diagrama, decisões e chokepoints, e debate com você no chat.
6. **Roadmap e ADRs.** Gera o roadmap em fases e as ADRs no mesmo formato deste repositório, prontos para outros devs e agentes de código.

Os agentes rodam pelo login que você já tem: Claude Code, Codex ou OpenCode, por assinatura ou chave de API. O app não guarda credenciais.

## Princípios

- **Local primeiro.** Gravação, transcrição, diarização e o índice ficam no notebook. Não há servidor nem conta ([ADR-0001](docs/adr/0001-desktop-electron-sem-servidor.md)).
- **O áudio nunca sai do notebook.** Nenhum serviço de transcrição na nuvem ([ADR-0009](docs/adr/0009-transcricao-local-whisper.md)). O áudio também fica fora do git e do pacote exportado ([ADR-0018](docs/adr/0018-audio-bruto-fora-do-git.md)).
- **O texto vai para o provedor que você escolher.** A transcrição, a ata e os requisitos são enviados ao Claude, ao Codex ou ao OpenCode. Nos planos de consumidor, o provedor pode usar esses dados para treino se você não desligar essa opção na sua conta. O app avisa isso antes de conectar um provedor e não tem como controlar a configuração da conta ([ADR-0017](docs/adr/0017-aviso-de-dados-aos-provedores.md)).
- **Portões humanos.** O código define a ordem das etapas. A etapa seguinte só usa a versão aprovada da anterior. Mudar uma etapa aprovada marca as seguintes como desatualizadas ([ADR-0005](docs/adr/0005-workflow-com-portoes.md)).
- **Rastreabilidade.** Cada requisito cita o trecho da reunião. Cada decisão de arquitetura cita os requisitos que atende. Cada fase do roadmap e cada ADR citam requisitos e decisões. Uma checagem automática percorre a cadeia nos dois sentidos ([ADR-0016](docs/adr/0016-requisitos-ears-e-rastreabilidade.md)).
- **A pasta é a fonte da verdade.** Cada projeto é uma pasta com git, com artefatos em markdown, YAML e JSON. Cada etapa gera um commit e cada aprovação gera uma tag ([ADR-0008](docs/adr/0008-pasta-git-fonte-da-verdade.md)).

## Como funciona

```mermaid
flowchart LR
  rec[Reunião<br/>mic + sistema] --> tr[Transcrição local<br/>Parakeet + sherpa-onnx]
  tr --> ata[Ata]
  ata --> g1{Aprovação}
  g1 --> req[Requisitos EARS<br/>+ PDF]
  req --> g2{Aprovação}
  g2 --> arq[Arquitetura<br/>+ diagrama]
  arq --> g3{Aprovação}
  g3 --> rm[Roadmap + ADRs]
  rm -. cita .-> req
  req -. cita a fala .-> tr
```

- Tudo à esquerda da ata roda no notebook. Da ata em diante, o texto vai ao provedor de IA escolhido.
- A aprovação acontece fora do app. Você exporta o PDF, recebe o ok pelo canal que quiser e marca como aprovado. O app grava quem aprovou e cria a tag git ([ADR-0011](docs/adr/0011-aprovacao-fora-do-app.md)).
- Cada etapa só escreve na sua pasta ([ADR-0020](docs/adr/0020-escopo-de-escrita-por-etapa.md)). Trabalho longo (transcrição, agentes) vira um job com estado salvo e retomada ([ADR-0021](docs/adr/0021-jobs-com-estado-e-retomada.md)).

O caminho do áudio até a transcrição com falantes está detalhado no [guia de diarização](docs/guias/diarizacao.md).

## Estado atual

| Fase | Nome | Estado |
|---|---|---|
| 0 | [Fundação e entrega](docs/roadmap/fase-0-fundacao.md) | pronta |
| 1 | [Projetos e threads](docs/roadmap/fase-1-projetos.md) | pronta |
| 2 | [Provedores de IA: três adapters e skills](docs/roadmap/fase-2-agentes.md) | em andamento |
| 3a | [Gravação e transcrição local](docs/roadmap/fase-3a-gravacao.md) | em andamento |
| UI | [Interface do DESIGN.md](docs/roadmap/fase-ui-interface.md) | pronta |
| 3b | [Falantes e impressão de voz](docs/roadmap/fase-3b-falantes.md) | em andamento |
| 4 | [Ata, requisitos, aprovação e eval](docs/roadmap/fase-4-requisitos.md) | em andamento |
| 5 | [Arquiteto e vista do diagrama](docs/roadmap/fase-5-arquiteto.md) | pronta |
| 6 | [Roadmap e ADRs do projeto](docs/roadmap/fase-6-roadmap-adrs.md) | pronta |

Nas fases em andamento, o código está feito e faltam os testes manuais. O estado oficial de cada fase fica em [docs/roadmap/README.md](docs/roadmap/README.md). O que vem depois do MVP está no [backlog](docs/roadmap/backlog.md). Mac e Linux estão no backlog.

## Arquitetura

| Peça | Escolha | ADR |
|---|---|---|
| App | Electron, sem servidor | [0001](docs/adr/0001-desktop-electron-sem-servidor.md) |
| Linguagem | Node/TypeScript ponta a ponta | [0002](docs/adr/0002-typescript-ponta-a-ponta.md) |
| Interface | Angular no renderer, IPC tipado via preload | [0003](docs/adr/0003-angular-e-ipc-tipado.md) |
| Código | Módulos por assunto, hexagonal dentro, regras checadas no CI | [0004](docs/adr/0004-modulos-por-assunto.md) |
| Agentes | Claude Agent SDK, Codex SDK e OpenCode SDK atrás de um `AgentPort` | [0006](docs/adr/0006-agentes-por-assinatura.md), [0022](docs/adr/0022-chave-de-api-como-saida.md) |
| Skills | `SKILL.md` como fonte única, portável entre os três agentes | [0007](docs/adr/0007-skills-portaveis.md) |
| Transcrição | Parakeet via sherpa-onnx na versão final; whisper.cpp no rascunho ao vivo e na detecção de fala | [0009](docs/adr/0009-transcricao-local-whisper.md), [0026](docs/adr/0026-passada-final-parakeet.md) |
| Falantes | Trilhas separadas, sherpa-onnx, VAD e impressão de voz | [0010](docs/adr/0010-falantes-por-trilhas.md), [0015](docs/adr/0015-pipeline-de-audio-e-impressao-de-voz.md), [0019](docs/adr/0019-preparacao-eco-e-relogio-unico.md) |
| Diagramas | Mermaid restrito e YAML como dados, render próprio | [0012](docs/adr/0012-diagrama-dados-e-render-proprio.md) |
| Distribuição | Instalador NSIS e atualização automática pelo GitHub Releases | [0013](docs/adr/0013-distribuicao-github-releases.md), [0023](docs/adr/0023-codigo-aberto-mit.md) |
| Qualidade | Eval pequeno, com gabarito escrito antes | [0014](docs/adr/0014-eval-pequeno-e-confiavel.md) |

O código do main fica em `src/main/modules/<assunto>/{domain,usecases,ports,adapters}`. Os assuntos iniciais são `projects`, `meetings`, `workflow` e `artifacts`. A lista completa de decisões está em [docs/adr/](docs/adr/). O design da interface está em [DESIGN.md](DESIGN.md).

## Instalação

Baixe o `Lintel-Setup-<versão>.exe` da [última release](https://github.com/pablozr/lintel/releases/latest) e execute. Depois disso, o app se atualiza sozinho. O guia [Primeiros passos](docs/guias/primeiros-passos.md) leva da instalação à primeira ata, com uma reunião de exemplo.

Para rodar, você precisa de:

- Windows 10 ou 11.
- [Git for Windows](https://gitforwindows.org/). O app usa o git do sistema.
- Pelo menos um CLI de agente instalado e logado: [Claude Code](https://docs.anthropic.com/en/docs/claude-code), [Codex](https://github.com/openai/codex) ou [OpenCode](https://opencode.ai). A tela inicial mostra os comandos.

Os modelos de voz (cerca de 0,9 GB) não vêm no instalador: baixe pela tela inicial, ou o app baixa na primeira transcrição.

> [!NOTE]
> O instalador não é assinado ([ADR-0013](docs/adr/0013-distribuicao-github-releases.md)). Na primeira instalação, o Windows mostra o aviso do SmartScreen: "Mais informações" e depois "Executar assim mesmo". Com o Smart App Control do Windows 11 ligado, o Windows pode bloquear o instalador ou o app sem esse botão: veja o [contorno](docs/guias/smart-app-control.md).

## Desenvolvimento

Precisa do Node.js 22 ou mais novo.

```sh
npm install          # instala as dependências
npm run fetch:whisper  # baixa o whisper.cpp, usado na transcrição
npm run dev          # abre o app em modo dev
npm test             # testes unitários (vitest)
npm run typecheck    # checagem de tipos
npm run lint         # ESLint
npm run lint:deps    # regras de dependência da ADR-0004 (dependency-cruiser)
npm run build        # compila renderer, main e preload
npm run smoke        # abre o app compilado e confere o isolamento do renderer
npm run dist         # gera o instalador NSIS
```

O eval das etapas de agente (`npm run eval -- --etapa <nome>`) não roda no CI, porque gasta assinatura. Veja [docs/evals/README.md](docs/evals/README.md).

## Documentação

| Documento | O que tem |
|---|---|
| [Roadmap](docs/roadmap/README.md) | Fases, o que entra em cada uma e quando ela está pronta. |
| [Decisões (ADRs)](docs/adr/) | Cada escolha de arquitetura, com contexto e consequências. |
| [DESIGN.md](DESIGN.md) | Tokens, componentes e regras da interface. |
| [Primeiros passos](docs/guias/primeiros-passos.md) | Da instalação à primeira ata. |
| [Guia de diarização](docs/guias/diarizacao.md) | Do áudio gravado até a transcrição com falantes. |
| [Smart App Control](docs/guias/smart-app-control.md) | Como instalar com o Smart App Control ligado. |
| [Eval](docs/evals/README.md) | Como medir a qualidade das etapas de agente. |
| [Pesquisa de mercado](docs/pesquisa/mercado.md) | Ferramentas parecidas e referências open source. |
| [CONTRIBUTING.md](CONTRIBUTING.md) | O fluxo por fases e as regras do código. |

## Privacidade

- O áudio das reuniões fica no notebook. Os WAVs ficam na pasta do projeto, mas o `.gitignore` do projeto os ignora, e o pacote exportado não leva áudio.
- As impressões de voz são dado biométrico. Ficam em `%APPDATA%/Lintel`, nunca na pasta do projeto.
- A transcrição, a ata e os requisitos vão para o provedor de IA que você conectar, sob os termos da sua conta. Recomendamos desligar o uso dos dados para treino na página de privacidade do provedor. Com chave de API, o uso é cobrado por token na sua conta.
- O app não guarda senha, token nem chave de API. Quem resolve a credencial é o CLI do agente ou a variável de ambiente.
- Não há servidor do Lintel. Não existe conta para criar nem lugar para onde os seus projetos sejam enviados.

## Contribuir

O projeto segue um fluxo por fases, com ADRs que valem como regra. Leia o [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir um PR. Para bugs e ideias, use as [issues](https://github.com/pablozr/lintel/issues).

## Agradecimentos

O Lintel se apoia em projetos abertos, e aprendeu com outros:

- [whisper.cpp](https://github.com/ggml-org/whisper.cpp): transcrição local.
- [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx): diarização e identificação de falante.
- [Silero VAD](https://github.com/snakers4/silero-vad): detecção de fala antes do Whisper.
- [OpenWhispr](https://github.com/OpenWhispr/openwhispr): a stack mais parecida (Electron, whisper.cpp, sherpa-onnx) e a impressão de voz entre reuniões.
- [Meetily](https://github.com/Zackriya-Solutions/meeting-minutes): captura de microfone e sistema ao mesmo tempo.
- [Handy](https://github.com/cjpais/Handy): VAD antes do Whisper e gerenciamento de modelos.
- [WhisperX](https://github.com/m-bain/whisperX): referência de alinhamento por palavra e atribuição de falante.
- [T3 Code](https://github.com/pingdotgg/t3code): threads, troca de agente e uso das assinaturas que a pessoa já tem.
- [cc-sdd](https://github.com/gotalab/cc-sdd), [Spec Kit](https://github.com/github/spec-kit) e [Kiro](https://kiro.dev): requisitos em EARS e fluxo guiado por spec.
- [anarlog (ex-Hyprnote)](https://github.com/fastrepl/hyprnote), [Buzz](https://github.com/chidiwilliams/buzz) e [Scriberr](https://github.com/rishikanthc/Scriberr): ideias de captura e de leitura de transcrição.

Código copiado de projetos MIT mantém o aviso de licença original ([ADR-0023](docs/adr/0023-codigo-aberto-mit.md)).

## Licença

[MIT](LICENSE).
