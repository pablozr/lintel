# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Enquanto o celular estiver sem internet, o sistema deve permitir que o vendedor registre pedidos.

**Critérios de aceite**

- Dado um celular em modo avião, quando o vendedor conclui um pedido, então o pedido fica salvo no aparelho.
- Dado um vendedor que passou a manhã inteira sem sinal, quando ele abre a lista de pedidos, então todos os pedidos registrados na manhã estão nela.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:20`

> Cláudio: "Aí que tá. Na região da Serra não pega nada. O vendedor fica a manhã inteira sem sinal. Então tem que funcionar sem internet, de qualquer jeito."

### RF-02

Quando a conexão voltar, o sistema deve enviar os pedidos salvos no celular sem ação do vendedor.

**Critérios de aceite**

- Dado um celular com três pedidos salvos sem internet, quando a conexão volta, então os três são enviados sem o vendedor apertar botão.

**Origem:** Diego, reunião 2026-01-13-1400 `01:33`

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

### RF-03

Se o desconto passar de 7% do total do pedido, então o sistema deve manter o pedido parado até o supervisor aprovar.

**Critérios de aceite**

- Dado um pedido com 7,01% de desconto no total, quando o vendedor conclui o pedido, então ele fica parado e não entra no ERP.
- Dado um pedido parado por desconto, quando o supervisor aprova, então o pedido deixa de ficar parado.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:22`

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

### RF-04

O sistema deve permitir que o supervisor aprove pelo celular os pedidos parados por desconto.

**Critérios de aceite**

- Dado um pedido parado por desconto, quando o supervisor da região abre o sistema no celular, então ele consegue ver o pedido e aprovar o desconto.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:22`

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

### RF-05

Enquanto o cliente estiver bloqueado, o sistema deve mostrar ao vendedor o aviso de bloqueio por pendência financeira.

**Critérios de aceite**

- Dado um cliente bloqueado, quando o vendedor abre esse cliente, então aparece o aviso de bloqueio por pendência financeira.

**Origem:** Patrícia, reunião 2026-01-13-1400 `04:04`

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

### RF-06

O sistema deve mostrar a cada vendedor só os clientes da carteira dele.

**Critérios de aceite**

- Dado um cliente da carteira do vendedor A, quando o vendedor B lista ou busca clientes, então esse cliente não aparece.

**Origem:** Cláudio, reunião 2026-01-13-1400 `05:09`

> Cláudio: "Não, só a carteira dele. Cada vendedor tem os clientes dele, não pode ver os dos outros."

### RF-07

Quando o vendedor fizer um pedido, o sistema deve mostrar os três últimos pedidos do cliente.

**Critérios de aceite**

- Dado um cliente com cinco pedidos anteriores, quando o vendedor começa um pedido para ele, então aparecem os três mais recentes, com produtos e quantidades.
- Dado um cliente com um só pedido anterior, quando o vendedor começa um pedido para ele, então aparece esse pedido.

**Origem:** Cláudio, reunião 2026-01-13-1400 `05:23`

> Cláudio: "Ajuda muito. Os três últimos pedidos do cliente já resolvem. O vendedor olha e fala: "Ó, da última vez o senhor levou dez caixas de óleo, vai querer de novo?""

### RF-08

O sistema deve mostrar o estoque da última sincronização, com a data e a hora dela.

**Critérios de aceite**

- Dado um celular sincronizado às 7h10 e sem internet desde então, quando o vendedor consulta um produto às 11h, então aparece o estoque das 7h10 com a data e a hora dessa sincronização.

**Origem:** Diego, reunião 2026-01-13-1400 `05:38`

> Diego: "Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado."

### RF-09

Quando um pedido aprovado for enviado, o sistema deve gravar o pedido no ERP com o status "pendente de faturamento".

**Critérios de aceite**

- Dado um pedido aprovado, quando ele é enviado, então ele aparece no ERP com o status "pendente de faturamento", sem digitação do escritório.

**Origem:** Diego, reunião 2026-01-13-1400 `06:02`

> Diego: "O pedido aprovado entra no ERP com o status "pendente de faturamento". Daí pra frente é o processo normal do escritório."

### RF-10

O sistema deve permitir que o supervisor recuse o desconto de um pedido parado.

**Critérios de aceite**

- Dado um pedido parado por desconto, quando o supervisor recusa, então o pedido não entra no ERP e o vendedor vê a recusa.

**Origem:** inferido, ver as perguntas em aberto.

### RF-11

O sistema deve identificar cada usuário antes de mostrar clientes ou pedidos.

**Critérios de aceite**

- Dado um usuário não identificado, quando ele abre o app, então nenhum cliente ou pedido aparece.

**Origem:** inferido, ver as perguntas em aberto.

### RF-12

O sistema deve ocultar do vendedor o valor da dívida de todos os clientes, bloqueados ou não.

**Critérios de aceite**

- Dado um cliente bloqueado, quando o vendedor percorre todas as telas a que tem acesso, então nenhuma mostra quanto o cliente deve.
- Dado um cliente com título vencido há 10 dias, que não está bloqueado, quando o vendedor percorre todas as telas a que tem acesso, então nenhuma mostra quanto o cliente deve.

**Origem:** Patrícia, reunião 2026-01-13-1400 `04:04`

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

### RF-13

Enquanto o celular estiver sem internet, o sistema deve permitir que o vendedor consulte os dados da última sincronização usados para fazer o pedido.

**Critérios de aceite**

- Dado um celular já sincronizado e em modo avião, quando o vendedor faz um pedido, então ele consulta os clientes da carteira, os preços da região, o aviso de bloqueio e os três últimos pedidos do cliente.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:20`

