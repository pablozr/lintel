# 0004. Controlar o estoque por lote com histórico de movimentações

Estado: proposta  
Data: 2026-12-22

## Contexto

O sistema precisa indicar primeiro o que vence primeiro, avisar do vencimento, dar baixa nas retiradas e somar os quilos por doador. O peso é lançado por categoria, mas a validade é de cada alimento. A decisão depende de respostas do cliente. PA-07: cada parceiro pode ser pesado separado? Sem isso, não há quilos por doador. PA-14: o estoque é por lote? PA-15: a separação ocorre na chegada? PA-19: a retirada pode depender de internet? PA-20: o descarte baixa o estoque? A arquitetura supôs sim para todas. PA-01: como tratar o hortifruti, que não tem etiqueta? A arquitetura supôs lote sem validade.

## Decisão

Cada lote guarda parceiro, categoria, validade e quilos. A pesagem de cada parceiro e categoria cria um lote sem validade. Na separação, o voluntário informa os quilos de cada data, e o lote é repartido em um lote por data. Exemplo: 30 kg de laticínio viram 20 kg para 20/03 e 10 kg para 25/03. Retirada e descarte viram movimentações. A movimentação e a baixa do saldo ocorrem na mesma transação, com a linha do lote bloqueada. A retirada guarda entidade, data, categoria e quilos, e só é registrada com internet. O descarte guarda peso e motivo e pode ser feito sem internet. A lista de separação ordena pela validade. Lote sem etiqueta aparece como sem validade, no fim da lista e por ordem de chegada. Se um descarte feito offline passar do saldo atual, ele é gravado inteiro, o saldo vai a zero e a diferença aparece para conferência.

## Alternativas consideradas

- Um saldo único por categoria: Não distingue validades nem doadores e não mostra como o saldo mudou.
- Aceitar a retirada sem internet: O celular poderia liberar uma entidade vencida ou uma comida que já saiu.

## Consequências

- Dá para saber o que vence primeiro, quanto cada doador entregou e como o saldo mudou.
- Duas baixas ao mesmo tempo não usam o mesmo saldo.
- O voluntário precisa pesar cada parceiro separado.
- O voluntário precisa informar os quilos de cada validade, o que dá mais trabalho que um peso só por categoria.
- Sem sinal, a retirada espera ou é anotada para lançar depois.
- O hortifruti fica sem aviso de vencimento. Ele é a maior parte do que chega, então o desperdício dele ainda não está resolvido.
- Nenhum código pode mudar o saldo sem gravar a movimentação correspondente.

## Origem

Decisão D-04 da arquitetura.

**RF-02.** Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso de cada categoria.

> Wagner: "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."

Wagner, reunião 2026-02-03-1500 `02:54`

**RF-04.** Quando um alimento com etiqueta for separado no galpão, o sistema deve registrar a data de validade dele.

> Wagner: "O que tem etiqueta, tem a data. Aí dá pra anotar a validade quando separa no galpão."

Wagner, reunião 2026-02-03-1500 `03:27`

**RF-07.** Quando um alimento for descartado, o sistema deve registrar o peso e o motivo do descarte.

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

Heloísa, reunião 2026-02-03-1500 `04:30`

**RF-11.** O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados.

> Heloísa: "Pedem. Os supermercados pedem um relatório pro balanço social deles. Eu queria tirar todo mês, um PDF por doador, com quantos quilos ele doou."

Heloísa, reunião 2026-02-03-1500 `06:19`

**RF-12.** Quando uma entidade retirar alimentos, o sistema deve registrar a retirada.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-14.** Quando uma retirada for registrada, o sistema deve dar baixa da quantidade retirada no estoque do galpão.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-15.** O sistema deve mostrar o total de quilos descartados.

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

Heloísa, reunião 2026-02-03-1500 `04:30`

**RN-02.** Na separação, sai primeiro o alimento que vence primeiro.

> Wagner: "E na separação tem que sair primeiro o que vence primeiro. Senão o fresquinho vai e o velho fica."

Wagner, reunião 2026-02-03-1500 `04:18`

**RN-04.** Entidade com o cadastro vencido não pode retirar alimentos até renovar.

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

Heloísa, reunião 2026-02-03-1500 `05:45`

_Gerado pelo Lintel de adrs.yaml._
