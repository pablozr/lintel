# 10WH · Passada final na placa de vídeo

Medições da opção descrita na [ADR-0039](../../docs/adr/0039-gpu-opcional.md). Ela vem desligada; o app a oferece quando a placa passa num teste. Ligada, o encoder do Parakeet e o modelo de voz rodam na placa de vídeo pelo DirectML.

**A meta de 10× no tempo a frio foi atingida em uma cena, a reunião presencial com a máquina livre. Nas outras cenas o ganho vai de 2,7× a 7,2×. A meta de 10× menos erros não foi atingida.**

## Tempo a frio

Ryzen 5600G e RTX 3060. Cada execução usa um Electron novo e mede da detecção de fala até a transcrição gravada. Ficam fora o download, a preparação dos modelos na primeira vez e a abertura do Electron.

### Reunião presencial, máquina livre

`presencial-3p`, sintética, de 396 s, sem vocabulário. Placa e CPU alternadas, cinco pares, todos os da série final:

| Par | Placa (s) | CPU (s) | Ganho |
|---|---:|---:|---:|
| 1 | 4,56 | 45,98 | 10,1× |
| 2 | 4,52 | 45,91 | 10,2× |
| 3 | 4,52 | 45,96 | 10,2× |
| 4 | 4,59 | 45,95 | 10,0× |
| 5 | 4,50 | 45,97 | 10,2× |
| **Mediana** | **4,52** | **45,96** | **10,2×** |

WER, a taxa de palavras erradas: 16,13% na CPU e 9,68% na placa. DER, a fração do tempo atribuída ao falante errado: 3,39% na CPU e 3,97% na placa. A folga sobre os 10× é pequena: séries anteriores, com o código um pouco mais lento, deram 9,6× a 9,9×.

### Outras cenas, máquina livre

Uma execução de cada lado. A mesma cena com fone e sem fone muda só o eco.

| Cena | Placa (s) | CPU (s) | Ganho | WER na placa (mic / chamada) | WER na CPU (mic / chamada) |
|---|---:|---:|---:|---:|---:|
| online-fone, 2 pessoas | 5,00 | 30,30 | 6,1× | 4,31 / 3,89 | 6,09 / 5,75 |
| online-fone, 3 pessoas | 4,84 | 34,89 | 7,2× | 4,24 / 10,80 | 7,91 / 13,37 |
| online-sem-fone, 2 pessoas | 11,59 | 31,01 | 2,7× | 3,81 / 3,89 | 6,85 / 5,75 |
| online-sem-fone, 3 pessoas | 12,23 | 35,53 | 2,9× | 4,24 / 10,80 | 8,47 / 13,37 |
| segunda-reuniao, grupo 1 | 3,82 | 25,73 | 6,7× | 15,64 | **13,07** |

- **Sem fone, o cancelamento de eco é o que segura:** ele roda na CPU e leva cerca de 8 s, com a placa parada.
- **Na `segunda-reuniao` a placa não ajuda no texto.** Nos três grupos: 15,64, 17,21 e 18,18% na placa, contra 13,07, 17,02 e 18,88% na CPU.

### Reunião de 1 hora

A `presencial-3p` repetida até 3.600 s. Uma execução na CPU e duas na placa:

| | Tempo | WER | DER |
|---|---:|---:|---:|
| CPU | 511,0 s (8 min 31 s) | 17,28% | 3,45% |
| Placa | 40,8 s e 39,3 s | 10,17% | 3,32% |

O ganho é de cerca de 13×. Na placa, a detecção de fala leva 11 s e segura o resto; os falantes levam 28,5 s.

### Placa ocupada por outro programa

Com o Roblox Studio aberto, a mesma reunião presencial levou de 5,5 a 23,3 s na placa. Em uma das rodadas a placa já estava em 96% antes de começar. A CPU, nas mesmas condições, levou de 53 a 110 s. Nenhuma rodada caiu para a CPU.

Para repetir, com o áudio preparado por `npm run bench:audio` e o computador sem outra carga: `npm run bench:pipeline -- <pasta> --gpu`. Sem `--gpu`, mede a CPU.

## Erros de palavra

Fala humana, sem vocabulário e sem o detector de fala do app. Número por extenso e em algarismos contam como iguais nos dois modelos ("mil e novecentos" e "1900").

| Conjunto | Palavras (aprox.) | Modelo atual, CPU | TAGARELA, placa |
|---|---:|---:|---:|
| FLEURS, leitura | 8.560 | 430 (5,02%) | 429 (5,01%) |
| MuPe, espontânea | 4.990 | 926 (18,55%) | 657 (13,16%) |
| NURC, espontânea | 5.700 | 1.178 (20,68%) | 913 (16,03%) |

