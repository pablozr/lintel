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

## Verificação adicional

O replay com o módulo original de CPU, busca de largura quatro e lote unitário reproduziu as palavras e os tempos do controle nas duas amostras com vocabulário. Foram 17 erros em 293 palavras humanas e 48 acertos em 80 ocorrências sintéticas. O controle de roteamento usa o mesmo caminho de CPU e não inclui aceleração de glossários. Para exercitá-lo, use `python "$lab/bench.py" gpu --vocabulario ERP,Trello`. O relatório indica `provider` igual a `cpu`. O comando usa a cena presencial do laboratório. Os replays de vocabulário foram medidos separadamente.

Em um ensaio posterior, o worker do Parakeet começou a carregar durante o VAD, depois de iniciado o cronômetro. Os pesos passaram para dentro do arquivo ONNX. Quatro processos novos levaram 10,348, 9,287, 11,627 e 12,904 s na primeira passada, com checkpoints idênticos aos da segunda. A mediana de 10,988 s equivale a 8,34× contra o controle original mais rápido de 91,683 s. A carga de fundo variou. O resultado não demonstra 10× a frio. A sobreposição foi medida à parte e não faz parte do patch consolidado.

Na fala humana sem vocabulário, outra busca com largura dois e o prefixo de 10 ms produziu 7, 20, 11 e 33 erros nas quatro amostras. São 71 erros em 1.254 palavras contra 78 na CPU. Esse ensaio de qualidade não integra a medição de velocidade acima. Um dos grupos piorou frente à GPU anterior e o conjunto já participou de ajustes. Uma redução de dez vezes exigiria no máximo sete erros.

## Reprodução em ambiente isolado

Use uma VM Windows confiável sem dados de usuários, com ferramentas e dependências auditadas. Guarde este diretório fora da cópia de ensaio e defina `$lab` com seu caminho absoluto. A partir da raiz vazia do ensaio, extraia um arquivo Git do Lintel `4ae9a74ad55998992fc2084ae9e684575008f6ce`. Essa é a base histórica, anterior às mudanças na sessão do Parakeet. Não aplique o patch à versão atual nem distribua a cópia.

1. Execute `git apply "$lab/lintel.patch"`, `npm ci` e `npm run fetch:whisper`. Prepare a cena do bench de áudio conforme o [guia](../../docs/evals/README.md). Copie para `models/` somente os oito arquivos de [models.json](models.json). O script confere nomes e SHA-256. Use Python 3.12 ou superior. O controle já pode rodar com `python "$lab/bench.py" cpu`.
2. Extraia em `sherpa/` o código de k2-fsa/sherpa-onnx `4d40f91e0ddedf4bc7937aee5a2ca5862785a745` sem a pasta externa. O arquivo tar.gz usado tinha SHA-256 `8d1942543e6a7237c254c686a0826ac4f92a9423c4ba57c1489b698dfca2f835`. Disponibilize o SDK ONNX Runtime 1.24.4 em `onnxruntime-win-x64-1.24.4/{include,lib}`. Use o terminal x64 do VS 2022 com CMake e Ninja. Defina `NODE_INCLUDE` para a pasta dos headers Node 24.19.0 com `node_api.h`. Execute `& "$lab/build.cmd"`. O script aplica o patch nativo, compila a C API e as duas pontes e copia os pacotes npm 2.0.4 para `pack/node_modules`.
3. Substitua as DLLs do ONNX Runtime no pacote privado `sherpa-onnx-win-x64` pelas do runtime GPU 1.24.4. Disponibilize em `pack/cuda/` as DLLs auditadas de CUDA 12, cuDNN 9, cuBLAS, cuFFT e NVRTC. O laboratório original usava duas cópias privadas da C API. A receita consolidada usa uma compilação para os dois processos e exclui a captura de tensores.
4. Dentro de `pack/`, execute `python "$lab/convert.py"` com ONNX 1.24.0 e NumPy. Preserve os pesos externos junto aos grafos. Volte à raiz. Obtenha de uma compilação confiável revisada um manifesto JSON externo de **todos** os arquivos de `pack/`, com caminhos relativos separados por barra e SHA-256 em hexadecimal minúsculo. Nunca aceite um manifesto fornecido junto com um pacote desconhecido. Ainda não há manifesto publicado ou conjunto fechado de dependências redistribuíveis.
5. Execute `python "$lab/bench.py" gpu --trusted-manifest $manifest`. Para repetir a afinidade original no Ryzen de 12 CPUs lógicas, use a máscara 4092 no processo pai dos dois controles e dos três ensaios. Cada chamada gera um par frio/quente e descarta os arquivos temporários. Descarte ensaios com erro de provedor ou checkpoints divergentes. A inspeção do log é apenas um alerta e não comprova o uso efetivo de CUDA.

Para testar sem inferência, rode `python -B -m unittest` neste diretório. Os testes cobrem o controle CPU, a recusa de manifesto ausente ou incompleto e a alteração da árvore verificada. A checagem local presume uma VM controlada e arquivos imutáveis durante o ensaio. Não protege contra troca após a leitura nem controla a resolução transitiva de DLLs pelo Windows.

## Antes de integrar

- [ ] Recompilar em máquina limpa, fixar versões, licenças e hashes de todas as dependências e dos modelos convertidos, inclusive pesos externos. Validar instalação, atualização, remoção e compatibilidade do ABI com Electron.
- [ ] Testar manifesto autenticado, diretório protegido, busca de DLLs restrita, arquivos adulterados ou extras, junctions e troca entre verificação e carga. Nenhum código do pacote pode rodar antes da validação.
- [ ] Demonstrar o caminho original de CPU por padrão e com qualquer vocabulário. Testar falta de driver, VRAM insuficiente, falha silenciosa do provedor, travamento, cancelamento, retomada e uma única recuperação em CPU sem misturar checkpoints.
- [ ] Testar concorrência, troca de projeto, configuração e modelo, encerramento por inatividade e limites de memória. O mapa de processos do ensaio só admite duas passadas sequenciais da mesma configuração.
- [ ] Repetir com referência humana independente, reuniões longas, sobreposição, números variados de falantes, chamadas e notebooks. Verificar palavras, tempos, identificação de vozes, uso de CPU/VRAM e latência fria e quente contra a versão atual.
