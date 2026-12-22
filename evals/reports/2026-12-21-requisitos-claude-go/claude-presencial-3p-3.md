# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Enquanto o celular estiver sem internet, o sistema deve permitir que o vendedor registre pedidos.

**Critérios de aceite**

- Dado um celular sem conexão, quando o vendedor conclui um pedido, então o pedido fica gravado no aparelho.
- Dado um pedido gravado sem conexão, quando o vendedor fecha e reabre o app ainda sem conexão, então o pedido continua lá com os mesmos itens.
- Dado um celular que sincronizou e depois ficou sem conexão, quando o vendedor registra um pedido, então tem no app os clientes da carteira, os preços da tabela da região, o aviso de bloqueio e os três últimos pedidos do cliente, como estavam na última sincronização.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:20`

> Cláudio: "Aí que tá. Na região da Serra não pega nada. O vendedor fica a manhã inteira sem sinal. Então tem que funcionar sem internet, de qualquer jeito."

### RF-02

Quando a conexão voltar, o sistema deve sincronizar sozinho os pedidos gravados no celular.

**Critérios de aceite**

- Dados três pedidos gravados sem conexão, quando a conexão volta, então os três são enviados sem o vendedor apertar nenhum botão.

**Origem:** Diego, reunião 2026-01-13-1400 `01:33`

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

### RF-03

Enquanto um pedido com desconto acima de 7% não for aprovado, o sistema deve manter o pedido parado.

**Critérios de aceite**

- Dado um pedido com 8% de desconto, quando ele é sincronizado, então fica aguardando aprovação e não entra no ERP.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:22`

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

### RF-04

O sistema deve permitir que o supervisor aprove pelo celular um pedido parado por desconto.

**Critérios de aceite**

- Dado um pedido parado por desconto, quando o supervisor da região o aprova pelo celular, então o pedido deixa de aguardar aprovação.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:22`

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

### RF-05

Enquanto o cliente estiver bloqueado, o sistema deve mostrar ao vendedor que há bloqueio por pendência financeira.

**Critérios de aceite**

- Dado um cliente bloqueado, quando o vendedor abre esse cliente, então vê o aviso de bloqueio por pendência financeira, sem nenhum valor.

**Origem:** Patrícia, reunião 2026-01-13-1400 `04:04`

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

### RF-06

Quando o vendedor iniciar um pedido, o sistema deve mostrar os três últimos pedidos do cliente.

**Critérios de aceite**

- Dado um cliente com cinco pedidos anteriores, quando o vendedor inicia um pedido para ele, então vê os três mais recentes, com produtos e quantidades.
- Dado um cliente com um só pedido anterior, quando o vendedor inicia um pedido para ele, então vê esse pedido.

**Origem:** Cláudio, reunião 2026-01-13-1400 `05:23`

> Cláudio: "Ajuda muito. Os três últimos pedidos do cliente já resolvem. O vendedor olha e fala: "Ó, da última vez o senhor levou dez caixas de óleo, vai querer de novo?""

### RF-07

O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora dela.

**Critérios de aceite**

- Dado um celular sincronizado às 8h e sem conexão desde então, quando o vendedor consulta um produto às 11h, então vê o estoque das 8h com a data e a hora dessa sincronização.

**Origem:** Diego, reunião 2026-01-13-1400 `05:38`

> Diego: "Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado."

### RF-08

Quando um pedido aprovado for sincronizado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento".

**Critérios de aceite**

- Dado um pedido aprovado, quando ele entra no ERP, então aparece com o status "pendente de faturamento" e com os mesmos cliente, itens, quantidades e preços.

**Origem:** Diego, reunião 2026-01-13-1400 `06:02`

> Diego: "O pedido aprovado entra no ERP com o status "pendente de faturamento". Daí pra frente é o processo normal do escritório."

### RF-09

O sistema deve permitir que o supervisor recuse um pedido parado por desconto.

**Critérios de aceite**

- Dado um pedido parado por desconto, quando o supervisor da região o recusa, então o pedido não entra no ERP.

**Origem:** inferido, ver as perguntas em aberto.

### RF-10

Quando alguém abrir o app sem estar identificado, o sistema deve pedir a identificação do usuário.

**Critérios de aceite**

- Dado um usuário não identificado, quando ele abre o app, então não vê clientes nem pedidos antes de se identificar.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O app do vendedor deve funcionar no modelo de celular Android que a empresa fornece.

**Critérios de aceite**

- No modelo fornecido pela empresa, o vendedor instala o app, registra um pedido sem conexão e o sincroniza quando a conexão volta.

**Origem:** Diego, reunião 2026-01-13-1400 `01:10`

> Diego: "A empresa dá um Android pra cada um. Tudo igual, mesmo modelo."

### RNF-02

O sistema deve suportar os 22 vendedores enviando seus pedidos ao mesmo tempo.

**Critérios de aceite**

- Com 22 celulares sincronizando ao mesmo tempo, 100% dos pedidos enviados são recebidos, sem perda e sem duplicação.

**Origem:** Diego, reunião 2026-01-13-1400 `06:15`

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

## Regras de negócio

### RN-01

O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital.

**Critérios de aceite**

- Dado um produto com preços diferentes nas três tabelas, quando o pedido é de um cliente da Serra, então vale o preço da tabela da Serra.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:48`

