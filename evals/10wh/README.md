# 10WH · Passada final na placa de vídeo

Medições da opção descrita na [ADR-0039](../../docs/adr/0039-gpu-opcional.md). Ela vem desligada. Ligada, o encoder do Parakeet e o modelo de voz rodam na placa de vídeo pelo DirectML.

**As duas metas de 10× (tempo a frio e erros) não foram demonstradas.**

## Tempo a frio

Reunião sintética `presencial-3p`, de 396 s, sem vocabulário. Ryzen 5600G e RTX 3060. Cada execução usa um Electron novo e mede da detecção de fala até a transcrição gravada. Ficam fora o download, a preparação dos modelos na primeira vez e a abertura do Electron.

| Execução | Tempo (s) | WER | DER |
|---|---:|---:|---:|
| CPU | 118,9 e 84,6 | 16,13% | 3,39% |
| DirectML, com um jogo aberto na mesma placa | 21,9, 15,99, 15,38 e 12,97 | 9,68% | 3,97% |

WER é a taxa de palavras erradas. DER é a fração do tempo atribuída ao falante errado, e piorou 0,58 ponto com a placa.

A meta é 8,46 s ou menos, contra o controle mais rápido. As execuções com o jogo aberto não servem como resultado final, porque ele disputa a placa e o processador. Depois delas, a leitura do número de núcleos (1,8 s) saiu do caminho crítico. Esse ganho ainda não foi medido.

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
- Ele acrescentou um "Obrigado." inexistente no fim de 26 trechos. Falta medir com o detector de fala.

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

## Decisões que saíram das medições

- **CUDA foi abandonado.** Teve mediana a frio de 10,99 s na melhor série e cerca de 6 s com os modelos já carregados. Só atende NVIDIA e exigiria distribuir código nativo próprio. O laboratório está no histórico do Git, no commit `822c189`.
- **Vocabulário continua na CPU.** Na placa, a busca com vocabulário aumentou os erros de 17 para 19 em 293 palavras humanas.
- **Os falantes são analisados a cada 2 s, e não a cada 1 s.** O DER foi de 13,35% com 1 s, 11,79% com 2 s, 13,02% com 3 s e 16,49% com 5 s.
- **A placa reproduz a CPU.** A semelhança de cosseno entre as saídas foi 0,99999 no encoder e 1,00000 no TitaNet.

## Falhas cobertas por teste

Os testes com processos simulados cobrem queda do processo, erro ao abrir, falha no download, cancelamento, vocabulário e redução de ruído (`gpu-adapters.test.ts`). Falta provocar essas falhas no app real e medir em placas AMD e Intel, notebooks e reuniões longas.

## Atribuição

O modelo TAGARELA é distribuído sob a licença CC-BY-4.0, e o app mostra o crédito nas configurações.
