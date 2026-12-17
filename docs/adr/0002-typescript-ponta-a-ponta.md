# 0002. Node/TypeScript ponta a ponta

Estado: aceita
Data: 2026-12-14

## Contexto
O Electron já traz Node. Os três SDKs de agente têm versão TypeScript. Empacotar Python junto com o app aumenta o tamanho, o tempo de build e os pontos de falha.

## Decisão
Todo o código é TypeScript estrito: main, preload, renderer e scripts. As ferramentas nativas (whisper.cpp) entram como binário externo, não como Python.

## Alternativas consideradas
- Backend Python (FastAPI) empacotado com o PyInstaller: dois runtimes e um build frágil no Windows.

## Consequências
- Os tipos compartilhados entre main e renderer evitam erro de contrato.
- Bibliotecas de áudio e ML ficam limitadas ao que tem binário ou binding para Node (whisper.cpp, sherpa-onnx).
