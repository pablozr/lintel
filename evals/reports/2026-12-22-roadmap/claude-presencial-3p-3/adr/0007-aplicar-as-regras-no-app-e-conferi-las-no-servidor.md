# 0007. Aplicar as regras no app e conferi-las no servidor

Estado: aceita  
Data: 2026-12-22

## Contexto

Sem internet, só o aparelho pode avisar o vendedor, mas os dados dele podem estar velhos (RF-11). As regras são preço da região (RN-01), desconto de até 7% no total do pedido (RN-02, RN-03), mínimo de R$ 300 (RN-05) e bloqueio por título vencido há mais de 15 dias (RN-06). Cláudio quer aceitar o pedido de um cliente bloqueado entre a venda e o envio, e Patrícia quer recusar (PA-01). Supomos que vale o preço que o vendedor viu, que o mínimo é depois do desconto (PA-04) e que o app pode decidir o bloqueio pelos dados da última sincronização (PA-09). Essas respostas ajustam uma regra, não a escolha de aplicá-las nos dois lugares.

## Decisão

O app calcula preço, desconto, mínimo e bloqueio com os dados da última sincronização e impede o pedido inválido. Ao receber o pedido, o servidor o grava sempre, refaz as contas e escolhe um de três estados. Liberado é o pedido com até 7% de desconto no total, que segue para a fila do ERP. Aguardando aprovação é o pedido com desconto acima de 7%, que espera o supervisor da região. Em conferência é o pedido de cliente bloqueado entre a venda e o envio. Ele não é aceito nem recusado até a PA-01 ser decidida. O servidor confere o preço pela tabela que o vendedor viu, e não pela mais nova.

## Alternativas consideradas

- Regras só no app: Um aparelho com dados ou versão antiga poria no ERP um pedido fora da regra.
- Regras só no servidor: O vendedor sem internet só saberia do problema horas depois de sair do cliente.

## Consequências

- O vendedor vê o problema na frente do cliente, mesmo sem internet.
- As regras existem em dois lugares. Uma lista única de casos de teste precisa valer para os dois.
- A lista inclui os limites dos requisitos. São 7% e 7,01% de desconto, R$ 299,99 e R$ 300,00, e 15 e 16 dias de atraso.
- O servidor precisa guardar as tabelas de preço anteriores.
- O pedido precisa informar qual tabela de preço o vendedor viu.
- Pedidos em conferência ficam parados enquanto a PA-01 não for respondida.

## Origem

Decisão D-07 da arquitetura.

**RF-03.** Se o desconto do pedido passar de 7%, então o sistema deve manter o pedido parado até a aprovação.

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

Cláudio, reunião 2026-01-13-1400 `02:22`

**RF-05.** Enquanto o cliente estiver bloqueado, o sistema deve mostrar ao vendedor que há bloqueio por pendência financeira.

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

Patrícia, reunião 2026-01-13-1400 `04:04`

**RF-11.** Enquanto o aparelho estiver sem internet, o sistema deve verificar o bloqueio do cliente pelos dados da última sincronização.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-01.** O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital.

> Cláudio: "Não, é por região. A gente tem três: Serra, Litoral e Capital. O frete muda, então o preço muda. O cliente da Serra paga pela tabela da Serra."

Cláudio, reunião 2026-01-13-1400 `01:48`

**RN-02.** O vendedor pode dar até 7% de desconto sem aprovação.

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

Cláudio, reunião 2026-01-13-1400 `02:02`

**RN-03.** O limite de 7% de desconto vale para o total do pedido, não para cada item.

> Cláudio: "É, sete no total do pedido."

Cláudio, reunião 2026-01-13-1400 `02:15`

**RN-05.** O valor mínimo do pedido é de R$ 300.

> Cláudio: "Trezentos reais. Abaixo disso não compensa mandar o caminhão."

Cláudio, reunião 2026-01-13-1400 `02:51`

**RN-06.** Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo.

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

Patrícia, reunião 2026-01-13-1400 `03:37`

_Gerado pelo Lintel de adrs.yaml._
