# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

O sistema deve permitir que o vendedor registre pedidos sem conexão com a internet.

**Critérios de aceite**

- Sem sinal de internet, o vendedor monta um pedido completo e ele fica salvo no aparelho.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:20`

> Cláudio: "Aí que tá. Na região da Serra não pega nada. O vendedor fica a manhã inteira sem sinal. Então tem que funcionar sem internet, de qualquer jeito."

### RF-02

Quando a conexão com a internet voltar, o sistema deve enviar automaticamente os pedidos feitos offline.

**Critérios de aceite**

- Um pedido feito offline é enviado ao servidor quando o sinal volta, sem o vendedor tocar em nenhum botão.

**Origem:** Diego, reunião 2026-01-13-1400 `01:33`

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

### RF-03

O sistema deve aplicar ao pedido a tabela de preços da região do cliente: Serra, Litoral ou Capital.

**Critérios de aceite**

- Um pedido de cliente da Serra usa os preços da tabela da Serra.
- Um pedido de cliente do Litoral usa a tabela do Litoral e um pedido de cliente da Capital usa a tabela da Capital.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:48`

> Cláudio: "Não, é por região. A gente tem três: Serra, Litoral e Capital. O frete muda, então o preço muda. O cliente da Serra paga pela tabela da Serra."

### RF-04

O sistema deve permitir ao vendedor conceder desconto de até 7% sobre o total do pedido.

**Critérios de aceite**

- Num pedido de R$ 1.000,00, o vendedor consegue aplicar desconto de até R$ 70,00 sem aprovação.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:02`

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

### RF-05

Enquanto um pedido com desconto acima de 7% não for aprovado pelo supervisor da região, o sistema deve mantê-lo parado.

**Critérios de aceite**

- Um pedido com desconto de 8% fica aguardando aprovação e não é enviado ao ERP até o supervisor aprovar.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:22`

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

### RF-06

O sistema deve permitir que o supervisor aprove o pedido pelo celular.

**Critérios de aceite**

- O supervisor aprova um pedido pendente em uma tela de celular e o pedido é liberado.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:22`

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

### RF-07

Quando o cliente estiver bloqueado por título vencido há mais de 15 dias, o sistema deve impedir o registro de pedido novo.

**Critérios de aceite**

- Um cliente com título vencido há 16 dias não permite finalizar um pedido novo.
- Um cliente com título vencido há 15 dias permite finalizar um pedido novo.

**Origem:** Patrícia, reunião 2026-01-13-1400 `03:37`

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

### RF-08

O sistema deve exibir ao vendedor somente os clientes da carteira dele.

**Critérios de aceite**

- Um vendedor não vê na lista de clientes os clientes atribuídos a outro vendedor.

**Origem:** Cláudio, reunião 2026-01-13-1400 `05:09`

> Cláudio: "Não, só a carteira dele. Cada vendedor tem os clientes dele, não pode ver os dos outros."

### RF-09

O sistema deve mostrar ao vendedor os três últimos pedidos do cliente na hora de fazer o pedido.

**Critérios de aceite**

- Para um cliente com mais de três pedidos, o vendedor vê exatamente os três mais recentes ao montar um pedido.

**Origem:** Cláudio, reunião 2026-01-13-1400 `05:23`

> Cláudio: "Ajuda muito. Os três últimos pedidos do cliente já resolvem. O vendedor olha e fala: "Ó, da última vez o senhor levou dez caixas de óleo, vai querer de novo?""

### RF-10

O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora.

**Critérios de aceite**

- A tela de estoque exibe a quantidade da última sincronização junto com a data e a hora em que ela ocorreu.

**Origem:** Diego, reunião 2026-01-13-1400 `05:38`

> Diego: "Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado."

### RF-11

Quando o pedido for aprovado ou não precisar de aprovação, o sistema deve enviá-lo ao ERP pela API existente, com o status "pendente de faturamento".

**Critérios de aceite**

- Um pedido aprovado é registrado no ERP pela API existente com o status "pendente de faturamento".
- Um pedido com desconto de até 7% é registrado no ERP com o status "pendente de faturamento" sem passar por aprovação.

**Origem:** Diego, reunião 2026-01-13-1400 `06:02`

> Diego: "O pedido aprovado entra no ERP com o status "pendente de faturamento". Daí pra frente é o processo normal do escritório."

## Requisitos não funcionais

### RNF-01

O aplicativo deve funcionar no celular Android fornecido pela empresa, que é o mesmo modelo para todos os vendedores.

**Critérios de aceite**

- O aplicativo é instalado e abre no modelo de Android fornecido pela empresa.

**Origem:** Diego, reunião 2026-01-13-1400 `01:10`

> Diego: "A empresa dá um Android pra cada um. Tudo igual, mesmo modelo."

### RNF-02

O sistema deve receber e registrar os pedidos de 22 vendedores enviados ao mesmo tempo no pico do fim da tarde, por volta das 18h.

**Critérios de aceite**

- Com os 22 vendedores enviando pedidos simultaneamente por volta das 18h, os 22 pedidos são recebidos e gravados sem perda.

**Origem:** Diego, reunião 2026-01-13-1400 `06:15`

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

## Regras de negócio

### RN-01

Pedido com desconto acima de 7% no total precisa da aprovação do supervisor da região.

**Critérios de aceite**

- Um pedido com desconto de 7% segue sem aprovação; um pedido com desconto de 7,01% fica aguardando aprovação do supervisor da região.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:02`

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

