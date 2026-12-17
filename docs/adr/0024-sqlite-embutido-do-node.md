# 0024. Usar o SQLite embutido do Node (`node:sqlite`) no lugar do better-sqlite3

Estado: aceita
Data: 2026-12-17

## Contexto
A fase 1 previa o better-sqlite3 para o índice e a fila de jobs (ADR-0008, ADR-0021). Ele é um módulo nativo: precisa de `electron-rebuild` a cada versão do Electron e entra no pacote como uma DLL sem assinatura. Nesta máquina, o Smart App Control já barra o instalador sem assinatura de vez em quando (`docs/guias/smart-app-control.md`); uma DLL nativa a mais é mais um arquivo que ele pode barrar.

O Electron 45 traz o Node 24, que tem o `node:sqlite` (`DatabaseSync`) estável o bastante para o nosso uso: SQLite 3.54 com FTS5, API síncrona, transações e `PRAGMA user_version` funcionando. Conferido rodando dentro do Electron 45.8.1.

## Decisão
- O SQLite do app é o `node:sqlite`, aberto só em `platform/db`. As migrations ficam em `platform/db/migrations.ts`, numeradas pelo `PRAGMA user_version`.
- Nenhum módulo nativo para banco: sai o better-sqlite3, o `electron-rebuild` e a nota sobre ele na fase 1.
- `domain` e `usecases` não importam `node:sqlite`; a regra `domain-e-usecases-sem-infra` do dependency-cruiser bloqueia o import (ADR-0004).

## Alternativas consideradas
- better-sqlite3: mais maduro e um pouco mais rápido, mas é módulo nativo (rebuild por versão do Electron, DLL sem assinatura no pacote).
- sql.js (WASM): sem módulo nativo, mas guarda o banco em memória e grava o arquivo inteiro a cada mudança; uma queda no meio perde a fila de jobs.

## Consequências
- O build não compila nada nativo para o banco, e o pacote não leva DLL a mais.
- O `node:sqlite` ainda é marcado como experimental pelo Node e imprime um aviso. Se a API mudar numa versão do Electron, o ajuste fica só em `platform/db`.
- Os testes rodam no Node 24 do sistema, que tem o mesmo `node:sqlite`; não precisam do Electron.
