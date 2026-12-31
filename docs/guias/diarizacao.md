# Guia: do áudio à transcrição com falantes

Como o Lintel descobre **o que** foi dito e **quem** disse, sem nada sair do notebook. As decisões estão nas ADRs 0009, 0010, 0015, 0018 e 0019. Este guia explica os conceitos, o papel de cada ferramenta e o fluxo na prática, para quem vai implementar as fases 3a e 3b.

```mermaid
flowchart LR
  mic[Microfone] --> wav1[mic.wav]
  sys[Áudio do sistema] --> wav2[sistema.wav]
  wav1 & wav2 --> vad[Silero VAD<br/>onde tem fala]
  vad --> whisper[whisper.cpp<br/>texto + tempo por palavra]
  vad --> seg[Segmentação<br/>pyannote ONNX]
  seg --> emb[Embeddings<br/>voz → vetor]
  emb --> clu[Clustering<br/>agrupa vozes]
  whisper & clu --> ali[Alinhamento<br/>palavra → falante]
  ali --> nomes[Tela de nomes<br/>+ impressão de voz]
  nomes --> json[transcricao.json]
```

## 1. Áudio digital, o básico

- **Amostra e taxa de amostragem.** Um microfone mede a pressão do ar muitas vezes por segundo. A 16 kHz são 16.000 medidas (amostras) por segundo. Voz humana inteligível cabe aí, e é a taxa que o Whisper e o sherpa-onnx esperam. O Windows captura a 48 kHz; o app reduz para 16 kHz (*resampling*).
- **Mono.** Um canal só. Estéreo não ajuda a separar falantes numa chamada e dobra o custo.
- **PCM e WAV.** PCM é a lista crua de amostras. O WAV é PCM com um cabeçalho de 44 bytes que diz a taxa, o número de canais e o tamanho. Uma hora a 16 kHz mono em 16 bits dá cerca de 115 MB por trilha.
- **Trilha.** Um arquivo de áudio por fonte. O Lintel grava duas, `mic.wav` (você e quem estiver na sala) e `sistema.wav` (tudo que sai pelo alto-falante, ou seja, as pessoas da chamada). É a decisão que mais melhora o resultado: saber *de onde* veio o som vale mais do que qualquer modelo (ADR-0010).

## 2. Captura (renderer → main)

1. Antes de gravar, a tela de preparação pergunta o modo, o microfone e se você está de fone, e mostra o nível das duas trilhas (ADR-0019).
1. O renderer pede o microfone com `getUserMedia` (com `echoCancellation`, `noiseSuppression` e `autoGainControl` desligados: o app grava bruto e trata depois) e o áudio do sistema com `getDisplayMedia`. O main responde a este último com `setDisplayMediaRequestHandler` e `audio: 'loopback'`, o recurso do Windows que copia o que vai para o alto-falante. O vídeo é descartado.
2. As duas trilhas entram no **mesmo** `AudioContext` e no mesmo `AudioWorklet`, que grava as duas a partir de um contador de amostras comum. Microfone e alto-falante têm relógios próprios e se afastam com o tempo (*deriva*); com um relógio só, as trilhas ficam alinhadas, e o `captura.json` guarda o índice da amostra e o `performance.now()` de cada pedaço para conferir. O `AudioWorklet` recebe blocos de amostras (Float32, 48 kHz), reduz para 16 kHz e aplica ganho fixo com limitador suave no microfone. O limitador impede o *clipping*, que é a onda "cortada" quando alguém fala alto demais: o Whisper erra muito em áudio clipado.
3. A cada ~1 s, o bloco vai ao main por IPC, e o main acrescenta ao WAV. O cabeçalho é regravado a cada poucos segundos. Se o app cair, o WAV continua legível e no máximo alguns segundos se perdem. Na reabertura, um WAV com cabeçalho desatualizado é corrigido pelo tamanho do arquivo.

**Vazamento (eco).** Sem fone, o microfone também capta a voz da chamada saindo do alto-falante. Aí a mesma frase aparece nas duas trilhas, com alguns milissegundos de diferença. Comparar o texto das duas trilhas não resolve: o Whisper transcreve diferente em cada uma, e a fala sobreposta some. O app usa **cancelamento de eco por referência** (ADR-0019): a trilha do sistema é exatamente o que saiu do alto-falante, então o algoritmo estima o atraso até o microfone (correlação cruzada), modela o caminho do som na sala e subtrai essa parte do microfone. Roda depois da gravação, sobre os WAVs salvos, antes do VAD. Liga sozinho sem fone ou quando os primeiros 30 s mostram vazamento. O cancelamento de eco do Chromium não serve: ele só conhece o som que o próprio Chromium toca, não o do Teams.

