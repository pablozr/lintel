# 0018. Áudio bruto e impressão de voz ficam fora do git e do pacote

Estado: aceita
Data: 2026-12-17

Complementa a ADR-0008 e a ADR-0015.

## Contexto
A pasta do projeto é a fonte da verdade e é compartilhada como zip ou remoto git (ADR-0008). Os WAVs das reuniões guardam a voz de clientes, e a impressão de voz é dado biométrico. Se o áudio entrar no git, ele vai junto em qualquer zip, clone ou push, e fica no histórico para sempre. WAV também incha o repositório (cerca de 115 MB por hora por trilha a 16 kHz).

## Decisão
- Os WAVs continuam em `reunioes/<data>/` (o app precisa deles para tocar o trecho clicado), mas o `.gitignore` criado com o projeto ignora `reunioes/**/*.wav` e qualquer outro arquivo de áudio.
- No git entram só os derivados em texto: `transcricao.json`, `transcricao.md`, notas e `meta.yaml`.
- O pacote exportado (fase 6) não leva áudio. A rastreabilidade até a fala usa o tempo e o texto citado; tocar o áudio só funciona na máquina que gravou.
- As vozes salvas continuam em `%APPDATA%/Lintel/vozes.sqlite` (ADR-0015), nunca na pasta do projeto.
- Na tela da reunião há "Apagar áudio desta reunião", que mantém a transcrição.

## Alternativas consideradas
- Áudio no git (ou Git LFS): histórico pesado e voz de cliente espalhada a cada compartilhamento.
- Áudio só em `%APPDATA%`: tira o áudio de perto do projeto, e mover a pasta quebraria a ligação com ele.

## Consequências
- Apagar a pasta `.git` ou um clone em outra máquina não recupera o áudio. É o esperado.
- "Reconstruir o índice a partir da pasta" (ADR-0008) continua valendo: o áudio não faz parte do índice.
- Backup do áudio fica a cargo do usuário.
