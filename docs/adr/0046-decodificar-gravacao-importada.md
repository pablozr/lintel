# 0046. Decodificar a gravação importada com WebCodecs e mediabunny, em pedaços

Estado: aceita
Data: 2026-12-30

## Contexto
Importar um arquivo de áudio ou vídeo pede convertê-lo em PCM 16 kHz mono (`mic.wav`), com o que o app já traz e sem ffmpeg. O risco é a memória. O `decodeAudioData` decodifica o arquivo inteiro na memória: somando os processos do app, 1 h de WAV estéreo a 48 kHz chegou a 4,2 GB de working set e 2 h falharam com `EncodingError`.

## Decisão
- O `AudioDecoder` (WebCodecs) do Chromium decodifica, e a `mediabunny` 1.66.8 (MPL-2.0, sem script de instalação, só dependências de tipos) lê o contêiner. Ela fica em `devDependencies`: o esbuild a empacota no `decode-preload.js`. O renderer principal não cresce.
- Uma janela oculta, com sandbox, criada a cada arquivo, faz a leitura por faixas e a conversão. O arquivo é entrada não confiável: a janela não recebe o caminho, e os canais de decodificação são IPC dela (`webContents.ipc`), com faixa e tamanho de bloco conferidos no main.
- O sandbox sozinho não basta: quem controlar o processo dela tem o que a janela tiver. Por isso ela fica isolada do resto do app:
  - sessão própria e em memória, com toda permissão negada (pedido, consulta e dispositivo);
  - origem própria (`app://decodificador`), que só serve a página em branco, com CSP `default-src 'none'`. O preload é o script do app e não precisa de worker nem de conexão;
  - todo pedido de rede cancelado no `webRequest`, porque a CSP da página não vale para o preload. O WebRTC não passa por ele: um proxy que não existe e a política `disable_non_proxied_udp` o barram;
  - os canais do app só atendem as janelas da lista (a principal e a mini, em `platform/ipc`), e os avisos do main só vão para elas. Janela nova começa sem acesso.
- O smoke `importar-audio` abre essa janela com um preload hostil e confere que canal do app, `fetch`, WebSocket e microfone são recusados. O WebRTC não entra nele, porque não alcança o `127.0.0.1`: foi medido à mão pelo IP da rede (sem as duas barreiras saíram pacotes UDP e TCP; com elas, nenhum), e o teste de unidade confere a configuração. Nesse passo o smoke roda sem `use-fake-ui-for-media-stream`, que passaria por cima da recusa do microfone.
- O main grava cada bloco no `mic.wav` antes de pedir o próximo. A ficha é a última a ser gravada, e a marca `importacao.part` faz a abertura seguinte apagar uma importação interrompida.
- O `AudioDecoder` do Chromium ignora saltos nos tempos: a amostra sai colada na anterior. O silêncio é reposto comparando o tempo do pacote de cada pedaço com o que já foi entregue (no ogg, os tempos vêm da posição gravada em cada página, porque o leitor soma durações). O atraso é reposto quando passa de 0,1 s, então saltos curtos se somam e o arredondamento não se acumula. Isso conta com um pedaço decodificado por pacote, na ordem, o que foi medido em mp3, aac, opus, vorbis e flac. Isso pede uma segunda passada pelo arquivo, só de tempos; PCM e G.711 não passam por ela.
- Contra uma janela comprometida, o main também limita leituras pendentes (32 e 128 MiB), o total lido (8 vezes o arquivo mais 256 MiB; o máximo medido foi 3 vezes, num ogg de 1 h) e a conferência do cabeçalho (2 min), e a sessão recusa download. Leitura menor que a pedida (arquivo que encolheu) é erro.
- Limites por duração (8 h) e por espaço em disco (o WAV mais 200 MB), não por tamanho de arquivo.
- Arquivo que decodifica bem menos do que o cabeçalho declara (mais de 2 s e de 1%) é recusado como incompleto. Quando o cabeçalho não declara duração, o app avisa que não dá para conferir e deixa importar.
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
- Um WAV cortado ainda declara o tamanho original no cabeçalho, mas o decodificador conta só o que há. O app compara o tamanho do bloco `data` com o do arquivo, avisa que ele parece incompleto e deixa importar. Os tamanhos 0 e 0xFFFFFFFF (WAV gravado em streaming) e o RF64 não geram aviso.
- mp4 fragmentado, webm gravado ao vivo (o do `MediaRecorder`) e ogg não declaram a duração: cortados, entra só o começo. Não há como recusar; o app mostra o aviso para todo arquivo desses, inteiro ou não.
- Um mp3 de taxa constante sem cabeçalho de duração, cortado, declara só o que sobrou: entra sem aviso.
- O áudio pode ficar até 0,1 s adiantado em relação aos tempos do arquivo. No vorbis o salto só foi conferido com arquivos gerados pelo ffmpeg.
- Num ogg encadeado (vários fluxos em sequência) só o primeiro trecho entra; o aviso pede para conferir a duração depois de importar.
- App morto entre a gravação da ficha e a entrada na fila deixa a reunião na lista, sem commit nem transcrição (a gravação ao vivo tem a mesma janela).
- Acima de 2 h a memória não foi medida, nem num notebook de 16 GB. A memória e o tempo da transcrição de um áudio muito longo não foram avaliados.
- Uma reunião importada com data antiga já nasce com o prazo do áudio vencido; apagar continua pedindo confirmação.
- A `mediabunny` passa a ser dependência que lê arquivo não confiável: atualizar com versão exata.