## 3. VAD: onde tem fala

**O que é.** *Voice Activity Detection*: para cada pedacinho de áudio, responde "tem voz humana aqui?" com uma probabilidade de 0 a 1.

**Ferramenta: Silero VAD.** Uma rede neural minúscula (~2 MB, formato ONNX) que olha janelas de 512 amostras (32 ms a 16 kHz) e devolve a probabilidade de fala. Roda muito mais rápido que o tempo real em qualquer CPU. Vem embutido no whisper.cpp (`--vad`) e no sherpa-onnx.

**Parâmetros que importam:**
- `threshold` (~0,5): acima disso, é fala.
- `min_silence_duration` (~500 ms): uma pausa menor que isso não corta a fala em duas.
- `min_speech_duration` (~250 ms): um estalo de 100 ms não vira "fala".
- `speech_pad` (~100–200 ms): margem antes e depois, para não cortar a primeira sílaba.

**Por que é obrigatório.** O Whisper foi treinado com legendas da internet. Num trecho de silêncio ou de ruído, ele "completa" com o que mais viu no treino. Em português, o clássico é aparecer *"Legendas pela comunidade Amara.org"* ou *"Obrigado por assistir"* no meio da ata. O VAD corta o problema na raiz: o Whisper só recebe trechos com voz. De quebra, a transcrição fica mais rápida, porque reunião tem muito silêncio.

## 4. Transcrição: whisper.cpp

**Whisper** é um modelo da OpenAI do tipo *encoder-decoder*:
1. o áudio vira um **espectrograma log-mel**, uma "imagem" de quais frequências soam em cada instante, em janelas de 30 s;
2. o *encoder* transforma essa imagem numa representação interna;
3. o *decoder* escreve o texto **token a token** (pedaços de palavra), como um modelo de linguagem, intercalando *tokens de tempo* que marcam onde cada trecho começa e termina.

**whisper.cpp** é a reimplementação em C/C++ (projeto ggml), sem Python, que roda bem em CPU e usa GPU integrada via Vulkan. Os modelos vêm no formato **GGML** e podem ser **quantizados** (ex.: `q5_0`): os pesos são guardados com 5 bits em vez de 16, o que deixa o modelo ~3× menor e mais rápido, com perda pequena de qualidade. Por isso o `large-v3-turbo-q5_0` cabe num notebook comum.

**Como o Lintel usa:** o `whisper-cli` roda como processo filho (sidecar, ADR-0009), com:
- `-l pt`: idioma fixo, sem detecção;
- `--prompt "Ana, Bruno, Marina, PIX, onboarding…"`: o *prompt inicial* direciona a grafia de nomes e jargões;
- `--vad --vad-model …silero…`: o VAD da seção 3;
- saída JSON completa (`-ojf`), com cada token e seus tempos `t0`/`t1`;
- tempos por palavra mais precisos com DTW (`--dtw <modelo>`), que alinha a atenção do modelo ao áudio. Se a versão fixada não tiver DTW, use os tempos de token: bastam para o alinhamento.

**Resultado:** uma lista de palavras com início e fim. Ainda sem saber quem falou.

## 5. Diarização: quem falou quando

**Diarização** é responder "quem falou quando" **sem saber quem são as pessoas**: o resultado é "Falante 0 de 00:12 a 00:19, Falante 1 de 00:19 a 00:31…". Dar nome vem depois (seção 7). São três passos e uma conferência.

### 5.1 Segmentação (pyannote segmentation-3.0)

Uma rede neural olha janelas de 10 s e, para cada quadro de ~17 ms, diz quais de até **3 falantes locais** estão ativos, inclusive **dois ao mesmo tempo** (fala sobreposta). "Local" quer dizer que o Falante A de uma janela não tem relação com o Falante A da próxima. A janela desliza pelo áudio com sobreposição.

Saída: pedaços curtos de "uma voz contínua" (ex.: 00:12,3–00:15,8).

### 5.2 Embeddings: a voz vira um vetor

