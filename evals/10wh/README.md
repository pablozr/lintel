# 10WH · Passada final com CUDA no Windows

**Rascunho de laboratório.** O app continua na CPU. A [ADR-0039](../../docs/adr/0039-gpu-opcional.md) ainda depende de um pacote verificável, recuperação de falhas e avaliação independente. Os patches servem apenas para uma cópia descartável das revisões abaixo.

## Medições do laboratório

Windows x64, Ryzen 5600G e RTX 3060. Reunião sintética presencial-3p de 396 s, sem vocabulário. Cada ensaio processou o áudio duas vezes no mesmo Electron, de VAD até gravação da transcrição, com checkpoint novo e reconhecimento e diarização concorrentes. A segunda execução reteve os processos e modelos. A abertura do Electron, a fila, os downloads, a conversão e a instalação ficaram fora do relógio. Prioridade normal, dez CPUs lógicas disponíveis, três threads para ASR e duas para falantes. A carga de fundo variou.

| Ensaio | Frio (s) | Quente (s) | CPU total quente | WER | DER |
|---|---:|---:|---:|---:|---:|
| CPU inicial | 91,683 | 78,960 | 95,2% | 16,13% | 3,39% |
| GPU 1 | 12,608 | 5,957 | 88,8% | 14,01% | 2,98% |
| GPU 2 | 15,538 | 5,808 | 85,9% | 14,01% | 2,98% |
| GPU 3 | 14,698 | 6,259 | 93,0% | 14,01% | 2,98% |
| CPU final | 99,522 | 122,346 | 98,7% | 16,13% | 3,39% |

Os controles usam modelos originais no mesmo ensaio de reutilização. Comparando o controle mais rápido à mediana GPU, o ganho foi **13,25× quente e 6,24× frio**. As três transcrições GPU coincidiram. Os resultados combinam várias mudanças e uma única cena. A medição antecede a consolidação dos patches deste diretório.

- Parakeet com encoder convertido para FP16, 48 convoluções pontuais convertidas em operações matriciais, lotes de quatro, decoder e joiner em CPU. Pausa de 600 ms e prefixo de 10 ms de silêncio com compensação nos tempos.
- Segmentação em lotes de 64 com avanço de 3 s em vez de 1 s. A primeira passada extraiu 244 amostras em vez de 742. TitaNet com máscara, duas linhas de extração de características e lotes de até oito. A segunda passada agrupou 70 turnos por duração e restaurou a ordem.
- Em quatro grupos de fala humana sem vocabulário, a CPU errou 8/195, 20/293, 14/265 e 36/501 palavras. A GPU errou 7, 19, 14 e 34. Só o último grupo foi medido depois do ajuste. A maior parte da amostra participou da exploração.
- Em outro ensaio, com vocabulário e busca de largura oito na GPU, os acertos sintéticos subiram de 48 para 52 em 80 ocorrências, mas os erros humanos subiram de 17 para 19 em 293 palavras. **Todo trabalho com vocabulário permanece na CPU original.** O comando do laboratório seleciona a CPU antes de consultar o pacote quando recebe termos. O worker CUDA ainda recusa termos como segunda proteção.

## Grafo otimizado antes da carga

