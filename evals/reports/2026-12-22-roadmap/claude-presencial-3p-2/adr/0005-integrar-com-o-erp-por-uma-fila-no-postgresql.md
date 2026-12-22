# 0005. Integrar com o ERP por uma fila no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

O pedido aprovado precisa entrar no ERP como "pendente de faturamento", sem digitação (RF-08). O ERP tem uma API e pode ficar lento ou cair no pico das 18h. Isso não pode impedir o recebimento dos pedidos (RNF-02). O app também depende de dados que nascem no ERP: clientes, carteiras, preços, estoque, vencimentos e histórico. Suposições a conferir na documentação que o Diego ficou de enviar: a API do ERP aceita uma referência externa, permite consultar por ela e expõe os dados copiados. Suposição da PA-05: pedido com até 7% de desconto entra direto no ERP. O prazo aceitável para o pedido chegar ao ERP está em aberto (PA-06).

## Decisão

Quando o pedido é liberado, a API muda o status e grava uma linha na tabela de saída, na mesma transação. O integrador roda em segundo plano, no mesmo programa da API. Ele lê a tabela de saída com FOR UPDATE SKIP LOCKED e grava o pedido no ERP como "pendente de faturamento". Ele envia o UUID do pedido como referência. Se a resposta se perder, consulta o ERP por essa referência antes de repetir. Se o ERP não permitir essa consulta, o envio duvidoso para e vai para conferência humana. As falhas são tentadas de novo, com um limite de envios simultâneos ao ERP. Em intervalos, o integrador também copia do ERP clientes, carteiras, preços, estoque, vencimentos e pedidos anteriores.

## Alternativas consideradas

- Chamar o ERP dentro da requisição do app: O envio do vendedor ficaria preso ao ERP, justamente no pico.
- RabbitMQ como fila: É mais um serviço para operar, e a repetição no ERP continuaria possível.
- Integrador como microsserviço separado: Nenhum requisito pede publicação ou escala separada para 22 vendedores.

## Consequências

- Com o ERP fora do ar, os pedidos continuam sendo recebidos e esperam na fila.
- O pedido aparece no ERP algum tempo depois de aceito.
- O estoque e o bloqueio têm a idade da última cópia do ERP. A hora mostrada no app deve ser a dessa cópia.
- Se o ERP não permitir consulta por referência, não há garantia automática contra repetição.
- É obrigatório ter alerta de pedido parado na fila.

## Origem

Decisão D-05 da arquitetura.

**RF-03.** Se o desconto do pedido passar de 7%, então o sistema deve manter o pedido parado até a aprovação.

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

Cláudio, reunião 2026-01-13-1400 `02:22`

**RF-05.** Enquanto o cliente estiver bloqueado, o sistema deve mostrar ao vendedor que há bloqueio por pendência financeira.

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

Patrícia, reunião 2026-01-13-1400 `04:04`

**RF-06.** Quando o vendedor for fazer um pedido, o sistema deve mostrar os três últimos pedidos do cliente.

> Cláudio: "Ajuda muito. Os três últimos pedidos do cliente já resolvem. O vendedor olha e fala: "Ó, da última vez o senhor levou dez caixas de óleo, vai querer de novo?""

Cláudio, reunião 2026-01-13-1400 `05:23`

**RF-07.** O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora dela.

> Diego: "Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado."

Diego, reunião 2026-01-13-1400 `05:38`

**RF-08.** Quando um pedido for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento".

> Diego: "O pedido aprovado entra no ERP com o status "pendente de faturamento". Daí pra frente é o processo normal do escritório."

Diego, reunião 2026-01-13-1400 `06:02`

**RNF-02.** O sistema deve receber os pedidos dos 22 vendedores enviados ao mesmo tempo.

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

Diego, reunião 2026-01-13-1400 `06:15`

**RN-01.** O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital.

> Cláudio: "Não, é por região. A gente tem três: Serra, Litoral e Capital. O frete muda, então o preço muda. O cliente da Serra paga pela tabela da Serra."

Cláudio, reunião 2026-01-13-1400 `01:48`

**RN-02.** O vendedor pode dar até 7% de desconto sem aprovação.

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

Cláudio, reunião 2026-01-13-1400 `02:02`

**RN-06.** Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo.

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

Patrícia, reunião 2026-01-13-1400 `03:37`

_Gerado pelo Lintel de adrs.yaml._