**Embedding** é uma lista de números (ex.: 192 números) que resume *como uma voz soa*: timbre, ressonância e jeito de falar, sem o conteúdo. A rede foi treinada com milhares de pessoas para que:
- trechos da **mesma pessoa** gerem vetores **próximos**;
- trechos de **pessoas diferentes** gerem vetores **distantes**.

Nomes que você vai ver: *x-vector* e *d-vector* (gerações antigas), **ECAPA-TDNN**, **NeMo TitaNet** e **3D-Speaker (ERes2Net / CAM++)**. O sherpa-onnx aceita vários. O Lintel usa o TitaNet small, que no Certas Palavras (pt-BR) errou menos e rodou três vezes mais rápido que o ERes2Net (ADR-0028).

Cada pedaço da segmentação vira um embedding.

**Similaridade cosseno.** Mede o ângulo entre dois vetores, ignorando o tamanho:
`cos(a, b) = (a · b) / (|a| · |b|)`.
- 1: mesma direção, a mesma voz quase com certeza;
- ~0: sem relação;
- na prática, a mesma pessoa fica em torno de 0,6–0,9 e pessoas diferentes abaixo de ~0,4, dependendo do modelo e do microfone.

*Distância* cosseno é `1 − cos`.

### 5.3 Clustering: agrupar as vozes

Com dezenas ou centenas de embeddings, é preciso juntar os que são da mesma pessoa. O sherpa-onnx usa **clustering aglomerativo**:
1. cada embedding começa como um grupo sozinho;
2. junta os dois grupos mais próximos;
3. repete até que
   - restem **N grupos**, se você informou o número de falantes (`numClusters`), ou
   - os grupos mais próximos fiquem **mais distantes que o limiar** (`threshold`; o padrão do sherpa-onnx é 0,5, mas o Lintel usa 0,9, medido no AMI: com 0,5 uma reunião real de 4 pessoas vira dezenas de falantes).

Cada grupo final é um **falante**. Informar N quando se sabe (rodada de apresentação, `meta.yaml` da reunião) é a forma mais barata de melhorar o resultado: elimina o erro mais comum, que é dividir uma pessoa em duas ou fundir duas em uma.

Depois, o sherpa-onnx junta pedaços vizinhos do mesmo falante e descarta falas curtas demais (`minDurationOn`, `minDurationOff`).

### 5.4 Segunda passada: conferir com a fala inteira

O clustering decide com pedaços curtos, e um pedaço curto dá um embedding instável. Depois dele, o Lintel tira o embedding da **fala inteira** de cada turno e corrige dois erros (ADR-0029, `domain/refine-speakers.ts`):

- **fala com o dono errado**: o turno passa para a voz mais parecida, se ela ganhar da atual por mais de 0,1;
- **duas pessoas num falante só**: o grupo é partido em duas metades pelo *2-means*, que escolhe duas vozes de partida, manda cada turno para a mais próxima, recalcula as médias e repete. Se as duas médias ficam com similaridade abaixo de 0,6 e cada metade tem pelo menos 15 s de fala, são duas pessoas. Com o número de falantes informado, esse passo não roda.

Exemplo: na reunião presencial do bench, 4 pessoas saíam como 3; com a segunda passada, saem 4.

O TitaNet aceita no máximo 122,88 s de uma vez. Num turno maior o addon não devolve erro: ele derruba o processo, e a reunião fica sem falantes. Por isso, de um monólogo só os primeiros 120 s vão para o embedding (`voiceSpan`); o turno continua inteiro na transcrição.

### Ferramenta: sherpa-onnx

Projeto da equipe do k2-fsa ("next-gen Kaldi"), Apache-2.0. É uma biblioteca C++ que roda modelos de fala (VAD, reconhecimento, diarização, realce de fala, embeddings de falante) com o **onnxruntime**, e tem binding para Node: o pacote `sherpa-onnx-node`, um addon nativo com binários prontos para Windows.

**ONNX** é um formato aberto para guardar uma rede neural (o grafo de operações e os pesos). O **onnxruntime** é o motor que executa esse grafo em CPU, otimizado com instruções vetoriais (AVX). É o que permite usar o modelo de segmentação do pyannote, originalmente em PyTorch e Python, **sem Python**: ele foi exportado para ONNX.

Na prática, em Node:

