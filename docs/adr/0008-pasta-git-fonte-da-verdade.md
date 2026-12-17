# 0008. Pasta do projeto com git é a fonte da verdade

Estado: aceita
Data: 2026-12-14

## Contexto
Os artefatos precisam de versões, diff e marca de aprovação. Precisam também ser legíveis sem o app (outros devs) e editáveis pelos agentes, que trabalham com arquivos.

## Decisão
- Cada projeto é uma pasta com `git init`. Os artefatos são markdown, YAML e JSON. Cada execução de etapa que altera arquivos gera um commit. Uma aprovação gera uma tag.
- O SQLite guarda só o índice e o estado da UI (projetos, chat, sessões dos agentes, jobs). Tudo que está nele, exceto o chat, pode ser reconstruído da pasta.
- O git do sistema é usado via `simple-git`.

## Alternativas consideradas
- Tudo no SQLite: versões e diff reimplementados à mão, e nada legível fora do app.
- isomorphic-git: dispensa o git instalado, mas o Claude Code no Windows já exige o Git for Windows.

## Consequências
- Compartilhar o projeto é um zip ou um remoto git.
- O histórico do chat é o único dado que se perde se o SQLite sumir. É aceitável.