> Cláudio: "Aí que tá. Na região da Serra não pega nada. O vendedor fica a manhã inteira sem sinal. Então tem que funcionar sem internet, de qualquer jeito."

## Requisitos não funcionais

### RNF-01

O app do vendedor deve funcionar no modelo de Android que a empresa entrega aos vendedores.

**Critérios de aceite**

- No modelo entregue pela empresa, o app instala, abre e conclui um pedido do começo ao envio.

**Origem:** Diego, reunião 2026-01-13-1400 `01:10`

> Diego: "A empresa dá um Android pra cada um. Tudo igual, mesmo modelo."

### RNF-02

O sistema deve suportar 22 vendedores enviando pedidos ao mesmo tempo.

**Critérios de aceite**

- Com 22 celulares enviando pedidos ao mesmo tempo, todos os pedidos são recebidos, sem perda e sem duplicação.

**Origem:** Diego, reunião 2026-01-13-1400 `06:15`

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

## Regras de negócio

### RN-01

O preço segue a tabela da região do cliente, que é Serra, Litoral ou Capital.

**Critérios de aceite**

- Dado um produto com preços diferentes nas três tabelas, quando o pedido é para um cliente da Serra, então vale o preço da tabela da Serra.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:48`

> Cláudio: "Não, é por região. A gente tem três: Serra, Litoral e Capital. O frete muda, então o preço muda. O cliente da Serra paga pela tabela da Serra."

### RN-02

O vendedor pode dar até 7% de desconto sem aprovação; acima de 7%, o supervisor da região precisa aprovar.

**Critérios de aceite**

- Um pedido com 7% de desconto não precisa de aprovação.
- Um pedido com 7,01% de desconto precisa da aprovação do supervisor da região.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:02`

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

### RN-03

O limite de 7% de desconto vale para o total do pedido, não para cada item.

**Critérios de aceite**

- Um pedido de R$ 1.000,00 com 10% de desconto em um item de R$ 500,00 tem 5% de desconto no total e não precisa de aprovação.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:15`

> Cláudio: "É, sete no total do pedido."

### RN-04

O pedido mínimo é de R$ 300,00.

**Critérios de aceite**

- Um pedido sem desconto de R$ 299,99 não é aceito.
- Um pedido sem desconto de R$ 300,00 é aceito.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:51`

> Cláudio: "Trezentos reais. Abaixo disso não compensa mandar o caminhão."

### RN-05

Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo.

**Critérios de aceite**

- Um cliente com título vencido há 15 dias não está bloqueado.
- Um cliente com título vencido há 16 dias está bloqueado, e o vendedor não consegue fazer um pedido novo para ele.

**Origem:** Patrícia, reunião 2026-01-13-1400 `03:37`

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

## Glossário

- **Carteira**: Conjunto de clientes de um vendedor. Os outros vendedores não veem esses clientes.
- **Região**: Área de venda que define a tabela de preço do cliente. São três, Serra, Litoral e Capital.
- **Supervisor**: Responsável por uma região, que aprova os descontos acima de 7%.
- **Título vencido**: Cobrança do cliente, como um boleto, que passou da data de vencimento sem pagamento.
- **Cliente bloqueado**: Cliente que não pode fazer pedido novo por pendência financeira.
- **Sincronização**: Troca de dados entre o celular e o sistema, feita sozinha quando há conexão.
- **ERP**: Sistema de gestão da empresa, onde o escritório fatura os pedidos.
- **Pendente de faturamento**: Status com que o pedido aprovado entra no ERP, antes do processo normal do escritório.

## Perguntas em aberto

- **PA-01.** Quando o pedido foi feito sem internet e o cliente foi bloqueado antes do envio, o sistema aceita ou recusa o pedido? Cláudio defendeu aceitar e Patrícia defendeu recusar. (sobre RF-02, RN-05)
- **PA-02.** Quem aprova os descontos acima de 7% no Litoral, que está sem supervisor? Por enquanto é o Cláudio, que ficou de definir. (sobre RN-02, RF-03, RF-04)
- **PA-03.** Cheque devolvido conta como título vencido? Em quais casos negociados o cliente não é bloqueado? Patrícia ficou de enviar a regra escrita. (sobre RN-05)
- **PA-04.** O pedido mínimo de R$ 300,00 é medido antes ou depois do desconto? (sobre RN-04)
- **PA-05.** O supervisor pode recusar o desconto? Se recusar, o pedido é cancelado ou volta para o vendedor corrigir? (sobre RF-10)
- **PA-06.** Como o vendedor e o supervisor se identificam no app, inclusive quando estão sem internet? (sobre RF-11)
- **PA-07.** O pedido com até 7% de desconto conta como aprovado e entra direto no ERP, ou alguém do escritório confere antes? (sobre RF-09)
- **PA-08.** No pico das 18h, em quanto tempo os pedidos dos 22 vendedores precisam estar no ERP, e quantos pedidos cada um costuma enviar? (sobre RNF-02)
- **PA-09.** O supervisor usa o mesmo modelo de Android dos vendedores ou outro celular? (sobre RF-04, RNF-01)
- **PA-10.** Depois que a conexão volta, em quanto tempo o pedido precisa estar no ERP? Hoje ele só entra no dia seguinte. (sobre RF-02, RF-09)
- **PA-11.** Sem internet, o vendedor precisa consultar mais algum dado além de clientes da carteira, preços, aviso de bloqueio, três últimos pedidos e estoque? (sobre RF-13)
