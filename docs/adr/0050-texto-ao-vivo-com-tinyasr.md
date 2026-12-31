# 0050. Texto ao vivo com o TinyASR, com o Whisper de reserva (substitui em parte a 0009 e a 0026)

Estado: aceita
Data: 2026-12-31

## Contexto
O rascunho ao vivo cortava a gravação em pedaços de 5 a 10 s e os passava pelo Whisper small. O texto chegava atrasado, e em muitos notebooks o benchmark nem o ligava. O TinyASR é um motor de streaming: recebe o áudio conforme ele chega e devolve palavras firmes e um palpite do que ainda está sendo dito.

A medida, sobre as reuniões de teste em português (issue #101):

| | TinyASR | Whisper small |
|---|---|---|
| Palavras erradas, voz humana | 10,1% | 18,3% |
| Palavras erradas, chamada com 2 pessoas | 7,2% | 10,6% |
| Palavras erradas, chamada com 3 pessoas | 13,5% | 18,3% |
| Palavras erradas, presencial | 17,5% | 26,1% |
| Atraso do texto | 0,2 a 0,3 s | 6,5 a 13,7 s |
| Processador | 0,6 a 0,7 núcleo | 3,9 a 5,9 núcleos |

O atraso do TinyASR foi medido com o áudio entregue sem espera. O app manda pedaços de 1 s, então o texto aparece perto de 1 s depois da fala.

## Decisão
- O texto ao vivo usa o TinyASR, com o modelo de inglês, espanhol, italiano e português, em modo português.
- Os três arquivos (35 MB: motor em WebAssembly, modelo e detector de fala) vêm do repositório do projeto, num commit fixo, conferidos por tamanho e SHA-256. O download é o último dos modelos de voz e tem pasta e fila próprias, para nunca segurar o da passada final; sem ele, os modelos contam como prontos. Quem atualiza o app recebe os arquivos ao parar a primeira gravação.
- O motor roda em WebAssembly num `utilityProcess` de prioridade baixa, que vive enquanto a reunião grava. O binário nativo não tem assinatura, e o Smart App Control do Windows o bloqueia.
- De fone e sem vazamento, cada trilha tem uma sessão e mostra o falante. Sem fone, no presencial ou depois que o app acha a chamada vazando no microfone, só o microfone é ouvido, sem falante.
- O benchmark não decide mais se o ao vivo liga. Se o motor não está na máquina, cai, ou fica 15 s para trás, o app volta à regra antiga: o Whisper small se o benchmark liberou, ou nada. A gravação não para em nenhum desses casos.
- O texto ao vivo continua sendo rascunho e some ao parar. A ata usa só a passada final do Parakeet, que ouve cada trecho inteiro e depois do cancelamento de eco.
- O vocabulário do projeto não vai para o TinyASR: na medida, ele acertou os mesmos 19 de 120 termos com e sem a lista.

## Alternativas consideradas
- Manter o Whisper small: mais lento, mais pesado e com mais erros no mesmo áudio.
- Parakeet ao vivo: o modelo da passada final não é de streaming, e teria de ouvir pedaços curtos, onde ele erra mais.
- Usar o texto ao vivo como transcrição final: ele não tem os falantes de cada trilha separados por voz nem o cancelamento de eco, e escreve cada palavra sem ouvir o resto da frase.

## Consequências
- Notebooks em que o benchmark deixava o ao vivo desligado passam a ter o texto, com um processo a mais durante a chamada (perto de 200 MB de memória). O limite de 15 s tira o motor de uma máquina que não acompanha.
- O projeto é novo e de um autor só. O commit fixo evita surpresa, mas correções só entram trocando o commit e os hashes aqui. Se o repositório sair do ar, máquinas novas ficam com a reserva.
- O TinyASR é Apache-2.0 e o detector de fala Silero é MIT. O app baixa os arquivos da origem e não os redistribui.
- O Whisper small e o benchmark continuam, só para a reserva.
