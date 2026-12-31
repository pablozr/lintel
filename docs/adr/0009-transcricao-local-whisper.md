# 0009. Transcrição 100% local com whisper.cpp como sidecar

Estado: aceita; a passada final substituída pela 0026 e o ao vivo, pela 0050
Data: 2026-12-14

## Contexto
O áudio das reuniões não pode sair do notebook da empresa. Os notebooks variam, e muitos não têm GPU dedicada. O Whisper não faz streaming de verdade: ele processa pedaços de áudio.

## Decisão
- whisper.cpp, rodado como processo filho (`whisper-cli`), com o binário em `resources/` e os modelos baixados na primeira execução.
- Build com Vulkan quando disponível (GPU integrada), caindo para CPU se falhar.
- Benchmark na primeira execução para escolher o modelo (large-v3-turbo quantizado, medium ou small) e decidir se o ao vivo fica ligado.
- Duas passadas: um rascunho ao vivo opcional, com modelo pequeno, e uma passada final em segundo plano depois da reunião. A ata usa só a final.
- Proibido: serviços de transcrição na nuvem.

## Alternativas consideradas
- Binding nativo do Node (whisper.node e similares): um crash derruba o app e precisa ser recompilado a cada versão do Electron.
- Serviços pagos (Azure, Deepgram, AssemblyAI): têm streaming e diarização prontos, mas o áudio sai da empresa.
- Parakeet via sherpa-onnx: rápido em CPU, mas o português precisa ser validado. Fica como alternativa a medir no eval de transcrição.

## Consequências
- Custo zero e privacidade total.
- Em notebooks fracos, a transcrição final pode levar quase o tempo da reunião. A UX deixa isso claro (notificação ao terminar).
- O instalador fica pequeno e os modelos (até cerca de 1,6 GB) são baixados à parte.
