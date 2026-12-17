# 0003. Angular no renderer e IPC tipado via preload

Estado: aceita
Data: 2026-12-14

## Contexto
O renderer é uma página web. Se ela tiver acesso direto ao Node, qualquer conteúdo injetado (markdown de agente, por exemplo) ganha acesso ao sistema. Main e renderer precisam de um contrato claro, como uma API.

## Decisão
- Angular no renderer.
- `contextIsolation: true`, `nodeIntegration: false` e `sandbox: true`.
- O preload expõe só `window.api`, tipado por `src/shared/contracts/`.
- Pedido e resposta usam `ipcRenderer.invoke` e `ipcMain.handle` (canal `modulo:acao`). Os eventos do main para a tela usam `webContents.send`, com um `onX(cb)` que devolve a função de cancelar a inscrição.
- Os handlers em `*.ipc.ts` só validam a entrada e chamam um caso de uso.

## Alternativas consideradas
- `nodeIntegration` ligado: simples e inseguro.
- Servidor HTTP local dentro do app: abre uma porta na máquina sem necessidade.

## Consequências
- Para adicionar uma "rota", você mexe em 3 lugares: o contrato, o handler e o preload.
- O renderer pode ser testado com um `window.api` falso.