```ts
import sherpa from 'sherpa-onnx-node';

const sd = new sherpa.OfflineSpeakerDiarization({
  segmentation: { pyannote: { model: 'segmentation-3.0.onnx' } },
  embedding:   { model: 'nemo_en_titanet_small.onnx' },
  clustering:  { numClusters: falantesConhecidos ?? -1, threshold: 0.9 },
  minDurationOn: 0.3, minDurationOff: 0.5,
});
const segmentos = sd.process(amostras16k); // [{ start, end, speaker }]
```

Os nomes exatos dos campos e modelos estão nos exemplos `nodejs-addon-examples` do repositório. Confira na versão fixada. O processamento é **offline**: o arquivo inteiro de uma vez, no fim da reunião. Roda num `utilityProcess`, para um crash do addon não derrubar o app (ADR-0015).

### Qual trilha passa pela diarização

| Modo | `mic.wav` | `sistema.wav` |
|---|---|---|
| Online | Sem diarização: é você. | Diarização: as pessoas da chamada. |
| Presencial | Diarização: todos na sala. | Não existe. |
| Híbrido | Diarização: você e quem está na sala. | Diarização: quem está remoto. |

Os falantes de trilhas diferentes nunca são a mesma pessoa (fora o vazamento, já tratado na captura). Por isso o app numera separado: `mic:0`, `sistema:0`, `sistema:1`.

## 6. Alinhamento: cada palavra ganha um dono

Agora existem duas listas independentes:
- palavras com tempo (Whisper): `"pagamento" 12,40–12,95`;
- segmentos com falante (diarização): `sistema:1 de 11,80 a 15,20`.

Regra (a mesma do `assign_word_speakers` do WhisperX): **cada palavra vai para o falante cujo segmento mais se sobrepõe a ela**.

| Palavra | Tempo | Segmento A (0–12,5) | Segmento B (12,3–20) | Dono |
|---|---|---|---|---|
| "o" | 12,10–12,20 | 0,10 s | 0 | A |
| "pagamento" | 12,40–12,95 | 0,10 s | 0,55 s | B |

- Palavra que cai num buraco entre segmentos vai para o falante mais próximo no tempo.
- Quando a segmentação marcou dois falantes ativos naquele instante, a fala recebe `sobreposicao: true`. A ata trata esse trecho com cuidado e a tela o mostra com um tracejado.
- Por fim, palavras seguidas do mesmo falante viram uma **fala** (o parágrafo que você lê na tela).

## 7. Nomes e impressão de voz

1. **Primeira reunião com alguém.** A tela de falantes mostra cada cluster com um trecho de áudio de ~5 s para ouvir ("Falante 2: ▶ *…então o prazo é março…*"). O usuário digita "Ana". A rodada de apresentação já sugere nomes ("eu sou a Ana, do financeiro").
2. **O app guarda a voz.** O **centroide** do cluster, a média dos embeddings, vira a impressão de voz da Ana em `%APPDATA%/Lintel/vozes.sqlite`, **uma por canal** (`sistema` ou `microfone`): a voz da Ana pelo codec do Teams e pelo microfone de mesa gera embeddings bem diferentes (ADR-0019). Fica fora da pasta do projeto, para não ir parar no git (ADR-0018).
3. **Próxima reunião.** Cada cluster novo é comparado por similaridade cosseno com todas as vozes salvas:
   - **acima do limiar alto** (ex.: 0,75): o nome já vem preenchido, e o usuário só confirma;
   - **na faixa de dúvida** (ex.: 0,55–0,75): o app pergunta "é a Ana?";
   - **abaixo**: pessoa nova.
   Os números são ilustrativos: os limiares de verdade saem do conjunto de calibração de vozes (`evals/vozes/`, fase 3b).
4. **A voz melhora com o uso.** Cada confirmação acima do limiar alto atualiza o centroide do canal (média com os anteriores). Confirmações na faixa de dúvida não atualizam, para um erro não contaminar a voz salva.

Um nome confirmado vale para a reunião inteira: trocar "Falante 2" por "Ana" reescreve todas as falas.

## 8. O que sai no disco

```
reunioes/2026-12-10-kickoff/
  mic.wav, sistema.wav        # áudio bruto, nunca alterado
  meta.yaml                   # modo, participantes esperados, notas
  transcricao.json            # fonte para as etapas seguintes
  transcricao.md              # gerado, para leitura
```

