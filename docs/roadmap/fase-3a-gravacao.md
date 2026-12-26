# Fase 3a: Gravação e transcrição local

Estado: em andamento
Depende de: 1
ADRs: 0009, 0010, 0015, 0018, 0019, 0021
Guia: `docs/guias/diarizacao.md` (leia antes de começar)

## Objetivo
Gravar uma reunião online, presencial ou híbrida e, no fim, ter uma transcrição em português separando "você" dos "outros" pela trilha, tudo dentro do notebook. Dar nome a cada voz fica para a 3b.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [x] Tela de preparação (ADR-0019): modo (online, presencial ou híbrida), microfone, "estou de fone: sim/não" e medidores de nível das duas trilhas. O último modo e o último microfone vêm preenchidos.
- [x] Captura no renderer:
  - o microfone por `getUserMedia`, com `echoCancellation`, `noiseSuppression` e `autoGainControl` desligados;
  - o áudio do sistema por `getDisplayMedia` com `setDisplayMediaRequestHandler` (`audio: 'loopback'`), descartando o vídeo.
- [x] Relógio único (ADR-0019): as duas trilhas no mesmo `AudioContext` e no mesmo `AudioWorklet`, gravadas a partir do mesmo contador de amostras, com `captura.json` registrando índice da amostra e `performance.now()` por pedaço.
- [x] Duas trilhas WAV 16 kHz mono em `reunioes/<data>/mic.wav` e `sistema.wav`, enviadas em pedaços ao main. Uma queda do app não pode perder mais que alguns segundos, e um WAV com cabeçalho incompleto é reparado ao reabrir.
- [x] O `.gitignore` do projeto ignora o áudio (ADR-0018). Botão "Apagar áudio desta reunião", que mantém a transcrição.
- [x] Microfone com ganho fixo e limitador suave (anticlipping). As trilhas ficam separadas no disco; mistura e ducking só na reprodução (ADR-0015).
- [x] Detecção de vazamento nos primeiros 30 s e cancelamento de eco por referência sobre os WAVs salvos, atrás do port `EchoCanceller` (ADR-0019). (de fone, os 30 s a partir do primeiro som da chamada são comparados com o microfone, pela correlação das variações de nível com atraso de 0 a 500 ms e limiar 0,1; achou vazamento, a tela avisa e a passada final limpa o microfone. Sem fone, sempre limpa. O motor é o AEC3 do WebRTC em WASM (`@ennuicastr/webrtcaec3.js`, BSD-3), num `utilityProcess` de prioridade baixa, e grava `mic-sem-eco.wav`; o adapter `nenhum` copia o microfone. `npm test`: o eco sintético cai mais de 20 dB, com a voz no mesmo lugar; `npm run smoke -- gravar`, check `micSemEco`: true em 2026-12-17, também no app empacotado com `electron-builder --dir`)
- [x] Rodar o `whisper-cli` (whisper.cpp) como processo filho (sidecar), com o binário em `resources/`. (`npm run fetch:whisper` baixa o build de CPU `b5907` com sha256 fixado para `resources/whisper/`, que o `extraResources` leva ao instalador)
- [x] Modelos baixados na primeira execução, com barra de progresso e checagem de hash, em `%APPDATA%`. (`%APPDATA%/Lintel/modelos`; o download continua o `.part` com `Range` e confere tamanho e sha256; a lista mostra "baixando modelo N%")
- [x] Benchmark na primeira execução: transcreve 30 s de teste, mede o fator de tempo real e escolhe o modelo (turbo q5, medium ou small) e se o ao vivo fica ligado. (roda na primeira passada final da máquina, sobre 30 s de fala da própria reunião, em vez de um áudio de teste: mede o small; depois o turbo, se o small indicar que ele cabe; e o medium, se o turbo passou do limite por pouco. Escolhe o melhor com fator ≤ 1 e liga o ao vivo com o small ≤ 0,15. O resultado fica em `settings.json` → `whisper`, e `--todos` mede os três. `npm run bench:whisper -- fala.wav --todos` nesta máquina, 12 núcleos, em 2026-12-17: small 0,26, turbo 0,71, medium 0,70 → turbo, ao vivo desligado. Desde a ADR-0026 o benchmark mede só o small e decide o ao vivo: a passada final é sempre do Parakeet.)
- [x] Ao vivo (se o benchmark permitir): pedaços de 5 a 10 s com modelo small, mostrados como rascunho. (liga quando o benchmark deu `live`; o corte cai na pausa mais quieta entre 5 e 10 s, um pedaço por vez direto dos WAVs, e o rascunho pula para o presente se ficar 30 s para trás. De fone sem vazamento sai "Você"/"Outros" pela trilha; senão só o microfone, sem falante. As falas chegam na resposta de cada pedaço, as 8 últimas ficam no cartão da gravação e somem ao parar. `npm test`: "rascunho ao vivo"; com o whisper.cpp de verdade sobre `fala2x.wav`, 5 falas com "agenda" nos tempos certos; `npm run smoke -- gravar`, check `rascunhoAoVivo`: true em 2026-12-17)
- [x] Passada final ao parar, como job durável (ADR-0021): modelo escolhido pelo benchmark, processo de prioridade baixa, checkpoint por trecho, retomada ao reabrir e notificação do Windows ao terminar. (a transcrição tem a fila dela no mesmo SQLite, para não esperar os agentes; o modelo vai no checkpoint, e a retomada não mede de novo. `npm test`: "passada final", 6 testes. Desde a ADR-0026 a passada final usa o Parakeet TDT 0.6b v3 (sherpa-onnx, num `utilityProcess` com até 3 tentativas), em pedaços de até 10 s colados pelo VAD; uma passada que começou com um modelo do Whisper termina com ele. `bench-pipeline` em 2026-12-18, Parakeet contra turbo: r30 (30 min, 2 vozes) 437 s contra 793 s, r10 134 s contra 286 s, tres 20 s contra 37 s; WER do r30 0,74/1,02% contra 1,48/0,90% (mic/sistema), falantes 100% nos dois. O gargalo virou a diarização: 430 s dos 437 do r30.)
  - [x] Reusar o Parakeet entre janelas e trilhas da mesma passada. O processo fecha antes da diarização sequencial e uma queda repete só a janela em curso. Em 2026-12-26, `bench-pipeline` com duas trilhas sintéticas de 30 s e plano 3+2 gerou o mesmo checkpoint (82 palavras), JSON e Markdown antes e depois. `npm test -- src/main/modules/meetings --maxWorkers=1` passou, incluindo queda, cancelamento e plano de máquina fraca.
