# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

O sistema deve funcionar em celulares Android.

**Critérios de aceite**

- Em um celular Android fornecido pela empresa, o aplicativo abre e registra um pedido.

**Origem:** Diego, reunião 2026-01-13-1400 `01:10`

> Diego: "A empresa dá um Android pra cada um. Tudo igual, mesmo modelo."

### RF-02

O sistema deve permitir que o vendedor registre pedidos sem conexão com a internet.

**Critérios de aceite**

- Sem sinal de internet, o vendedor registra um pedido e o sistema o mantém no aparelho para envio posterior.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:20`

> Cláudio: "Aí que tá. Na região da Serra não pega nada. O vendedor fica a manhã inteira sem sinal. Então tem que funcionar sem internet, de qualquer jeito."

### RF-03

Quando a conexão com a internet voltar, o sistema deve sincronizar automaticamente os pedidos feitos offline, sem ação do vendedor.

**Critérios de aceite**

- Um pedido registrado sem internet é enviado sozinho quando o aparelho recupera o sinal, sem o vendedor tocar em botão de envio.

**Origem:** Diego, reunião 2026-01-13-1400 `01:33`

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

### RF-04

O sistema deve aplicar ao pedido a tabela de preços da região do cliente, entre Serra, Litoral e Capital.

**Critérios de aceite**

- Um pedido para cliente da Serra usa os preços da tabela da Serra, um pedido para cliente do Litoral usa a tabela do Litoral e um pedido para cliente da Capital usa a tabela da Capital.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:48`

> Cláudio: "Não, é por região. A gente tem três: Serra, Litoral e Capital. O frete muda, então o preço muda. O cliente da Serra paga pela tabela da Serra."

### RF-05

O sistema deve permitir que o vendedor conceda desconto de até 7% no total do pedido.

**Critérios de aceite**

- Um pedido de R$ 1.000,00 com desconto de 7% no total é aceito com total de R$ 930,00, sem aprovação.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:15`

> Cláudio: "É, sete no total do pedido."

### RF-06

O sistema deve permitir que o supervisor da região aprove pelo celular um pedido com desconto acima de 7%.

**Critérios de aceite**

- Em um celular, o supervisor aprova um pedido pendente com desconto acima de 7%.
- Depois da aprovação do supervisor, o pedido deixa de ficar parado.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:22`

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

### RF-07

Se o cliente estiver bloqueado por pendência financeira, então o sistema deve impedir o registro de novo pedido para ele.

**Critérios de aceite**

- Para um cliente bloqueado, quando o vendedor tenta registrar um pedido, então o sistema recusa o registro.

**Origem:** Patrícia, reunião 2026-01-13-1400 `03:37`

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

### RF-08

O sistema deve mostrar ao vendedor apenas que o cliente está bloqueado por pendência financeira, sem exibir o valor da dívida.

**Critérios de aceite**

- Na tela de um cliente bloqueado, o vendedor vê a indicação de bloqueio por pendência financeira e nenhum valor monetário de dívida.

**Origem:** Patrícia, reunião 2026-01-13-1400 `04:04`

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

### RF-09

O sistema deve exibir ao vendedor somente os clientes da carteira dele.

**Critérios de aceite**

- O vendedor A não vê os clientes da carteira do vendedor B.

**Origem:** Cláudio, reunião 2026-01-13-1400 `05:09`

> Cláudio: "Não, só a carteira dele. Cada vendedor tem os clientes dele, não pode ver os dos outros."

### RF-10

O sistema deve exibir os três últimos pedidos do cliente, com os itens e as quantidades de cada um, no momento em que o vendedor faz um pedido.

**Critérios de aceite**

- Para um cliente com cinco pedidos no histórico, o sistema exibe apenas os três pedidos mais recentes, cada um com seus itens e quantidades.

**Origem:** Cláudio, reunião 2026-01-13-1400 `05:23`

> Cláudio: "Ajuda muito. Os três últimos pedidos do cliente já resolvem. O vendedor olha e fala: "Ó, da última vez o senhor levou dez caixas de óleo, vai querer de novo?""

### RF-11

O sistema deve exibir o estoque da última sincronização com a data e a hora em que ele foi sincronizado.

**Critérios de aceite**

- Sem internet, o vendedor vê a quantidade em estoque da última sincronização acompanhada da data e da hora dessa sincronização.

