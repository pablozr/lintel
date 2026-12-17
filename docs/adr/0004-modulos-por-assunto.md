# 0004. Módulos por assunto, hexagonal dentro, regras checadas

Estado: aceita
Data: 2026-12-14

## Contexto
Uma pasta `core/` única com dezenas de arquivos soltos fica difícil de navegar, e os agentes de código se perdem nela. A troca de peças (três agentes, transcrição local ou outra) pede portas e adaptadores.

## Decisão
- `src/main/modules/<assunto>/` com `domain/`, `usecases/`, `ports/`, `adapters/`, `<assunto>.ipc.ts` e `index.ts`.
- Assuntos iniciais: `projects`, `meetings`, `workflow`, `artifacts`.
- A infraestrutura comum fica em `src/main/platform/` (db, git, settings, logging).
- A montagem fica em `src/main/app/container.ts`, o único lugar que instancia adapters.
- Regras:
  1. `domain` e `usecases` não importam `electron`, SDKs, `better-sqlite3`, `fs` nem `child_process`.
  2. Um módulo importa outro só pelo `index.ts` dele.
  3. Um caso de uso por arquivo, com nome em verbo e objeto.
- O renderer usa `features/<assunto>/{pages,components,data}`.
- O dependency-cruiser checa as regras 1 e 2 no CI.

## Alternativas consideradas
- Camadas globais (`domain/`, `usecases/` na raiz): espalham um assunto por 4 pastas.
- Sem regra automática: a arquitetura apodrece sem ninguém notar.

## Consequências
- O workflow é testável com adapters falsos, sem Electron e sem gastar assinatura.
- Tem mais pastas e arquivos pequenos. O custo é aceitável pela navegação.