- [x] Silero VAD em cada trilha antes do Whisper: o silêncio não é transcrito (ADR-0015). (`whisper-vad-speech-segments` planeja janelas de até 10 min cortadas no silêncio, e o `whisper-cli --vad` pula o silêncio dentro delas)
- [x] Transcrição com tempos por palavra. Nesta fase, o falante vem da trilha: `mic` = você, `sistema` = outros. (na presencial e na híbrida o microfone pega a sala inteira, então sai como "Sala" até a diarização da 3b)
- [x] `reunioes/<data>/transcricao.json` (segmentos com início, fim, falante e texto) e `transcricao.md`. (`npm test`; `npm run smoke -- gravar`, checks `transcricaoNaLista`, `transcricaoMd` e `commitTranscreve`: true em 2026-12-17; com o whisper.cpp de verdade, `LINTEL_WHISPER_MODELS=… LINTEL_WHISPER_WAV=… npx vitest run src/main/modules/meetings/adapters`: 3 passaram)
- [x] Notas durante a gravação: um campo de texto em que cada linha recebe o tempo da gravação. A ata da fase 4 parte delas (como o Granola).
- [x] Transcrição clicável: clicar numa fala toca o áudio daquele ponto (como o Otter e o Scriberr). ("Ver transcrição" troca a lista por uma tela de leitura: as falas em turnos por pessoa, as notas no tempo em que foram escritas e uma faixa de reprodução presa embaixo: tocar, a onda da reunião clicável e arrastável, setas ±5 s, tempo e velocidade; a fala que toca acende palavra por palavra e a lista acompanha. Os tempos do `notas.md` viram botões: um clique abre a transcrição naquele trecho, com a fala marcada e tocando; a origem dos requisitos, na fase 4, usa a mesma chamada (`MeetingNav.open`). O protocolo `lintel-audio://` monta na hora o WAV do microfone (sem eco, se houver) somado ao sistema, com ducking de −12 dB na trilha calada enquanto só a outra fala, e respostas parciais de até 1 MiB; as trilhas seguem separadas no disco (ADR-0015). `npm test`: "pedaço pedido pelo player", "o ducking de um pedaço sai igual ao do arquivo inteiro…" e "a tela lê as falas…"; `npm run smoke -- gravar`, checks `transcricaoClicavel`, `ondaTranscricao`, `audioPula`, `controlesReproducao`, `notaNaTranscricao` e `notaLevaAoTrecho`: true em 2026-12-17, nos dois temas)
- [x] Lista de reuniões dentro do projeto.

## Fica fora
- Diarização, impressão de voz e tela de nomes (fase 3b).
- Consentimento e aviso de gravação (fora do escopo por decisão).
- Serviço de transcrição na nuvem (ADR-0009: tudo local).
- Capturar só o processo do Teams (*process loopback*) e nomes pelo indicador do app de reunião (backlog, ADR-0019).
- Editar o texto da transcrição palavra por palavra (backlog).
- Detectar sozinho que uma chamada começou no Teams ou no Meet (backlog).

## Entregáveis
- Os ports `AudioCapture`, `Transcriber` e `EchoCanceller`, com adapters reais e falsos.
- Um script `npm run bench:whisper -- arquivo.wav` para medir qualquer máquina.

