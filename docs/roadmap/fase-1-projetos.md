# Fase 1: Projetos e threads

Estado: pronta
Depende de: 0
ADRs: 0008, 0018, 0021, 0024

## Objetivo
Criar, abrir e listar projetos. Cada projeto é uma pasta com git, aparece como thread na barra lateral e mostra o stepper das etapas (ainda sem nada dentro).

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [x] Módulo `projects`: criar (nome e pasta-raiz), listar, abrir, renomear e arquivar.
- [x] Criar um projeto faz `git init` e escreve a estrutura inicial: `reunioes/`, `ata/`, `requisitos/`, `arquitetura/`, `roadmap/`, `adr/`, `projeto.yaml` e um `.gitignore` que ignora o áudio (`reunioes/**/*.wav`, ADR-0018).
- [x] `platform/db`: SQLite (`node:sqlite`, ADR-0024) com migrations, usado como índice (projetos, etapas, estado e sessões). O que vale é a pasta (ADR-0008).
- [x] `platform/git`: commit com mensagem padrão e tag.
- [x] `platform/jobs`: fila durável no SQLite com estado, progresso, checkpoint e retomada ao abrir o app (ADR-0021). Nesta fase só com um job falso de teste; os jobs reais entram nas fases 2 e 3a.
- [x] Consultar a etapa do job ativo sem desserializar as palavras da transcrição. Com 28.800 palavras, a mediana por consulta passou de 14,53 para 0,09 ms.
- [x] Reconstruir o índice a partir das pastas, caso o SQLite seja apagado.
- [x] Tela: barra lateral com os projetos e, ao abrir um, o stepper das etapas (Reuniões → Ata → Requisitos → Arquitetura → Roadmap e ADRs), todas "não iniciadas".
- [x] Configurações: pasta-raiz padrão dos projetos.
- [x] Thread do projeto no estilo T3 Code: a barra lateral lista projetos e, dentro de cada um, as etapas como threads, com o estado de cada uma (rodando, esperando você, aprovada).
- [x] Histórico de versões por etapa (os commits da pasta), com "voltar para esta versão" como um commit novo, nunca reescrevendo o histórico.
- [x] Checagem de pré-requisitos ao abrir: o git está instalado? Se não estiver, mostra um aviso com o link.

## Fica fora
- Gravação, agentes e chat.
- Importar projeto de outra máquina (backlog).
- Worktree ou branch por experimento ("e se o arquiteto tentasse outra abordagem?"): fica para o backlog, porque o fluxo é linear com portões.

## Entregáveis
- Os casos de uso de `projects` com testes usando um store falso.
- O adapter `git-project-store` com teste de integração numa pasta temporária.

## Pronto quando
- [x] Criar um projeto pela UI gera a pasta com a estrutura e um commit inicial (`git log` mostra).
  Evidência: `npm run smoke`, passo `criar`, clica em "Novo projeto" e "Criar projeto" na tela e lê `gitLog: ["projeto: cria \"Projeto do smoke\""]`; a estrutura e o `.gitignore` estão em `git-project-store.test.ts`.
- [x] Fechar e abrir o app mantém a lista.
  Evidência: `npm run smoke`, passo `reabrir`: `sidebar: ["Projeto do smoke"]`.
- [x] Apagar o `.sqlite` e abrir o app reconstrói a lista a partir das pastas.
  Evidência: `npm run smoke`, passo `reconstruir` (o script apaga `lintel.sqlite`, `-wal` e `-shm` antes): `sidebar: ["Projeto do smoke"]`.
- [x] Os testes dos casos de uso rodam sem Electron.
  Evidência: `npx vitest run src/main/modules/projects` passa com store e índice falsos (`usecases/projects.test.ts`), e o `lint:deps` bloqueia `electron` e `node:sqlite` em `domain` e `usecases`.
- [x] Um job falso interrompido (app fechado no meio) retoma do checkpoint ao reabrir.
  Evidência: `npm run smoke`: no passo `criar`, o app sai com o job `rodando` e `checkpoint: {done: 3}`; no passo `reabrir`, ele retoma no passo 4 e termina `pronto`. O "continuar depois" e o "cancelar" estão em `sqlite-job-queue.test.ts`.

## Notas para o agente
- O Claude Code no Windows já exige o Git for Windows, então dá para assumir que o git existe e só checar.
- Referência de UX da barra lateral e das threads: T3 Code (MIT), ver `docs/pesquisa/mercado.md`.
- O banco é o `node:sqlite` do próprio Electron (ADR-0024): não há módulo nativo para recompilar.
- `LINTEL_USER_DATA` troca a pasta de dados, para o dev e o smoke não mexerem nos projetos de verdade. `LINTEL_SMOKE_SCREENSHOT=<pasta>` guarda a tela de cada passo do smoke.
