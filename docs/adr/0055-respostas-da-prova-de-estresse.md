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
- A resposta só se liga ao cartão com a mesma situação, o mesmo alvo e os mesmos caminhos. Só se ignoram espaço, quebra de linha e tipo de aspas; qualquer outra diferença faz dele outra situação.
- Se o requisito muda de texto, a resposta fica guardada, mas não vai aos requisitos até a pessoa confirmar. Se ele é retirado, só dá para descartar ou desfazer.
- O código monta um pedido único ao agente e escreve o texto de cada pergunta, que o agente copia. O texto cita a situação, o alvo e todos os caminhos: outro alvo ou outros caminhos dão outra pergunta.
- Uma situação só conta como levada se a pergunta com esse texto está nos requisitos e cita o alvo. A resposta que decide algo exige também um item `inferido` novo, citado só por essa pergunta. Para saber o que é novo, o app grava no arquivo de respostas, antes de entregar o pedido, os IDs que já existiam, com os retirados. Numa nova tentativa vale a primeira lista; se a pergunta muda com a resposta, a lista é refeita.
- Na dúvida, a situação não conta como levada, porque repetir uma pergunta é melhor que sumir com uma resposta. O app avisa quais situações já foram enviadas e não reconhecidas antes de enviar de novo.
- Quando a pessoa troca, desfaz ou descarta uma resposta já enviada, o app guarda a pergunta enviada, em `trocadas`, no arquivo de respostas. O pedido seguinte manda retirar dos requisitos, pelo ID e pelo texto, só a pergunta cujo texto inteiro é igual ao de uma guardada, a menos de espaço e aspas. Ela também não pode ter `origem`, nem incompleta, nem ser a pergunta que vale agora para alguma situação. A situação só fecha depois que ela sai.
- Pergunta que só começa como a de uma situação ainda não levada nunca é retirada, porque o resto pode ser a resposta do cliente. O mesmo vale para a pergunta guardada que ganhou `origem`. O app avisa o ID, e quem decide é a pessoa.
- Tentar de novo leva só o que falta. Resposta que já entrou fica travada: muda pelo chat da etapa.
- O texto que será copiado entra limpo: quebra de linha do Windows vira a comum, e saem caracteres de controle. O app recusa, antes de gravar, um arquivo de respostas acima de 1 MB, que ele não leria depois.
- O `requisitos/estresse.yaml` antigo não é lido nem apagado. Nenhuma versão do app rodava a skill.

## Alternativas consideradas
- Manter os cartões em `requisitos/` e ignorá-los na aprovação: a regra de "a pasta mudou" ganharia uma exceção só para um arquivo.
- Guardar a resposta dentro do cartão: a prova seguinte apagaria a decisão, e o agente poderia escrevê-la.
- Pedir um identificador ao agente: nada garante que ele dê o mesmo ID à mesma situação na prova seguinte.
- Ligar por semelhança de texto: um erro poria uma decisão numa situação que a pessoa não leu.
- Criar nos requisitos uma origem "prova de estresse": mudaria o formato, a checagem e os documentos. `inferido` já quer dizer que ninguém falou aquilo numa reunião.
- Converter o texto corrido em caminhos: o código teria de adivinhar onde cada um começa.
- Pôr um código da situação na pergunta ou no item: o reconhecimento seria exato, mas o código apareceria num documento que o cliente lê.
- Retirar toda pergunta que começa como a da situação: acharia também a reescrita, mas apagaria a resposta do cliente escrita no fim dela.
- Aceitar qualquer item `inferido` citado: bastaria o agente citar um antigo para a resposta sumir do pedido.

## Consequências
- A pergunta fica longa, porque traz a situação e todos os caminhos.
- Se a prova volta com outras palavras, a pessoa responde de novo. A resposta antiga continua na lista.
- Se o agente não copiar a pergunta ao pé da letra, mesmo que mude só o fim, a resposta segue pendente. O pedido seguinte leva a pergunta original outra vez e, se a resposta decide algo, pede também outro item. A primeira pergunta e o item dela ficam, e a pessoa os retira pelo chat, se quiser.
- O app precisa conferir os requisitos logo depois da execução. Se a pergunta for respondida, reescrita ou retirada antes disso, a situação é levada outra vez.
- Se o agente junta duas respostas num item só, ou se outra pergunta também cita o item novo, a resposta segue pendente e pode ganhar um segundo item.
- Um item criado por outro pedido entre o envio e a conferência, sem pergunta própria, passa por novo se o agente o citar na pergunta da resposta. O app não compara o sentido do item com o da resposta.
- Se o agente reescreve a pergunta e a pessoa troca a resposta, o app não retira a antiga. Se só o fim mudou, ele avisa; se mudou o começo, nem a percebe.
- O aviso de pergunta parecida se repete a cada envio até a situação ser levada. Numa situação descartada, ou que só foi enviada e saiu da prova, ele dura enquanto a pergunta existir.
- A retirada é um pedido ao agente. O app confere se a pergunta saiu e pede de novo se ela ficou.
- Um item criado para uma resposta que foi trocada fica nos requisitos. A checagem o aponta, porque nenhuma pergunta o cita; quem tira é a pessoa, pelo chat.
- Situação enviada sem resposta sai da lista se uma prova nova não a traz. A pergunta, se entrou, continua nos requisitos.
- Os IDs guardados no envio ocupam espaço no arquivo até a resposta ser levada.
- As respostas antigas nunca saem sozinhas. Perto de 1 MB, o app recusa novas até a pessoa desfazer alguma que ainda não foi enviada. Desfazer uma já enviada guarda a situação e a pergunta, para poder retirá-la.
- Levar as respostas com o agente de verdade ainda não foi avaliado; o reconhecimento foi testado só com arquivos sintéticos.
- Voltar a uma versão antiga dos requisitos não desmarca a resposta já levada.
- As lentes mostradas são as que o agente copiou para o arquivo. O eval confere se são as do pedido.
