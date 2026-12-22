# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

O sistema deve permitir que o vendedor registre um pedido sem conexão com a internet.

**Critérios de aceite**

- Dado que o aparelho está sem conexão com a internet, quando o vendedor finaliza um pedido, então o pedido fica salvo no aparelho.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:20`

> Cláudio: "Aí que tá. Na região da Serra não pega nada. O vendedor fica a manhã inteira sem sinal. Então tem que funcionar sem internet, de qualquer jeito."

### RF-02

Quando a conexão com a internet voltar, o sistema deve sincronizar sozinho os pedidos salvos no aparelho, sem ação do vendedor.

**Critérios de aceite**

- Dado um pedido salvo no aparelho sem conexão, quando o sinal de internet volta, então o pedido é enviado ao sistema sem o vendedor tocar em nenhum botão.

**Origem:** Diego, reunião 2026-01-13-1400 `01:33`

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

### RF-03

O sistema deve aplicar ao pedido a tabela de preços da região do cliente: Serra, Litoral ou Capital.

**Critérios de aceite**

- Dado um cliente de cada região (Serra, Litoral e Capital), quando o vendedor monta o pedido, então cada pedido usa a tabela de preços da região do cliente.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:48`

> Cláudio: "Não, é por região. A gente tem três: Serra, Litoral e Capital. O frete muda, então o preço muda. O cliente da Serra paga pela tabela da Serra."

### RF-04

O sistema deve permitir que o supervisor da região aprove pelo celular um pedido com desconto acima de 7%.

**Critérios de aceite**

- Dado um pedido com desconto acima de 7% parado, quando o supervisor da região o aprova pelo celular, então o pedido é liberado.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:22`

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

### RF-05

O sistema deve mostrar ao vendedor os três últimos pedidos do cliente no momento em que ele monta um pedido.

**Critérios de aceite**

- Dado um cliente com mais de três pedidos anteriores, quando o vendedor monta um novo pedido, então vê os três pedidos mais recentes, com os itens e as quantidades compradas.

**Origem:** Cláudio, reunião 2026-01-13-1400 `05:23`

> Cláudio: "Ajuda muito. Os três últimos pedidos do cliente já resolvem. O vendedor olha e fala: "Ó, da última vez o senhor levou dez caixas de óleo, vai querer de novo?""

### RF-06

O sistema deve exibir o estoque da última sincronização, com a data e a hora em que ela ocorreu.

**Critérios de aceite**

- Sem conexão com a internet, quando o vendedor consulta o estoque, então vê as quantidades da última sincronização e a data e a hora em que ela ocorreu.

**Origem:** Diego, reunião 2026-01-13-1400 `05:38`

> Diego: "Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado."

### RF-07

Quando o pedido for aprovado, o sistema deve enviá-lo ao ERP pela API com o status 'pendente de faturamento'.

**Critérios de aceite**

- Dado um pedido aprovado, quando ele é enviado ao ERP, então é registrado pela API com o status 'pendente de faturamento'.

**Origem:** Diego, reunião 2026-01-13-1400 `06:02`

> Diego: "O pedido aprovado entra no ERP com o status "pendente de faturamento". Daí pra frente é o processo normal do escritório."

### RF-08

O sistema deve registrar a data e a hora em que o pedido foi criado no aparelho, mesmo sem conexão.

**Critérios de aceite**

- Dado um pedido criado offline às 10h15, quando ele é sincronizado, então continua registrado com a data e a hora 10h15.

**Origem:** inferido, ver as perguntas em aberto.

### RF-09

O sistema deve disponibilizar sem conexão a tabela de preços da região do cliente, a carteira do vendedor e os três últimos pedidos do cliente, com os dados da última sincronização.

**Critérios de aceite**

- Com o aparelho sem internet, o vendedor consulta a tabela de preços da região do cliente, os clientes da própria carteira e os três últimos pedidos do cliente com os dados da última sincronização.

**Origem:** Cláudio, reunião 2026-01-13-1400 `01:20`

> Cláudio: "Aí que tá. Na região da Serra não pega nada. O vendedor fica a manhã inteira sem sinal. Então tem que funcionar sem internet, de qualquer jeito."

## Requisitos não funcionais

### RNF-01

O sistema deve rodar nos aparelhos Android fornecidos pela empresa, todos do mesmo modelo.

**Critérios de aceite**

- O aplicativo é instalado, registra um pedido e sincroniza no aparelho Android fornecido pela empresa.

**Origem:** Diego, reunião 2026-01-13-1400 `01:10`

> Diego: "A empresa dá um Android pra cada um. Tudo igual, mesmo modelo."

### RNF-02

O sistema deve receber os pedidos dos 22 vendedores sincronizando ao mesmo tempo no pico das 18h.

**Critérios de aceite**

- Com 22 vendedores sincronizando pedidos ao mesmo tempo às 18h, todos os pedidos são recebidos sem erro.

**Origem:** Diego, reunião 2026-01-13-1400 `06:15`

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

### RNF-03

O sistema deve exibir ao vendedor apenas que o cliente está bloqueado por pendência financeira, sem nenhum valor de dívida.

**Critérios de aceite**

- Dado um cliente bloqueado por pendência financeira, quando o vendedor abre o cliente, então a tela mostra apenas o aviso de bloqueio financeiro, sem nenhum valor de título ou saldo devedor.

**Origem:** Patrícia, reunião 2026-01-13-1400 `04:04`

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

### RNF-04

O sistema deve restringir o vendedor aos clientes da carteira dele.

**Critérios de aceite**

- Dado um vendedor com a carteira dele, quando ele acessa a lista de clientes, então não vê nem consegue abrir clientes da carteira de outro vendedor.

**Origem:** Cláudio, reunião 2026-01-13-1400 `05:09`

> Cláudio: "Não, só a carteira dele. Cada vendedor tem os clientes dele, não pode ver os dos outros."

### RNF-05

O sistema deve identificar o vendedor e o supervisor antes de liberar a carteira e a aprovação de pedidos.

**Critérios de aceite**

- Sem identificação válida, o aplicativo não exibe a carteira do vendedor nem permite ao supervisor aprovar pedidos.

**Origem:** inferido, ver as perguntas em aberto.

## Regras de negócio

### RN-01

O vendedor pode dar até 7% de desconto, sem precisar de aprovação.

**Critérios de aceite**

- Um pedido com 7% de desconto é aceito sem aprovação; um pedido com 7,01% exige aprovação do supervisor da região.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:02`

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