### RN-02

O desconto é calculado sobre o total do pedido, não por item.

**Critérios de aceite**

- Num pedido com dois itens, o desconto incide sobre a soma dos itens e fica limitado a 7% do total.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:15`

> Cláudio: "É, sete no total do pedido."

### RN-03

Pedido com total abaixo de R$ 300,00 não pode ser registrado.

**Critérios de aceite**

- Um pedido que soma R$ 299,99 é recusado; um pedido de R$ 300,00 é aceito.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:51`

> Cláudio: "Trezentos reais. Abaixo disso não compensa mandar o caminhão."

### RN-04

Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo.

**Critérios de aceite**

- Um cliente com título vencido há 16 dias fica bloqueado; com título vencido há 15 dias, não fica.

**Origem:** Patrícia, reunião 2026-01-13-1400 `03:37`

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

### RN-05

O vendedor não pode ver o valor que o cliente deve; só pode ver que o cliente está bloqueado por pendência financeira.

**Critérios de aceite**

- Na tela do cliente bloqueado, o vendedor vê o aviso de pendência financeira sem nenhum valor.

**Origem:** Patrícia, reunião 2026-01-13-1400 `04:04`

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

## Glossário

- **Carteira**: Conjunto de clientes de um vendedor; cada vendedor só vê a própria carteira.
- **Título vencido**: Cobrança do cliente com prazo de pagamento já vencido.
- **Pendência financeira**: Motivo exibido ao vendedor quando o cliente está bloqueado por título vencido há mais de 15 dias.
- **Pendente de faturamento**: Status com que o pedido aprovado entra no ERP.

## Perguntas em aberto

- **PA-01.** Quando um pedido feito offline chega ao sistema e o cliente ficou bloqueado por título vencido antes da sincronização, o pedido deve ser aceito ou recusado? (sobre RF-01, RF-02, RF-07, RN-04)
- **PA-02.** Quais casos de cheque devolvido são tratados como título vencido e quais são negociados, e quando a regra escrita de crédito será enviada? (sobre RN-04)
- **PA-03.** Quem aprova os pedidos com desconto acima de 7% no Litoral, que está sem supervisor? (sobre RF-05, RF-06, RN-01)
- **PA-04.** Quando Diego vai enviar a documentação da API e liberar o acesso ao ambiente de homologação do ERP? (sobre RF-11)
- **PA-05.** O que acontece com o pedido se o supervisor recusar o desconto acima de 7%? (sobre RF-05, RN-01)
