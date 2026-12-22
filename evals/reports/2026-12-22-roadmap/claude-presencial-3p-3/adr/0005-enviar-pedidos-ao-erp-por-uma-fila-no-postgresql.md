# 0005. Enviar pedidos ao ERP por uma fila no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

O pedido aprovado entra no ERP pela API dele, com o status "pendente de faturamento" (RF-08). O ERP pode estar lento ou fora do ar no pico das 18h, e o aparelho não pode esperar por ele (RNF-02). Há duas suposições. O pedido com até 7% de desconto é liberado sem conferência do escritório (PA-05). A API do ERP permite procurar um pedido pelo nosso código, o que falta confirmar com o Diego. Se a PA-05 for respondida de outro jeito, muda o momento da liberação, não a fila.

## Decisão

Quando o pedido é liberado, a API o põe em uma tabela de fila, na mesma transação que grava a liberação. Uma tarefa do mesmo processo lê a fila e grava o pedido no ERP com o status "pendente de faturamento". Se o ERP estiver fora do ar, o pedido continua na fila e a tarefa tenta de novo. Se o envio ficar sem resposta, a tarefa procura o código do pedido no ERP antes de reenviar. Pedido aguardando aprovação, recusado ou em conferência não entra na fila.

## Alternativas consideradas

- Gravar no ERP durante o envio do aparelho: O vendedor dependeria do ERP no ar, e o pico das 18h cairia direto sobre ele.
- RabbitMQ: Seria outro servidor para operar, e ele também pode entregar a mesma mensagem duas vezes.

## Consequências

- O aparelho recebe a confirmação mesmo com o ERP fora do ar.
- O pedido aparece no ERP um pouco depois de liberado.
- O pedido precisa levar o nosso código ao ERP.
- Se a API do ERP não permitir a busca pelo código, o envio sem resposta fica parado até uma pessoa conferir.
- É obrigatório ter um alerta para a TI quando a fila atrasar.

## Origem

Decisão D-05 da arquitetura.

**RF-03.** Se o desconto do pedido passar de 7%, então o sistema deve manter o pedido parado até a aprovação.

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

Cláudio, reunião 2026-01-13-1400 `02:22`

**RF-08.** Quando um pedido for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento".

> Diego: "O pedido aprovado entra no ERP com o status "pendente de faturamento". Daí pra frente é o processo normal do escritório."

Diego, reunião 2026-01-13-1400 `06:02`

**RNF-02.** O sistema deve receber os pedidos dos 22 vendedores enviados ao mesmo tempo.

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

Diego, reunião 2026-01-13-1400 `06:15`

_Gerado pelo Lintel de adrs.yaml._
