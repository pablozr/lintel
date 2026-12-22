# 0004. Conferir as regras e filtrar os dados no servidor

Estado: aceita  
Data: 2026-12-22

## Contexto

O preço segue a tabela da região do cliente, o pedido mínimo é de R$ 300 e o desconto livre vai até 7% do total. Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo. O vendedor não pode ver quanto o cliente deve (RN-07) nem os clientes de outra carteira (RN-08). Dado que chega ao aparelho pode ser lido, mesmo que a tela o esconda. Sem internet, o app decide o bloqueio pelos dados da última sincronização (RF-11), o que a PA-09 ainda confirma. Suposições em vigor até a resposta do cliente: o mínimo vale depois do desconto (PA-04); o preço vale pela tabela que o vendedor tinha ao vender; e o pedido feito antes de o cliente ser bloqueado fica retido quando sobe (PA-01). A regra para cheque devolvido e casos negociados ainda não chegou (PA-03) e está fora desta decisão.

## Decisão

O app aplica preço, mínimo, desconto e bloqueio para orientar o vendedor, com os dados da última sincronização. O pedido leva a versão da tabela de preço usada nele. Ao receber o pedido, a API confere todas as regras de novo, com essa versão da tabela. Ela decide se o pedido segue, espera aprovação ou fica retido. Com até 7% de desconto no total, ele segue. Acima de 7%, espera o supervisor da região. Pedido de cliente que foi bloqueado antes do envio fica retido: não entra no ERP nem é descartado, até a empresa decidir a PA-01. O aparelho recebe só a carteira do vendedor e um campo "bloqueado: sim ou não" por cliente. A importação traz do ERP o vencimento dos títulos, sem o valor deles.

## Alternativas consideradas

- Aplicar as regras só no app: Um app desatualizado ou alterado enviaria ao ERP pedido fora da regra.
- Mandar todos os dados e esconder na tela: O valor da dívida e os clientes de outros vendedores ficariam no aparelho.

## Consequências

- O valor da dívida não existe no aparelho nem no nosso banco.
- As regras existem no app e no servidor. Os mesmos casos de teste precisam rodar nos dois.
- O servidor é obrigado a guardar as versões anteriores das tabelas de preço.
- Toda consulta da API precisa filtrar os clientes pela carteira do vendedor que está na sessão.
- Pedidos retidos se acumulam até a empresa responder à PA-01.

## Origem

Decisão D-04 da arquitetura.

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

**RN-04.** Desconto acima de 7% precisa da aprovação do supervisor da região.

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

Cláudio, reunião 2026-01-13-1400 `02:02`

**RN-05.** O valor mínimo do pedido é de R$ 300.

> Cláudio: "Trezentos reais. Abaixo disso não compensa mandar o caminhão."

Cláudio, reunião 2026-01-13-1400 `02:51`

**RN-06.** Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo.

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

Patrícia, reunião 2026-01-13-1400 `03:37`

**RN-07.** O vendedor não pode ver quanto o cliente deve.

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

Patrícia, reunião 2026-01-13-1400 `04:04`

**RN-08.** Cada vendedor vê só os clientes da própria carteira.

> Cláudio: "Não, só a carteira dele. Cada vendedor tem os clientes dele, não pode ver os dos outros."

Cláudio, reunião 2026-01-13-1400 `05:09`

_Gerado pelo Lintel de adrs.yaml._