Sem igualar os números, o TAGARELA perde na leitura: 607 erros contra 457. Ele escreve números por extenso com mais frequência, e quem lê a ata vê essa diferença.

- Não sabemos se MuPe e NURC participaram do treino do TAGARELA. Se participaram, o ganho está inflado.
- Os autores informam que ele erra mais que o original no MLS (10,8% contra 6,4%).
- Ele acrescentou um "Obrigado." inexistente no fim de 26 trechos. Com o detector de fala do app, isso some, e ele erra 410 palavras no FLEURS, 701 no MuPe e 971 no NURC. O modelo atual ainda não foi medido com o detector: esses números não servem para comparar os dois.

### Por que não há 10× menos erros

Em outra amostra humana, de 1.915 palavras, o modelo atual errou 133. A meta seria no máximo 13.

| Sistema | Erros |
|---|---:|
| Parakeet original, CPU | 133 |
| Whisper Large V2 | 112 |
| Whisper Large V3 | 105 |
| Whisper Large V3 Turbo | 91 |
| Melhor voto entre três modelos | 84 |

Seis sistemas foram comparados e 28 palavras não apareceram em nenhum deles. Portanto, escolher entre essas saídas não chega a 13. Zero erros também não é uma meta verificável em fala espontânea: parte da diferença é grafia, hesitação ou trecho que a própria referência não resolve.

### Fala espontânea de reunião: Senado Federal

Seis reuniões de comissão, de cerca de 16 minutos cada, com o áudio e as notas taquigráficas publicados pelo [Senado](https://www12.senado.leg.br/institucional/documentos/politica-de-uso-do-portal-do-senado-federal) (códigos 13325, 13455, 13639, 13817, 14018 e 14249). A cadeia completa do app, na placa:

- 2.319 erros em 11.685 palavras (**19,85%**), depois de igualar formas orais ("pra" e "para"). Por reunião, de 13,4% a 24,8%.
- Falante certo em 86,4% das palavras.
- 86,3 s de processamento para as seis.

O número absoluto está inflado: a nota taquigráfica é um texto editado, sem hesitações e com a concordância corrigida. Ele serve para comparar versões da cadeia entre si. A CPU ainda não foi medida nesse conjunto. Outras seis reuniões ficam guardadas, sem uso, para a prova final de qualquer mudança que prometa menos erros.

## Teste da placa antes da oferta

Um lote do TitaNet (8 trechos de 1.008 quadros), no mesmo PC:

| | Tempo por lote |
|---|---:|
| RTX 3060, pelo DirectML | 34 a 46 ms |
| Ryzen 5600G, 5 threads | 1.086 ms |

O limite para oferecer é de 200 ms. Com os modelos já preparados, ler as placas do registro leva 49 ms e o teste inteiro, cerca de 1 s.

## Decisões que saíram das medições

- **CUDA foi abandonado.** Teve mediana a frio de 10,99 s na melhor série e cerca de 6 s com os modelos já carregados. Só atende NVIDIA e exigiria distribuir código nativo próprio. O laboratório está no histórico do Git, no commit `822c189`.
- **Vocabulário continua na CPU.** Na placa, a busca com vocabulário aumentou os erros de 17 para 19 em 293 palavras humanas.
- **Os falantes são analisados a cada 2 s, e não a cada 1 s.** O DER foi de 13,35% com 1 s, 11,79% com 2 s, 13,02% com 3 s e 16,49% com 5 s.
- **O encoder é dividido em duas metades, cada uma em sua thread.** Elas abrem ao mesmo tempo, e a segunda trabalha em um lote enquanto a primeira faz o seguinte.
- **As vozes vão para a placa janela por janela,** sem esperar a segmentação da reunião toda.
- **Detecção de fala em paralelo foi descartada.** Economizaria 0,7 s, mas mudou o resultado em 22 de 29 trilhas, inclusive no modo padrão.
- **A placa reproduz a CPU.** A semelhança de cosseno entre as saídas foi 0,99999 no encoder e 1,00000 no TitaNet.

## Falhas cobertas por teste

Os testes com processos simulados cobrem queda do processo, erro ao abrir, falha no download, cancelamento, vocabulário e redução de ruído (`gpu-adapters.test.ts`). Falta provocar essas falhas no app real e medir em placas AMD e Intel, notebooks e reuniões longas.

## Atribuição

O modelo TAGARELA é distribuído sob a licença CC-BY-4.0, e o app mostra o crédito nas configurações.