Experimento separado com [otimização offline do ONNX Runtime](https://onnxruntime.ai/docs/performance/model-optimizations/graph-optimizations.html) 1.24.4, pesos embutidos, CUDA, TF32 desativado e otimização de grafo desativada na carga do modelo NeMo. Mesma cena sintética. Os seis pares frio/quente em segundos foram 25,279/5,978, 10,519/6,197, 14,184/8,346, 11,372/6,487, 14,585/6,269 e 20,459/9,780. Medianas de 14,384 e 6,378 s. O encoder levou de 5,239 a 12,356 s para inicializar. Os seis arquivos de transcrição tiveram o mesmo SHA-256 do ensaio GPU anterior, WER 14,01% e DER 2,98%. Nenhuma execução atingiu os 9,168 s frios necessários contra o controle histórico de 91,683 s. A carga do sistema variou e o controle não foi intercalado. Não há evidência para distribuir esse grafo.

### Otimização do grafo durante a carga

Seis processos novos alternaram otimização normal e desativada para as sessões NeMo. O encoder usou pesos embutidos no grafo original. Mantivemos carregamento CUDA sob demanda, uma thread intra-op sem espera ativa no reconhecimento e sobreposição com o preparo da reunião. O relógio interno exclui validação do pacote e abertura do Electron.

| Par | Normal frio / quente (s) | Desativada frio / quente (s) |
|---|---|---|
| 1 | 23,468 / 5,920 | 13,606 / 12,365 |
| 2 | 18,139 / 7,150 | 20,233 / 9,369 |
| 3 | 15,585 / 5,736 | 19,356 / 8,257 |

Otimização normal venceu em dois dos três pares frios e em todos os quentes. O SHA-256 das seis transcrições coincidiu com o resultado GPU anterior. Cada par interno repetiu o checkpoint, com WER 14,01% e DER 2,98%. A carga de fundo variou. Nenhum resultado chega a 9,168 s frios.

## Votação em fala humana

Uma reunião, seis grupos de frases inteiras em 0–94, 94–250, 250–400, 400–650, 650–800 e 800–1000 s. A referência delimitou os trechos e serviu para pontuar. Nenhum modelo recebeu o texto. Os dois sistemas adicionais usaram a trilha de sistema com margem de 150 ms e cortes no quadro de 100 ms de menor energia entre 18 e 28 s. O Parakeet original usou as janelas de fala do ensaio anterior. A comparação mede as configurações completas, sem isolar o efeito dos pesos.

| Palavras | CPU original | GPU ajustada | Whisper Turbo | Parakeet pt-BR | Voto | Ausentes |
|---:|---:|---:|---:|---:|---:|---:|
| 195 | 8 | 7 | 6 | 20 | 7 | 0 |
| 293 | 20 | 19 | 11 | 27 | 10 | 3 |
| 265 | 14 | 14 | 11 | 21 | 10 | 1 |
| 501 | 36 | 34 | 28 | 57 | 21 | 9 |
| 287 | 22 | 21 | 18 | 25 | 18 | 12 |
| 374 | 33 | 34 | 17 | 27 | 19 | 4 |
| **1915** | **133** | **129** | **91** | **177** | **85** | **29** |

Whisper Large V3 Turbo via faster-whisper, CUDA FP16, português, busca de largura cinco, temperatura zero, sem contexto anterior. [Parakeet pt-BR de alefiury](https://huggingface.co/alefiury/parakeet-tdt-v3-ptBR-30s-onnx/tree/467eab0884532adfb9d532c074efa1230962ce34) em INT8, onnx-asr 0.13 em CPU com três threads. O voto alinha a GPU ajustada e o pt-BR ao Turbo, que desempata. No sexto trecho o Turbo sozinho venceu o voto e a GPU perdeu por uma palavra para a CPU. A votação custa três inferências, sem validação de tempos ou de falantes. Não foi integrada ao app.

Para repetir a pontuação com dados locais, execute `node evals/10wh/consensus.mjs arquivo.json` no Node 24.19. O arquivo é uma lista de objetos com `ref`, `plainCPU`, `alignGPU`, `turbo` e `pt`, cada campo um vetor de até 2000 palavras normalizadas por `normalizar` de `evals/audio/metricas.ts`. Mantenha os textos fora do Git. A saída só contém contagens. Ausentes conta ocorrências da referência que nenhum dos quatro sistemas produziu no respectivo trecho. Mesmo permitindo reordenação e repetição livres, selecionar palavras dessas saídas deixa pelo menos 29 erros. A meta de 10× exige no máximo 13. Isso não limita um modelo que gere palavras novas.

### Comparação com Whisper Large V2 e V3

Com os mesmos cortes de baixa energia, avaliamos os pesos locais do [Large V2](https://huggingface.co/Systran/faster-whisper-large-v2/tree/f0fe81560cb8b68660e564f55dd99207059c092e) e do [Large V3](https://huggingface.co/Systran/faster-whisper-large-v3/tree/edaa852ec7e145841d8ffdb056a99866b5f0a478). Conferimos os hashes dos arquivos de cada revisão. Usamos faster-whisper 1.2.1 e CTranslate2 4.8.3, CUDA FP16 e os mesmos parâmetros do Turbo. A avaliação reutiliza a reunião de exploração e não mede diarização nem latência do app.

Para repetir, execute `python evals/10wh/compare_whisper.py PASTA_DA_REUNIAO TRECHOS.json PASTA_V2 PASTA_V3`. Use a pasta com `verdade.json` e `sistema.wav`, o arquivo de seis trechos descrito acima na mesma ordem e os dois diretórios locais dos modelos verificados. O script abre um processo por modelo em sequência. As transcrições intermediárias ficam em pasta temporária privada durante o ensaio. A saída contém somente contagens. O comparador rejeita divergências na referência normalizada antes de somar os erros. Os dois votos usam Turbo para desempatar. O voto Whisper usa V2 e V3. O misto usa Parakeet GPU e V3.

| Palavras | V2 | V3 | Voto Whisper | Voto misto | Ausentes nos seis sistemas |
|---:|---:|---:|---:|---:|---:|
| 195 | 4 | 4 | 3 | 4 | 0 |
| 293 | 18 | 13 | 13 | 10 | 3 |
| 265 | 13 | 10 | 11 | 11 | 1 |
| 501 | 34 | 34 | 25 | 24 | 9 |
| 287 | 20 | 17 | 18 | 18 | 11 |
| 374 | 23 | 27 | 18 | 17 | 4 |
| **1915** | **112** | **105** | **88** | **84** | **28** |

O voto misto reduz os erros de 133 para 84 (36,8%) e melhora em uma palavra o voto anterior. Ainda custa três inferências e não tem tempos nem atribuição de falantes validados. O mínimo de 28 erros ao selecionar palavras das seis saídas continua acima da meta de 13. Os ensaios usaram processos locais separados por modelo. O comando consolidado foi testado com modelos simulados e o comparador com as saídas reais.

## Verificação adicional

O replay com o módulo original de CPU, busca de largura quatro e lote unitário reproduziu as palavras e os tempos do controle nas duas amostras com vocabulário. Foram 17 erros em 293 palavras humanas e 48 acertos em 80 ocorrências sintéticas. O controle de roteamento usa o mesmo caminho de CPU e não inclui aceleração de glossários. Para exercitá-lo, use `python "$lab/bench.py" gpu --vocabulario ERP,Trello`. O relatório indica `requestedProvider` igual a `cpu`. O comando usa a cena presencial do laboratório. Os replays de vocabulário foram medidos separadamente.

Em um ensaio posterior, o worker do Parakeet começou a carregar durante o VAD, depois de iniciado o cronômetro. Os pesos passaram para dentro do arquivo ONNX. Quatro processos novos levaram 10,348, 9,287, 11,627 e 12,904 s na primeira passada, com checkpoints idênticos aos da segunda. A mediana de 10,988 s equivale a 8,34× contra o controle original mais rápido de 91,683 s. A carga de fundo variou. O resultado não demonstra 10× a frio. A sobreposição foi medida à parte e não faz parte do patch consolidado.

Na fala humana sem vocabulário, outra busca com largura dois e o prefixo de 10 ms produziu 7, 20, 11 e 33 erros nas quatro amostras. São 71 erros em 1.254 palavras contra 78 na CPU. Esse ensaio de qualidade não integra a medição de velocidade acima. Um dos grupos piorou frente à GPU anterior e o conjunto já participou de ajustes. Uma redução de dez vezes exigiria no máximo sete erros.

### Repetição com processos novos e trecho reservado

No mesmo laboratório, repetir a carga em paralelo com o VAD e os pesos internos levou 12,973, 11,138 e 15,643 s a frio. A variante que mapeou o arquivo ORT em memória somente para leitura levou 32,257, 13,125 e 13,268 s. As medianas de 12,973 e 13,268 s ficaram acima do limite de 9,168 s para 10× contra o controle de 91,683 s. Nenhuma das variantes substitui a receita do patch. Os números excluem a verificação criptográfica e vêm da base histórica. Não medem o aplicativo distribuído.

| Palavras de referência | CPU | GPU | GPU com busca de largura dois | Whisper Small Q5 |
|---|---:|---:|---:|---:|
| 1.254 já avaliadas | 78 | 74 | 71 | 344 |
| 287 reservadas | 22 | 21 | 21 | 90 |
| 1.541 no total | 100 | 95 | 92 | 434 |

As células mostram erros de palavra sem vocabulário. O quinto trecho usa falas completas entre 650 e 800 s do mesmo corpus humano. O Whisper recebeu cada trecho inteiro, sem VAD e sem lista de termos. Ele omitiu frases longas. A melhor configuração errou 92 palavras, acima da meta de dez. Ela não é a configuração das medições de velocidade.

## Reprodução em ambiente isolado

Use uma VM Windows confiável sem dados de usuários, com ferramentas e dependências auditadas. Mantenha o checkout deste PR separado da cópia de ensaio e defina `$lab` com o caminho absoluto de `evals/10wh` nesse checkout. Use Node 24.19.0 para executar o verificador TypeScript. A partir da raiz vazia do ensaio, extraia um arquivo Git do Lintel `4ae9a74ad55998992fc2084ae9e684575008f6ce`. Essa é a base histórica, anterior às mudanças na sessão do Parakeet. Não aplique o patch à versão atual nem distribua a cópia.

1. Execute `git apply "$lab/lintel.patch"`, `npm ci` e `npm run fetch:whisper`. Prepare a cena do bench de áudio conforme o [guia](../../docs/evals/README.md). Copie para `models/` somente os oito arquivos de [models.json](models.json). O script confere nomes e SHA-256. Use Python 3.12 ou superior. O controle já pode rodar com `python "$lab/bench.py" cpu`.
2. Extraia em `sherpa/` o código de k2-fsa/sherpa-onnx `4d40f91e0ddedf4bc7937aee5a2ca5862785a745` sem a pasta externa. O arquivo tar.gz usado tinha SHA-256 `8d1942543e6a7237c254c686a0826ac4f92a9423c4ba57c1489b698dfca2f835`. Disponibilize o SDK ONNX Runtime 1.24.4 em `onnxruntime-win-x64-1.24.4/{include,lib}`. Use o terminal x64 do VS 2022 com CMake e Ninja. Defina `NODE_INCLUDE` para a pasta dos headers Node 24.19.0 com `node_api.h`. Execute `& "$lab/build.cmd"`. O script aplica o patch nativo, compila a C API e as duas pontes e copia os pacotes npm 2.0.4 para `pack/node_modules`.
3. Substitua as DLLs do ONNX Runtime no pacote privado `sherpa-onnx-win-x64` pelas do runtime GPU 1.24.4. Disponibilize em `pack/cuda/` as DLLs auditadas de CUDA 12, cuDNN 9, cuBLAS, cuFFT e NVRTC. O laboratório original usava duas cópias privadas da C API. A receita consolidada usa uma compilação para os dois processos e exclui a captura de tensores.
4. Dentro de `pack/`, execute `python "$lab/convert.py"` com ONNX 1.24.0 e NumPy. Preserve os pesos externos junto aos grafos. Volte à raiz. O verificador requer dois arquivos ao lado de `pack/`. O primeiro é `manifest.json`, UTF-8 compacto sem BOM nem quebra final, serializado por `JSON.stringify` na ordem `{"format":"lintel-gpu-win32-x64-v1","revision":"...","files":{...}}`. Cada entrada de `files` associa o caminho relativo com barras normais ao SHA-256 hexadecimal minúsculo. O segundo é `manifest.sig`, a assinatura Ed25519 binária de 64 bytes sobre a sequência exata do manifesto.
5. Obtenha por canal independente uma política JSON confiável com `publicKey` (PEM público), `revision` e `files` (lista completa de caminhos esperados, incluindo DLLs CUDA). Guarde-a fora do pacote e passe seu caminho em `$release`. Jamais use a chave ou a política do próprio pacote. A verificação roda antes de incluir CUDA no PATH. Nenhuma chave de produção ou distribuição assinada foi publicada.
6. Execute `python "$lab/bench.py" gpu --trusted-release $release`. Para repetir a afinidade original no Ryzen de 12 CPUs lógicas, use a máscara 4092 no processo pai dos dois controles e dos três ensaios. Cada chamada gera um par frio/quente e descarta os arquivos temporários. Descarte ensaios com erro de provedor ou checkpoints divergentes. O campo `verificationMs` registra à parte a validação dos modelos e do pacote antes do Electron. O campo `firstResultMs` mede desde o início da verificação até o retorno da primeira passada no Electron, incluindo o lançamento do processo. O campo `coldMs` preserva o intervalo interno da tabela. As medições históricas não incluem `firstResultMs`. O campo `requestedProvider` é a configuração solicitada. A inspeção do log é apenas um alerta e não comprova o uso efetivo de CUDA.

Para testar sem inferência, rode `python -B -m unittest` neste diretório. Os testes cobrem o controle CPU, a prioridade do vocabulário sobre a GPU, a interrupção antes do Electron se a verificação falhar e a alteração da árvore verificada. A checagem local presume uma VM controlada e arquivos imutáveis durante o ensaio. Não protege contra troca após a leitura nem controla a resolução transitiva de DLLs pelo Windows.

## Proteções em avaliação

O laboratório usa o verificador de assinatura e integridade em `verify-gpu-pack.ts`. As medições de tempo acima não incluem essa verificação. O coordenador `final-inference.ts` ainda está isolado do fluxo de produção. Seus testes simulam falhas, prazo vencido e cancelamento. O chamador deve definir o prazo da tentativa conforme a duração da reunião. O coordenador exige confirmação separada de CUDA no reconhecimento, na segmentação e nos embeddings. Um prazo vencido exige o encerramento confirmado dos processos antes da recuperação. Falha ao fechar impede a recuperação. Ele exige uma tentativa que mantenha palavras, turnos e centroides privados até o sucesso das duas etapas, informe os provedores observados e aguarde a saída dos processos antes de abrir uma única tentativa limpa em CPU. Não repita o caso de uso inteiro após uma falha, pois ele já salva checkpoints e vozes.

## Antes de integrar

- [ ] Recompilar em máquina limpa, fixar versões, licenças e hashes de todas as dependências e dos modelos convertidos, inclusive pesos externos. Validar instalação, atualização, remoção e compatibilidade do ABI com Electron.
- [ ] Testar manifesto autenticado, diretório protegido, busca de DLLs restrita, arquivos adulterados ou extras, junctions e troca entre verificação e carga. Nenhum código do pacote pode rodar antes da validação.
- [ ] Demonstrar o caminho original de CPU por padrão e com qualquer vocabulário. Testar falta de driver, VRAM insuficiente, falha silenciosa do provedor, travamento, cancelamento, retomada e uma única recuperação em CPU sem misturar checkpoints.
- [ ] Testar concorrência, troca de projeto, configuração e modelo, encerramento por inatividade e limites de memória. O mapa de processos do ensaio só admite duas passadas sequenciais da mesma configuração.
- [ ] Repetir com referência humana independente, reuniões longas, sobreposição, números variados de falantes, chamadas e notebooks. Verificar palavras, tempos, identificação de vozes, uso de CPU/VRAM e latência fria e quente contra a versão atual.