> Cláudio: "Não, é por região. A gente tem três: Serra, Litoral e Capital. O frete muda, então o preço muda. O cliente da Serra paga pela tabela da Serra."

### RN-02

O vendedor pode dar até 7% de desconto sem aprovação.

**Critérios de aceite**

- Um pedido com exatamente 7% de desconto não precisa de aprovação.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:02`

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

### RN-03

Desconto acima de 7% precisa da aprovação do supervisor da região.

**Critérios de aceite**

- Um pedido da Serra com 8% de desconto precisa da aprovação do supervisor da Serra.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:02`

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

### RN-04

O limite de 7% de desconto vale para o total do pedido, não para cada item.

**Critérios de aceite**

- Um pedido de R$ 1.000,00 com 10% de desconto em um único item de R$ 500,00 tem 5% de desconto no total e não precisa de aprovação.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:15`

> Cláudio: "É, sete no total do pedido."

### RN-05

O valor mínimo de um pedido é de R$ 300,00.

**Critérios de aceite**

- Um pedido sem desconto de R$ 299,99 é recusado.
- Um pedido sem desconto de R$ 300,00 é aceito.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:51`

> Cláudio: "Trezentos reais. Abaixo disso não compensa mandar o caminhão."

### RN-06

Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo.

**Critérios de aceite**

- Um cliente com título vencido há 16 dias não pode receber pedido novo.
- Um cliente cujo título mais atrasado venceu há 15 dias pode receber pedido novo.

**Origem:** Patrícia, reunião 2026-01-13-1400 `03:37`

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

### RN-07

O vendedor não pode ver quanto o cliente deve.

**Critérios de aceite**

- Dado um cliente com título vencido, quando o vendedor consulta esse cliente em qualquer tela do app, então nenhum valor de dívida aparece.

**Origem:** Patrícia, reunião 2026-01-13-1400 `04:04`

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

### RN-08

O vendedor vê só os clientes da própria carteira.

**Critérios de aceite**

- Dado um cliente da carteira de outro vendedor, quando o vendedor busca esse cliente pelo nome, então ele não aparece no resultado.

**Origem:** Cláudio, reunião 2026-01-13-1400 `05:09`

> Cláudio: "Não, só a carteira dele. Cada vendedor tem os clientes dele, não pode ver os dos outros."

## Glossário

- **Carteira**: Conjunto de clientes atendidos por um vendedor.
- **Cliente bloqueado**: Cliente que não pode receber pedido novo por pendência financeira.
- **ERP**: Sistema de gestão da empresa, onde o escritório hoje digita os pedidos.
- **Pendente de faturamento**: Status com que o pedido aprovado entra no ERP. Dali em diante segue o processo normal do escritório.
- **Região**: Divisão de vendas que define a tabela de preço e o supervisor. São três, Serra, Litoral e Capital.
- **Sincronização**: Troca de dados entre o celular e o sistema quando há conexão.
- **Supervisor**: Responsável por uma região, que aprova os descontos acima de 7%.
- **Título vencido**: Cobrança do cliente, como um boleto, que passou da data de vencimento sem pagamento.

## Perguntas em aberto

- **PA-01.** Quem aprova os descontos acima de 7% no Litoral, que está sem supervisor? Por enquanto é o Cláudio, que ficou de definir. (sobre RN-03, RF-04)
- **PA-02.** Cheque devolvido conta como título vencido? Em quais casos negociados não conta? A Patrícia ficou de enviar a regra por escrito. (sobre RN-06)
- **PA-03.** O que acontece com um pedido feito sem internet se o cliente for bloqueado antes da sincronização? Cláudio quer aceitar o pedido e Patrícia quer recusar. (sobre RN-06, RF-02)
- **PA-04.** O supervisor pode recusar o desconto? Se puder, o pedido é cancelado ou volta para o vendedor corrigir? (sobre RF-09)
- **PA-05.** Como vendedores e supervisores vão se identificar no app? (sobre RF-10)
- **PA-06.** O pedido com até 7% de desconto entra direto no ERP ou alguém precisa aprová-lo antes? (sobre RF-08, RN-02)
- **PA-07.** O mínimo de R$ 300,00 vale para o total antes ou depois do desconto? (sobre RN-05)
- **PA-08.** No pico das 18h, quantos pedidos cada vendedor costuma enviar e em quanto tempo todos precisam estar no sistema? (sobre RNF-02)
- **PA-09.** Qual é o modelo e a versão do Android dos celulares da empresa? Os supervisores usam o mesmo aparelho? (sobre RNF-01, RF-04)
- **PA-10.** Sem internet, o vendedor pode fechar pedido com o preço e o aviso de bloqueio da última sincronização, mesmo desatualizados? Se a tabela de preço mudar antes de o pedido subir, qual preço vale? (sobre RF-01, RF-05, RN-01)
- **PA-11.** Fora do pico, em quanto tempo o pedido precisa estar no sistema depois que a conexão volta? (sobre RF-02)
