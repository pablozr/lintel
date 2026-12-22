# 0004. Entregar os pedidos ao ERP por uma fila no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

O pedido aprovado precisa entrar no ERP como "pendente de faturamento", sem digitação do escritório (RF-08). O ERP pode cair ou demorar, e isso não pode impedir o recebimento dos pedidos no pico das 18h (RNF-02). O ERP também pode receber um pedido e a resposta se perder, o que deixa dúvida sobre ele ter entrado. Suposição (PA-05): pedido com até 7% de desconto entra na fila sem aprovação. Suposição: a API do ERP guarda e deixa consultar um código externo.

## Decisão

Ao liberar o pedido, a API grava a mudança de status e um item na tabela de fila, na mesma transação do PostgreSQL. Uma tarefa de fundo lê a fila e grava o pedido no ERP como "pendente de faturamento", com o código único do pedido como código externo. Se o ERP não responder, o item fica "incerto", e a tarefa procura o pedido no ERP pelo código único antes de reenviar. As novas tentativas têm espera crescente. Pedido parado, retido ou recusado nunca entra na fila.

## Alternativas consideradas

- Gravar no ERP dentro da requisição do app: O recebimento pararia junto com o ERP, e uma demora na resposta deixaria dúvida sobre o pedido ter entrado.
- Um serviço de fila separado, como RabbitMQ ou SQS: É mais uma peça para operar, sem ganho para 22 vendedores. Também não resolve a dúvida quando o ERP não responde.

## Consequências

- O ERP pode ficar fora do ar sem parar o recebimento de pedidos.
- O pedido entra no ERP pouco depois de liberado, não no mesmo instante.
- Um pedido incerto pode esperar uma consulta ou uma pessoa antes de seguir.
- Se a API do ERP não aceitar um código externo, todo pedido incerto exige conferência do escritório.
- É obrigatório ter um alerta para item parado na fila.
- Se a resposta da PA-05 exigir aprovação do escritório, muda o momento em que o pedido entra na fila.

## Origem

Decisão D-04 da arquitetura.

**RF-03.** Se o desconto do pedido passar de 7%, então o sistema deve manter o pedido parado até a aprovação.

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

Cláudio, reunião 2026-01-13-1400 `02:22`

**RF-08.** Quando um pedido for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento".

> Diego: "O pedido aprovado entra no ERP com o status "pendente de faturamento". Daí pra frente é o processo normal do escritório."

Diego, reunião 2026-01-13-1400 `06:02`

**RF-10.** O sistema deve permitir que o supervisor recuse um pedido com desconto acima de 7%.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RNF-02.** O sistema deve receber os pedidos dos 22 vendedores enviados ao mesmo tempo.

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

Diego, reunião 2026-01-13-1400 `06:15`

**RN-02.** O vendedor pode dar até 7% de desconto sem aprovação.

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

Cláudio, reunião 2026-01-13-1400 `02:02`

_Gerado pelo Lintel de adrs.yaml._
