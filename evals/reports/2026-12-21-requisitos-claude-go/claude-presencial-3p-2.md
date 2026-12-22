# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Enquanto o celular estiver sem internet, o sistema deve permitir que o vendedor registre pedidos.

**Critérios de aceite**

- Dado um celular sem internet, quando o vendedor conclui um pedido, então o pedido fica gravado no celular.
- Dado um pedido gravado sem internet, quando o vendedor fecha e abre o app, então o pedido continua no celular.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:20`

> Cláudio: "Aí que tá. Na região da Serra não pega nada. O vendedor fica a manhã inteira sem sinal. Então tem que funcionar sem internet, de qualquer jeito."

### RF-02

Quando a conexão voltar, o sistema deve enviar os pedidos gravados no celular sem ação do vendedor.

**Critérios de aceite**

- Dado três pedidos gravados sem internet, quando a conexão volta, então os três são enviados sem o vendedor apertar nenhum botão.

**Origem:** Diego, reunião 2026-01-13-1400 `01:33`

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

### RF-03

Enquanto um pedido com desconto acima de 7% não tiver aprovação, o sistema deve manter o pedido parado.

**Critérios de aceite**

- Dado um pedido com 8% de desconto, quando ele é enviado, então fica aguardando aprovação e não entra no ERP.
- Dado um pedido aguardando aprovação, quando ele é aprovado, então segue para o ERP.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:22`

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

### RF-04

O sistema deve permitir que o supervisor aprove pelo celular os pedidos com desconto acima de 7%.

**Critérios de aceite**

- Dado um pedido da Serra aguardando aprovação, quando o supervisor da Serra o aprova pelo celular, então o pedido passa a aprovado.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:22`

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

### RF-05

Se o cliente estiver bloqueado, então o sistema deve impedir que o vendedor faça um pedido novo para ele.

**Critérios de aceite**

- Dado um cliente que já aparece como bloqueado no celular, quando o vendedor tenta fazer um pedido para ele, então o app não deixa.

**Origem:** Patrícia, reunião 2026-01-13-1400 `03:37`

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

### RF-06

Enquanto o cliente estiver bloqueado, o sistema deve mostrar ao vendedor que o bloqueio é por pendência financeira.

**Critérios de aceite**

- Dado um cliente bloqueado, quando o vendedor abre esse cliente, então aparece o aviso "bloqueado por pendência financeira", sem nenhum valor.

**Origem:** Patrícia, reunião 2026-01-13-1400 `04:04`

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

### RF-07

O sistema deve mostrar a cada vendedor só os clientes da carteira dele.

**Critérios de aceite**

- Dado um cliente da carteira do vendedor A, quando o vendedor B lista ou busca clientes, então esse cliente não aparece.

**Origem:** Cláudio, reunião 2026-01-13-1400 `05:09`

> Cláudio: "Não, só a carteira dele. Cada vendedor tem os clientes dele, não pode ver os dos outros."

### RF-08

Quando o vendedor fizer um pedido, o sistema deve mostrar os três últimos pedidos do cliente.

**Critérios de aceite**

- Dado um cliente com cinco pedidos, quando o vendedor começa um pedido para ele, então vê os três mais recentes, com produtos e quantidades.
- Dado um cliente com um só pedido anterior, quando o vendedor começa um pedido para ele, então vê esse único pedido.

**Origem:** Cláudio, reunião 2026-01-13-1400 `05:23`

> Cláudio: "Ajuda muito. Os três últimos pedidos do cliente já resolvem. O vendedor olha e fala: "Ó, da última vez o senhor levou dez caixas de óleo, vai querer de novo?""

### RF-09

O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora dela.

**Critérios de aceite**

- Dado um celular sem internet que sincronizou em 13/01 às 07:40, quando o vendedor consulta um produto, então vê o estoque daquele momento e "13/01 07:40".

**Origem:** Diego, reunião 2026-01-13-1400 `05:38`

> Diego: "Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado."

### RF-10

Quando o sistema receber um pedido que não precisa de aprovação, ou quando um pedido parado for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento".

**Critérios de aceite**

- Dado um pedido com 5% de desconto, quando o sistema o recebe, então ele aparece no ERP com o status "pendente de faturamento", sem passar por aprovação e sem ninguém digitar o pedido.
- Dado um pedido com 8% de desconto, quando ele é aprovado, então aparece no ERP com o status "pendente de faturamento", sem ninguém digitar o pedido.

**Origem:** Diego, reunião 2026-01-13-1400 `06:02`

> Diego: "O pedido aprovado entra no ERP com o status "pendente de faturamento". Daí pra frente é o processo normal do escritório."

### RF-11

Quando o supervisor recusar um pedido, o sistema deve avisar o vendedor da recusa.

**Critérios de aceite**

- Dado um pedido aguardando aprovação, quando o supervisor o recusa, então o vendedor vê o pedido como recusado e ele não entra no ERP.

**Origem:** inferido, ver as perguntas em aberto.

### RF-12

Enquanto houver conexão, o sistema deve atualizar no celular os clientes, os bloqueios, os preços, os últimos pedidos e o estoque.

**Critérios de aceite**

- Dado um celular que sincronizou e depois ficou sem internet, quando o vendedor abre um cliente da carteira, então vê o bloqueio, os preços, os últimos pedidos e o estoque dessa sincronização.

**Origem:** inferido, ver as perguntas em aberto.

### RF-13

Quando alguém abrir o app, o sistema deve identificar o usuário antes de mostrar clientes ou pedidos.

**Critérios de aceite**

- Dado um usuário não identificado, quando ele abre o app, então não vê nenhum cliente nem pedido.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O sistema deve funcionar no modelo de celular Android que a empresa fornece aos vendedores.

**Critérios de aceite**

- Todos os critérios de aceite do vendedor passam no modelo de celular Android fornecido pela empresa.

**Origem:** Diego, reunião 2026-01-13-1400 `01:10`

> Diego: "A empresa dá um Android pra cada um. Tudo igual, mesmo modelo."

### RNF-02

O sistema deve aguentar os 22 vendedores enviando pedidos ao mesmo tempo.

**Critérios de aceite**

- Com 22 celulares enviando pedidos ao mesmo tempo, todos os pedidos são recebidos, sem nenhum perdido ou repetido.

**Origem:** Diego, reunião 2026-01-13-1400 `06:15`

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

### RNF-03

O sistema deve se comunicar com o ERP pela API que o ERP já tem.

**Critérios de aceite**

- No ambiente de homologação, um pedido aprovado é gravado no ERP só com chamadas à API dele.

**Origem:** Diego, reunião 2026-01-13-1400 `05:56`

> Diego: "O ERP tem uma API. Não é a coisa mais moderna do mundo, mas funciona."

## Regras de negócio

### RN-01

O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital.

**Critérios de aceite**

- Dado um produto com preços diferentes nas três tabelas, quando o pedido é para um cliente da Serra, então vale o preço da tabela da Serra.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:48`