### RN-02

O pedido com desconto acima de 7% do total fica parado até o supervisor da região aprovar.

**Critérios de aceite**

- Um pedido com 7,01% de desconto no total fica parado, sem seguir para o ERP, até o supervisor da região aprovar.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:22`

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

### RN-03

O pedido mínimo é de R$ 300; pedidos com total abaixo desse valor não podem ser feitos.

**Critérios de aceite**

- Um pedido de R$ 299,99 é recusado; um pedido de R$ 300,00 é aceito.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:51`

> Cláudio: "Trezentos reais. Abaixo disso não compensa mandar o caminhão."

### RN-04

O cliente com título vencido há mais de 15 dias fica bloqueado para novos pedidos.

**Critérios de aceite**

- Um cliente com título vencido há 16 dias fica bloqueado para novo pedido; um cliente com título vencido há 15 dias pode fazer novo pedido.

**Origem:** Patrícia, reunião 2026-01-13-1400 `03:37`

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

### RN-05

O limite de desconto de 7% é calculado sobre o total do pedido, não por item.

**Critérios de aceite**

- Um pedido com desconto de 7% no total é aceito mesmo que um dos itens tenha desconto maior que 7%; um pedido com 7,01% no total exige aprovação do supervisor da região, independentemente do desconto de cada item.

**Origem:** Cláudio, reunião 2026-01-13-1400 `02:15`

> Cláudio: "É, sete no total do pedido."

## Glossário

- **Pedido**: Compra registrada pelo vendedor para um cliente.
- **Carteira**: Conjunto de clientes de um vendedor; cada vendedor só pode ver a própria carteira.
- **Região**: Área de atendimento do cliente: Serra, Litoral ou Capital; cada região tem sua tabela de preços.
- **Título vencido**: Cobrança em aberto do cliente após a data de vencimento.
- **Supervisor da região**: Responsável por aprovar pedidos com desconto acima de 7% na sua região.
- **Última sincronização**: Momento mais recente em que o aplicativo atualizou os dados com o servidor.
- **Pendente de faturamento**: Status com que o pedido aprovado entra no ERP para o faturamento.

## Perguntas em aberto

- **PA-01.** Quem vai aprovar os pedidos com desconto acima de 7% no Litoral, já que a região está sem supervisor? (sobre RN-02)
- **PA-02.** Um cheque devolvido conta como título vencido para bloquear o cliente, ou existem casos de negociação que ficam de fora? (sobre RN-04)
- **PA-03.** Um pedido feito offline para um cliente que é bloqueado antes da sincronização deve ser aceito ou bloqueado? (sobre RN-04, RF-02)
- **PA-04.** Como o vendedor e o supervisor se identificam no aplicativo: login com senha, biometria ou vínculo fixo do aparelho ao vendedor? (sobre RNF-05)
- **PA-05.** O pedido feito offline deve ser registrado com a data e a hora em que foi criado no aparelho ou com a data e a hora da sincronização? (sobre RF-08)
- **PA-06.** O pedido mínimo de R$ 300 é calculado antes ou depois de aplicar o desconto? (sobre RN-03)
- **PA-07.** Quando a documentação da API do ERP e o acesso ao ambiente de homologação serão liberados para validar a integração? (sobre RF-07)
- **PA-08.** Como e por quem um pedido com desconto de até 7% é aprovado para entrar no ERP? (sobre RF-07)
