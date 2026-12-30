# 0046. Decodificar a gravação importada com WebCodecs e mediabunny, em pedaços

Estado: aceita
Data: 2026-12-30

## Contexto
Importar um arquivo de áudio ou vídeo pede convertê-lo em PCM 16 kHz mono (`mic.wav`), com o que o app já traz e sem ffmpeg. O risco é a memória. O `decodeAudioData` decodifica o arquivo inteiro na memória: somando os processos do app, 1 h de WAV estéreo a 48 kHz chegou a 4,2 GB de working set e 2 h falharam com `EncodingError`.

## Decisão
- O `AudioDecoder` (WebCodecs) do Chromium decodifica, e a `mediabunny` 1.66.8 (MPL-2.0, sem script de instalação, só dependências de tipos) lê o contêiner. Ela fica em `devDependencies`: o esbuild a empacota no `decode-preload.js`. O renderer principal não cresce.
- Uma janela oculta, com sandbox, criada a cada arquivo, faz a leitura por faixas e a conversão. O arquivo é entrada não confiável: a janela não recebe o caminho, e os canais são IPC dela (`webContents.ipc`), com faixa e tamanho de bloco conferidos no main.
- O main grava cada bloco no `mic.wav` antes de pedir o próximo. A ficha é a última a ser gravada, e a marca `importacao.part` faz a abertura seguinte apagar uma importação interrompida.
- Limites por duração (8 h) e por espaço em disco (o WAV mais 200 MB), não por tamanho de arquivo.
- Arquivo que decodifica bem menos do que o cabeçalho declara (mais de 2 s e de 1%) é recusado como incompleto.
- O aviso e o texto da licença vão no app, em `dist/licencas/`.

## Medida
Soma dos processos (working set / memória privada), com conversão e gravação em pedaços, num PC de 32 GB, uma execução cada, num protótipo sem a interface principal:

| Arquivo | Pico (MB) | Tempo |
|---|---|---|
| mp4 com vídeo, 2 h (1.018 MB) | 523 / 359 | 63 s |
| m4a, 2 h | 472 / 311 | 63 s |
| webm com vídeo, 2 h | 472 / 308 | 94 s |
| mp3 44,1 kHz, 1 h | 544 / 385 | 36 s |
| wav, 1 h | 454 / 292 | 27 s |
| ogg, 1 h | 569 / 411 | 39 s |
| flac, 1 h | 463 / 303 | 36 s |

A duração saiu a menos de 70 ms da original, e um tom de 997 Hz conferido em janelas de 20 ms não teve buraco nem repetição nas emendas.

## Alternativas consideradas
- `decodeAudioData` num `OfflineAudioContext`: não cabe (acima).
- ffmpeg: binário grande, mais um processo nativo lendo arquivo alheio e mais licença para cumprir.
- Demux próprio sobre o WebCodecs: um leitor por contêiner para escrever e manter.
- `<audio>` com captura em tempo real: 2 h de arquivo levariam 2 h.

## Consequências
- Formatos: mp3, wav, m4a, mp4, webm, ogg e flac, nos codecs que o Chromium decodifica. AC-3, ALAC, WMA e arquivo protegido são recusados com mensagem.
- Um `wav` ou um `ogg` cortado não declara a duração original: entra só o começo, sem aviso.
- Acima de 2 h a memória não foi medida, nem num notebook de 16 GB. A memória e o tempo da transcrição de um áudio muito longo não foram avaliados.
- Uma reunião importada com data antiga já nasce com o prazo do áudio vencido; apagar continua pedindo confirmação.
- A `mediabunny` passa a ser dependência que lê arquivo não confiável: atualizar com versão exata.
