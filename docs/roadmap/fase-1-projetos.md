# Fase 1: Projetos e threads

Estado: não iniciada
Depende de: 0
ADRs: 0008, 0018, 0021

## Objetivo
Criar, abrir e listar projetos. Cada projeto é uma pasta com git, aparece como thread na barra lateral e mostra o stepper das etapas (ainda sem nada dentro).

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [ ] Módulo `projects`: criar (nome e pasta-raiz), listar, abrir, renomear e arquivar.
- [ ] Criar um projeto faz `git init` e escreve a estrutura inicial: `reunioes/`, `ata/`, `requisitos/`, `arquitetura/`, `roadmap/`, `adr/`, `projeto.yaml` e um `.gitignore` que ignora o áudio (`reunioes/**/*.wav`, ADR-0018).
- [ ] `platform/db`: SQLite (better-sqlite3) com migrations, usado como índice (projetos, etapas, estado e sessões). O que vale é a pasta (ADR-0008).
- [ ] `platform/git`: commit com mensagem padrão e tag.
- [ ] `platform/jobs`: fila durável no SQLite com estado, progresso, checkpoint e retomada ao abrir o app (ADR-0021). Nesta fase só com um job falso de teste; os jobs reais entram nas fases 2 e 3a.
- [ ] Reconstruir o índice a partir das pastas, caso o SQLite seja apagado.
- [ ] Tela: barra lateral com os projetos e, ao abrir um, o stepper das etapas (Reuniões → Ata → Requisitos → Arquitetura → Roadmap e ADRs), todas "não iniciadas".
- [ ] Configurações: pasta-raiz padrão dos projetos.
- [ ] Thread do projeto no estilo T3 Code: a barra lateral lista projetos e, dentro de cada um, as etapas como threads, com o estado de cada uma (rodando, esperando você, aprovada).
- [ ] Histórico de versões por etapa (os commits da pasta), com "voltar para esta versão" como um commit novo, nunca reescrevendo o histórico.
- [ ] Checagem de pré-requisitos ao abrir: o git está instalado? Se não estiver, mostra um aviso com o link.

## Fica fora
- Gravação, agentes e chat.
- Importar projeto de outra máquina (backlog).
- Worktree ou branch por experimento ("e se o arquiteto tentasse outra abordagem?"): fica para o backlog, porque o fluxo é linear com portões.

## Entregáveis
- Os casos de uso de `projects` com testes usando um store falso.
- O adapter `git-project-store` com teste de integração numa pasta temporária.

## Pronto quando
- [ ] Criar um projeto pela UI gera a pasta com a estrutura e um commit inicial (`git log` mostra).
- [ ] Fechar e abrir o app mantém a lista.
- [ ] Apagar o `.sqlite` e abrir o app reconstrói a lista a partir das pastas.
- [ ] Os testes dos casos de uso rodam sem Electron.
- [ ] Um job falso interrompido (app fechado no meio) retoma do checkpoint ao reabrir.

## Notas para o agente
- O Claude Code no Windows já exige o Git for Windows, então dá para assumir que o git existe e só checar.
- Referência de UX da barra lateral e das threads: T3 Code (MIT), ver `docs/pesquisa/mercado.md`.
- O better-sqlite3 é um módulo nativo: rode o `electron-rebuild` (ou o `install-app-deps` do electron-builder) no build.