**Origem:** Diego, reunião 2026-01-13-1400 `05:38`

> Diego: "Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado."

### RF-12

Quando um pedido for aprovado, o sistema deve enviá-lo ao ERP pela API com o status "pendente de faturamento".

**Critérios de aceite**

- Um pedido aprovado é enviado à API do ERP com o status "pendente de faturamento".

**Origem:** Diego, reunião 2026-01-13-1400 `06:02`

> Diego: "O pedido aprovado entra no ERP com o status "pendente de faturamento". Daí pra frente é o processo normal do escritório."

### RF-13

Se a sincronização de um pedido falhar, então o sistema deve manter o pedido guardado no aparelho para nova tentativa.

**Critérios de aceite**

- Quando o envio de um pedido falha, o pedido continua guardado no aparelho e é reenviado na sincronização seguinte.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O sistema deve aceitar a sincronização simultânea dos pedidos de 22 vendedores no pico do fim da tarde.

**Critérios de aceite**

- Com 22 vendedores enviando pedidos simultaneamente às 18h, o sistema recebe todos os pedidos enviados, sem perda de pedidos.

**Origem:** Diego, reunião 2026-01-13-1400 `06:15`

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

## Regras de negócio

### RN-01

Desconto acima de 7% no total do pedido exige aprovação do supervisor da região antes de o pedido seguir.

**Critérios de aceite**

- Um pedido com desconto de 7,01% no total fica parado até a aprovação do supervisor da região.
- Um pedido com desconto de 7% no total não precisa de aprovação.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:02`

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

### RN-02

Pedido com total inferior a R$ 300 não pode ser registrado.

**Critérios de aceite**

- Um pedido de R$ 299,99 é recusado e um pedido de R$ 300,00 é aceito.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:51`

> Cláudio: "Trezentos reais. Abaixo disso não compensa mandar o caminhão."

### RN-03

Cliente com título vencido há mais de 15 dias fica bloqueado para novos pedidos.

**Critérios de aceite**

- Um cliente com título vencido há 16 dias fica bloqueado e um cliente com título vencido há 15 dias não fica bloqueado.

**Origem:** Patrícia, reunião 2026-01-13-1400 `03:37`

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

## Glossário

- **Pedido**: Solicitação de compra registrada pelo vendedor para um cliente, com itens, preços e total a faturar.
- **Título vencido**: Cobrança do cliente cujo prazo de pagamento já passou e que bloqueia novos pedidos quando o atraso é maior que 15 dias.
- **Carteira**: Conjunto de clientes atribuídos a um vendedor.
- **Supervisor da região**: Pessoa responsável por aprovar pedidos com desconto acima de 7% em uma região.
- **Sincronização**: Envio ao servidor dos pedidos registrados no aparelho e atualização dos dados do aplicativo, feita automaticamente quando há internet.
- **ERP**: Sistema de gestão em que os pedidos aprovados entram pela API com o status "pendente de faturamento".

## Perguntas em aberto

- **PA-01.** O que o sistema deve fazer quando um pedido feito offline for sincronizado para um cliente que ficou bloqueado nesse intervalo? (sobre RF-03, RF-07, RN-03)
- **PA-02.** Quem deve aprovar os descontos acima de 7% no Litoral, que está sem supervisor? (sobre RN-01, RF-06)
- **PA-03.** Cheque devolvido conta como título vencido para o bloqueio de novos pedidos? (sobre RN-03)
- **PA-04.** O que deve acontecer com o pedido quando o supervisor recusar o desconto acima de 7%? (sobre RN-01, RF-06)
- **PA-05.** O pedido mínimo de R$ 300 é verificado antes ou depois de aplicar o desconto? (sobre RN-02, RF-05)
- **PA-06.** Todo pedido válido entra no ERP como "pendente de faturamento" ou só os pedidos que passaram por aprovação do supervisor? (sobre RF-12, RN-01)
- **PA-07.** O desconto de até 7% é calculado sobre o total dos itens ou sobre o total do pedido incluindo o frete? (sobre RF-05)
- **PA-08.** Quando a sincronização de um pedido falhar, o sistema deve tentar de novo automaticamente, avisar o vendedor ou ter outro tratamento? (sobre RF-13)
- **PA-09.** Qual é o tempo máximo aceitável para o sistema sincronizar os pedidos no pico das 18h, com os 22 vendedores enviando ao mesmo tempo? (sobre RNF-01)