```json
{
  "versao": 1,
  "modelo": { "whisper": "large-v3-turbo-q8_0", "embedding": "nemo_en_titanet_small" },
  "falantes": { "mic:0": "Pablo", "sistema:0": "Ana", "sistema:1": "Bruno" },
  "falas": [
    { "inicio": 11.8, "fim": 15.2, "falante": "sistema:1", "trilha": "sistema",
      "texto": "o pagamento vai por PIX", "sobreposicao": false,
      "palavras": [{ "p": "o", "i": 12.1, "f": 12.2 }, { "p": "pagamento", "i": 12.4, "f": 12.95 }] }
  ]
}
```

O tempo de cada fala é a âncora da rastreabilidade (ADR-0016): o requisito RF-07 cita `2026-12-10-kickoff @ 00:12`, e clicar ali toca este trecho.

## 9. O fluxo na prática

1. **Gravar.** O usuário escolhe o modo e clica em Gravar. As trilhas vão ao disco a cada segundo. Um rascunho ao vivo aparece enquanto se fala ([ADR-0050](../adr/0050-texto-ao-vivo-com-tinyasr.md)), com o falante de cada trilha se houver fone. O usuário pode escrever notas; cada linha ganha o tempo da gravação.
2. **Parar.** Começa o pós-processamento em segundo plano, com prioridade baixa:
   1. VAD nas trilhas;
   2. Whisper com o modelo escolhido pelo benchmark;
   3. diarização, em paralelo com o Whisper quando houver núcleos sobrando;
   4. alinhamento;
   5. comparação com as vozes salvas.
3. **Notificação do Windows:** "Transcrição pronta". Para uma hora de reunião, a diarização leva poucos minutos em CPU; o Whisper é a parte cara. O benchmark da fase 3a mede a máquina e mostra a estimativa.
4. **Tela de falantes.** Os nomes sugeridos vêm preenchidos e os em dúvida aparecem como pergunta. Confirmar grava `transcricao.json` e faz o commit.
5. A etapa **Ata** é liberada no stepper.

## 10. Como medir (eval)

- **WER** (*word error rate*): `(trocas + omissões + inserções) / palavras do gabarito`. Mede só o texto.
- **DER** (*diarization error rate*): `(fala perdida + fala inventada + fala com falante errado) / tempo total de fala`. Mede só "quem falou quando". Como os rótulos da diarização são arbitrários ("Falante 0"), o cálculo primeiro casa cada cluster com a pessoa do gabarito que mais combina.
- **Acerto de falante por palavra:** a métrica que importa para o usuário: a palavra certa com o nome certo.
- **Reconhecimento de voz:** na segunda reunião com as mesmas pessoas, a porcentagem de nomes sugeridos certos. Um nome errado com confiança alta é pior que perguntar.

Metas em `docs/evals/README.md`.

## 11. Onde costuma dar errado

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Frases fantasmas ("Obrigado por assistir") | Silêncio chegando ao Whisper | Conferir o VAD. |
| Uma pessoa vira duas | Limiar baixo, ou a pessoa mudou de microfone ou de distância | Informar o número de falantes e subir o limiar. |
| Duas pessoas viram uma | Vozes parecidas, ou limiar alto demais | Informar o número de falantes. |
| As suas falas aparecem duplicadas | Vazamento do alto-falante para o microfone | Fone, ou conferir a remoção de eco. |
| Palavras na fronteira com o dono errado | Tempos de palavra imprecisos | Ativar DTW; em último caso, alinhamento forçado (backlog). |
| Nome errado sugerido com confiança | Limiar alto baixo demais | Recalibrar com o eval. |

## Glossário rápido

- **Amostra:** uma medida da onda sonora.
- **VAD:** detector de presença de voz.
- **Espectrograma log-mel:** a "imagem" de frequências que o Whisper lê.
- **Token:** pedaço de palavra que o modelo escreve de cada vez.
- **Quantização:** guardar os pesos com menos bits.
- **Diarização:** quem falou quando, sem nomes.
- **Segmentação:** recortar o áudio em trechos de uma voz.
- **Embedding:** vetor que resume uma voz.
- **Similaridade cosseno:** proximidade entre dois vetores.
- **Clustering aglomerativo:** juntar os mais próximos até um limite.
- **Centroide:** a média de um grupo de vetores.
- **ONNX / onnxruntime:** formato de rede neural e o motor que o executa.
- **DER / WER:** erro de diarização / erro de palavras.