## Pronto quando
- [ ] Uma chamada do Teams de 10 min **com fone** gera as duas trilhas, e a passada final separa você dos outros. (o `npm run bench:audio -- online-fone` mediu em 2026-12-25, com vozes sintéticas e Opus: 2 pessoas, 6,4 min, WER 6,1/5,8% (mic/sistema) e os outros 100% certos; 3 pessoas, 6,9 min, WER 7,9/13,4% e 91% de acerto de falante nos outros, dentro dos 90%; ver `evals/reports/2026-12-25-audio.md`. Falta a chamada do Teams de 10 min)
- [ ] A mesma chamada **sem fone** não repete as falas dos outros como suas (o cancelamento de eco liga sozinho). (o `bench:audio -- online-sem-fone` mediu em 2026-12-21 e 2026-12-25, com o mesmo resultado e eco sintético: sem cancelar, 97% e 99% das palavras dos outros saem como "Você"; com o cancelamento, que ligou sozinho, 0 de 643 e 0 de 815, e o WER do usuário fica em 6,9% e 8,5%. Falta um alto-falante e um microfone de verdade numa chamada)
- [x] Um tom de teste tocado no início e no fim de 1 h de gravação aparece nas duas trilhas com diferença ≤ 50 ms entre o início e o fim. (`npm run bench:audio -- deriva --minutos 60`, 2026-12-22, com a janela oculta: 0 ms, 3600,7 s gravados, nenhum buraco. A primeira tentativa perdeu um terço do áudio e levou ao conserto do `recorder.ts`; ver `evals/reports/2026-12-21-audio.md`)
- [x] 2 min de silêncio no meio da gravação não geram nenhuma frase na transcrição. (reunião online de 2 min 46 s com fala da voz pt-BR do Windows, 2 min das duas trilhas caladas com chiado leve no meio, passada final real com o `small` e o VAD: 0 frases começando entre 20,5 s e 139,5 s, texto fiel, em 2026-12-18. O teste achou o Whisper esticando a palavra antes e a depois do silêncio por cima dele; agora as janelas guardam as falas do VAD e `snapWords` prende cada palavra na sua, teste "prende na fala as palavras que o Whisper esticou…")
- [ ] No notebook mais fraco disponível, o benchmark escolhe um modelo e 1 h de áudio termina em até 1 h 30.
- [x] Fechar o app no meio da passada final e reabrir retoma do último trecho, sem falas duplicadas. (mesma reunião, `transcribeMeeting` com o Whisper real: um processo sai depois da 1ª de 2 janelas no checkpoint, outro retoma com "1 de 2 janelas prontas" e o `transcricao.json` sai byte a byte igual ao da passada sem queda, em 2026-12-18. A fila durável que guarda o checkpoint entre aberturas do app é a do `npm run smoke`, passos `criar` e `reabrir`, que confere o job retomado de onde parou; teste "retoma da primeira janela que falta, sem repetir as prontas")
- [x] Matar o app durante a gravação perde no máximo 10 s de áudio. (pedaços de 1 s gravados direto no WAV; `npm run smoke -- gravar`: `gravar-queda` sai no meio e `gravar-reabrir` acha a reunião `interrompida`, com `mic.wav` reparado e o commit "reunioes: recupera", ok em 2026-12-17)
- [ ] Durante a gravação num notebook fraco, sem ao vivo, o uso de CPU do app fica baixo o bastante para o Teams não engasgar.
- [x] `git status` na pasta do projeto não mostra nenhum WAV. (`npm run smoke -- gravar`, check `audioFora`: true em 2026-12-17)

## Notas para o agente
- Vulkan: o build do whisper.cpp com Vulkan usa a GPU integrada e costuma acelerar bem. Se não houver binário pronto, compile no CI. Tente o Vulkan primeiro e caia para o build de CPU se ele falhar.
  - Situação em 2026-12-17: o release `b5907` só traz CPU, BLAS e CUDA. Por enquanto vai o de CPU; compilar o Vulkan no CI fica junto do benchmark.
  - Situação em 2026-12-18: a passada final lê a máquina e divide a CPU entre a transcrição e a diarização (ADR-0027). A GPU só é registrada; o orçamento conta núcleos físicos menos um (no 5600G, 3 threads para a transcrição e 2 para a diarização, em paralelo). Os limiares do notebook fraco ainda precisam de um notebook de verdade.
- Diarização em reunião real (AMI, 5 reuniões de 4 pessoas, 10 min cada, em 2026-12-21): com o limiar 0,5 do sherpa-onnx cada reunião virava de 16 a 45 falantes (DER 61%). Com 0,9, o DER fica em 20%, o mesmo de quando se informa o número de pessoas. Da fala sobreposta (9% do áudio), o pyannote marca 63%, com 83% de acerto; 59% da fala que fica sem falante está na sobreposição. O TitaNet small dá o mesmo DER na metade do tempo, mas trocar exige migrar as vozes guardadas.
- Referências abertas com a mesma stack: OpenWhispr (Electron + whisper.cpp + sherpa-onnx) e Meetily (captura e anticlipping). Ambos MIT: pode copiar código, mantendo o aviso de licença.
- Passe `-l pt` ao Whisper. Não deixe ele detectar o idioma.
- Use o prompt inicial do Whisper com os nomes da rodada de apresentação e os termos do projeto: isso melhora a grafia.
- Desligue o condicionamento no texto anterior (`--max-context 0`) se aparecerem frases repetidas em loop.