> Cláudio: "Não, é por região. A gente tem três: Serra, Litoral e Capital. O frete muda, então o preço muda. O cliente da Serra paga pela tabela da Serra."

### RN-02

O vendedor pode dar até 7% de desconto sem aprovação, calculado no total do pedido e não por item.

**Critérios de aceite**

- Um pedido de R$ 1.000,00 com R$ 70,00 de desconto não precisa de aprovação.
- Um pedido com 10% de desconto em um item, mas 5% no total, não precisa de aprovação.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:15`

> Cláudio: "É, sete no total do pedido."

### RN-03

Desconto acima de 7% no total do pedido precisa da aprovação do supervisor da região.

**Critérios de aceite**

- Um pedido de R$ 1.000,00 com R$ 70,01 de desconto precisa de aprovação.
- Um pedido da Serra com 8% de desconto não pode ser aprovado pelo supervisor da Capital.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:02`

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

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
- Um cliente com título vencido há 16 dias está bloqueado.

**Origem:** Patrícia, reunião 2026-01-13-1400 `03:37`

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

### RN-06

O vendedor não pode ver quanto o cliente deve.

**Critérios de aceite**

- Dado um cliente com título vencido, quando o vendedor abre qualquer tela do app, então nenhum valor de dívida aparece.

**Origem:** Patrícia, reunião 2026-01-13-1400 `04:04`

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

## Glossário

- **Carteira**: Conjunto de clientes atendidos por um vendedor.
- **Cliente bloqueado**: Cliente que não pode receber pedido novo por ter título vencido há mais de 15 dias.
- **ERP**: Sistema de gestão que a empresa já usa e onde o escritório fatura os pedidos.
- **Pendente de faturamento**: Status com que o pedido aprovado entra no ERP, antes de o escritório seguir com o processo normal.
- **Região**: Área de venda do cliente (Serra, Litoral ou Capital), que define a tabela de preço e o supervisor.
- **Sincronização**: Troca de dados entre o celular e o sistema quando há internet.
- **Supervisor**: Responsável por uma região, que aprova os descontos acima de 7%.
- **Título vencido**: Cobrança do cliente, como um boleto, que passou da data de vencimento sem pagamento.

## Perguntas em aberto

- **PA-01.** Quem aprova os descontos acima de 7% no Litoral, que está sem supervisor? Por enquanto é o Cláudio, que ficou de definir. (sobre RN-03, RF-04)
- **PA-02.** Cheque devolvido conta como título vencido? Em quais casos negociados não conta? A Patrícia ficou de enviar a regra escrita. (sobre RN-05)
- **PA-03.** O pedido feito sem internet é aceito se o cliente foi bloqueado antes de o pedido subir? O Cláudio defende aceitar e a Patrícia defende recusar. (sobre RF-02, RF-05, RN-05)
- **PA-04.** O pedido mínimo de R$ 300,00 é conferido antes ou depois do desconto? (sobre RN-04)
- **PA-05.** O supervisor pode recusar um pedido? Se puder, o vendedor pode mudar o desconto e enviar de novo? (sobre RF-11)
- **PA-06.** Quais dados precisam estar no celular para trabalhar sem internet, e de quanto em quanto tempo devem ser atualizados quando há conexão? (sobre RF-12)
- **PA-07.** Como vendedores e supervisores entram no app, e quem cadastra os usuários e as carteiras? (sobre RF-13)
- **PA-08.** No pico das seis da tarde, quantos pedidos cada vendedor envia e em quanto tempo todos precisam estar no ERP? (sobre RNF-02)
- **PA-09.** O supervisor também usa um Android fornecido pela empresa? (sobre RNF-01, RF-04)
- **PA-10.** O supervisor pode ver quanto o cliente deve, ou o sigilo vale para ele também? (sobre RN-06)
