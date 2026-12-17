# 0001. App desktop em Electron, sem servidor

Estado: aceita
Data: 2026-12-14

## Contexto
Os agentes precisam rodar com o login de assinatura de cada pessoa, que mora no PC dela (o CLI do Claude Code, do Codex ou do OpenCode). Um app web exigiria um "runner" local de qualquer jeito, mais servidor, contas e sincronização. A aprovação dos documentos acontece fora do app (ADR-0011), e outros devs só recebem arquivos. Por enquanto, o app é só para Windows e um usuário.

## Decisão
App desktop em Electron, rodando tudo localmente: sem backend, sem contas e sem banco remoto. Compartilhar significa mandar arquivos (pasta, zip, PDF ou PNG).

## Alternativas consideradas
- Web (Angular + FastAPI + runner local): dois deploys, login e sync, só para chegar no mesmo PC.
- Tauri: mais leve, mas o backend é em Rust, os SDKs de agente são em TS e a captura do áudio do sistema daria mais trabalho.
- CLI puro: não atende à vista do diagrama nem ao chat por etapa.

## Consequências
- Sem custo de servidor, e os dados não saem do notebook.
- O app usa de 150 a 300 MB de memória. É aceitável, mas o trabalho pesado (transcrição, agentes) roda fora do renderer.
- Colaboração em tempo real fica descartada. Se um dia for preciso, um remoto git resolve a maior parte.
