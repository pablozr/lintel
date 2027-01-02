# 0055. Cartões e respostas da prova de estresse ficam fora dos requisitos

Estado: proposta
Data: 2027-01-01

Complementa a ADR 0036, a 0049 e a 0051.

## Contexto
A ADR 0051 deixou duas perguntas para a tela: onde ficam as respostas da pessoa, e o que fazer com `requisitos/estresse.yaml`, que abriria uma versão nova da etapa, sem aprovação. O cartão também não tem identificador, o arquivo é reescrito a cada prova e o campo `muda` era um texto corrido, sem caminhos para escolher.

## Decisão
- **Cartões em `projeto/estresse.yaml`.** Rodar a prova não muda a aprovação de nenhuma etapa. A skill `estresse` só pode escrever nesse arquivo, como a do estado atual só escreve em `atual/`.
- **Respostas em `projeto/respostas-estresse.yaml`, escrito só pelo app**, no desenho de `projeto/falas-sem-requisito.yaml`. Uma prova nova não apaga resposta. Cada uma guarda uma cópia da situação, do texto do requisito, de todos os caminhos e da escolha: um caminho, texto próprio, perguntar na próxima reunião ou descartar.
- **A resposta entra nos requisitos como item `inferido`, com uma pergunta em aberto.** O formato dos requisitos não muda. Situação sem resposta vira só a pergunta, e a descartada não vai.
- `muda` passa a ser uma lista de dois a três caminhos, com `se` e `entao`. O arquivo diz também as lentes usadas, para a tela mostrar o que foi olhado quando não há cartão. O texto corrido é recusado, com o aviso de rodar a prova de novo.
- A resposta só se liga ao cartão com a mesma situação, o mesmo alvo e os mesmos caminhos, letra por letra. Cartão parecido é outra situação.
- Se o requisito muda de texto, a resposta fica guardada, mas não vai aos requisitos até a pessoa confirmar. Se ele é retirado, só dá para descartar ou desfazer.
- O código monta um pedido único ao agente e reconhece o que já entrou pelo texto da pergunta, que o agente copia. Tentar de novo leva só o que falta. Resposta que já entrou fica travada: muda pelo chat da etapa.
- O `requisitos/estresse.yaml` antigo não é lido nem apagado. Nenhuma versão do app rodava a skill.

## Alternativas consideradas
- Manter os cartões em `requisitos/` e ignorá-los na aprovação: a regra de "a pasta mudou" ganharia uma exceção só para um arquivo.
- Guardar a resposta dentro do cartão: a prova seguinte apagaria a decisão, e o agente poderia escrevê-la.
- Pedir um identificador ao agente: nada garante que ele dê o mesmo ID à mesma situação na prova seguinte.
- Ligar por semelhança de texto: um erro poria uma decisão numa situação que a pessoa não leu.
- Criar nos requisitos uma origem "prova de estresse": mudaria o formato, a checagem e os documentos. `inferido` já quer dizer que ninguém falou aquilo numa reunião.
- Converter o texto corrido em caminhos: o código teria de adivinhar onde cada um começa.

## Consequências
- Se a prova volta com outras palavras, a pessoa responde de novo. A resposta antiga continua na lista.
- Se o agente não copiar a pergunta ao pé da letra, a resposta segue pendente, e a nova tentativa pode criar uma segunda pergunta.
- O app precisa conferir os requisitos logo depois da execução. Se a pergunta for respondida e sair antes disso, a situação é levada outra vez.
- Voltar a uma versão antiga dos requisitos não desmarca a resposta já levada.
- As lentes mostradas são as que o agente copiou para o arquivo. O eval confere se são as do pedido.
