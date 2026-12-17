# 0019. Preparação da reunião, cancelamento de eco e relógio único das trilhas

Estado: aceita
Data: 2026-12-17

Complementa a ADR-0010 e a ADR-0015, sem substituí-las. A diarização continua como decidido; esta ADR trata do que chega até ela.

## Contexto
O app suporta reuniões online, presenciais e híbridas (ADR-0010). Três problemas de áudio ficaram sem decisão:
- **Eco.** Sem fone, o microfone capta a chamada saindo do alto-falante, e a premissa "microfone = usuário" quebra. O cancelamento de eco do Chromium (`echoCancellation` do `getUserMedia`) só cancela o som que o próprio Chromium toca, não o do Teams. Comparar o texto das duas trilhas para descartar a repetição é frágil: o Whisper transcreve diferente em cada trilha, e a fala sobreposta some.
- **Relógio.** Microfone e loopback são dispositivos com osciladores próprios. Sem cuidado, as trilhas se afastam com o tempo (há relatos de até 1 ms por segundo, ou seja, segundos em uma hora). Isso estraga o alinhamento das falas, a mistura na reprodução e o cancelamento de eco.
- **Escolha do modo.** Hoje o modo só aparece como opção. O usuário não sabe se está de fone nem se o microfone certo está ativo antes de começar.

## Decisão
- **Tela de preparação antes de gravar:** modo (online, presencial, híbrida), microfone, "estou de fone: sim/não" e medidores de nível das duas trilhas. O último modo e o último microfone usados vêm preenchidos.
- **Detecção de vazamento:** nos primeiros 30 s, o app mede a correlação entre a trilha do sistema e a do microfone. Se houver vazamento e o usuário marcou "de fone", o app avisa e liga o cancelamento de eco.
- **Relógio único:** as duas trilhas entram no mesmo `AudioContext` e passam pelo mesmo `AudioWorklet`, que grava as duas a partir do mesmo contador de amostras. Cada pedaço gravado leva no `captura.json` o índice da amostra e o `performance.now()`, para medir deriva depois.
- **Gravação bruta, tratamento depois:**
  - o microfone é pedido com `echoCancellation`, `noiseSuppression` e `autoGainControl` desligados;
  - o ganho fixo com limitador (ADR-0015) é o único tratamento na hora;
  - o cancelamento de eco roda no pipeline do `utilityProcess`, antes do VAD, sobre os WAVs salvos.

  Assim dá para refazer o processamento com outro ajuste sem perder a gravação.
- **Cancelamento de eco por referência:** a trilha do sistema é o sinal de referência (*far-end*) e o microfone é o sinal a limpar. O atraso entre as duas é estimado por correlação cruzada antes. O motor fica atrás de um port `EchoCanceller`, com os adapters `nenhum` e um real: WebRTC Audio Processing ou SpeexDSP compilados para WASM, e o eval escolhe. Ligado por padrão quando não há fone ou quando há vazamento detectado.
- **Centroide de voz por canal:** a impressão de voz (ADR-0015) guarda um centroide por pessoa **e por canal** (`sistema` ou `microfone`), porque a mesma voz pelo codec do Teams e por um microfone de mesa gera embeddings diferentes. Confirmações abaixo do limiar alto não atualizam o centroide.

## Alternativas consideradas
- Descartar falas repetidas comparando o texto: frágil, como descrito acima.
- Exigir fone sempre: não atende à reunião presencial nem à híbrida.
- Cancelar o eco na hora, durante a captura: um ajuste ruim estraga a gravação para sempre.
- Capturar só o processo do Teams (*process loopback* do Windows): limpa o loopback de notificações e do próprio app, mas exige addon nativo e saber qual processo capturar. Fica no backlog.
- Pegar os nomes pelo indicador de quem fala no Teams (como faz o Granola): bom como fonte extra, mas depende da interface de cada app de reunião. Fica no backlog; a diarização continua sendo o caminho.

## Consequências
- A reunião online sem fone passa a ter "você contra os outros" confiável, e a diarização da trilha do sistema não vê a voz do usuário.
- O eval ganha um caso sem fone e uma checagem de deriva (tom de teste no início e no fim de 1 h; diferença ≤ 50 ms).
- O pipeline ganha um passo (cancelamento de eco), mais um modelo ou biblioteca WASM para empacotar.
- Notificações e o som tocado pelo próprio app continuam entrando no loopback global. O VAD e a diarização absorvem a maior parte; o resto fica para o *process loopback*.
