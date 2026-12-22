# 0005. Controlar o estoque por lote e somar o saldo das movimentações

Estado: proposta  
Data: 2026-12-22

## Contexto

Hoje ninguém sabe quanto entrou no galpão, e a comida vence sem aviso. O sistema precisa dar baixa na retirada (RF-14), indicar primeiro o que vence primeiro (RN-02) e bloquear o cadastro vencido (RN-04). Esta ADR é proposta porque depende da PA-19, ainda sem resposta do cliente: a retirada precisa funcionar sem internet? A arquitetura supõe que não. Se a resposta for sim, a decisão muda, porque o bloqueio e o saldo usariam dados antigos do celular. Outras suposições: o lote é a parte de uma categoria com a mesma validade (PA-14), a retirada é registrada no sistema (PA-08) e o descarte baixa o estoque (PA-20). O alimento sem etiqueta, como o hortifruti, vira lote sem validade (PA-01).

## Decisão

Cada lote tem parceiro, categoria e validade. Na separação, o voluntário informa os quilos de cada validade, e cada parte vira um lote. Entrada, retirada e descarte são movimentações em quilos, e o saldo é a soma delas. Não há coluna de saldo. A retirada é registrada com sinal. Numa só transação, o servidor confere o cadastro da entidade, trava os lotes, confere o saldo e grava. Os lotes são indicados pela validade mais próxima. Os lotes sem validade são ordenados pela chegada.

## Alternativas consideradas

- Uma coluna de saldo atualizada a cada operação: Um erro no código muda o saldo sem deixar rastro. Isso repete o problema do caderno, em que ninguém sabe quanto entrou.
- Saldo só por categoria, sem lote: Não permite avisar o vencimento nem indicar o que vence primeiro.
- Registrar a retirada também sem sinal: O celular poderia liberar uma entidade com cadastro vencido ou um saldo que já saiu. A RNF-01 cita só peso, validade e descarte, e a PA-19 segue aberta.

## Consequências

- O saldo sempre pode ser explicado, e duas retiradas ao mesmo tempo não gastam o mesmo alimento.
- O total descartado sai da soma das movimentações de descarte (RF-15).
- Quem registra a retirada precisa estar num ponto do galpão com sinal.
- A separação ganha um passo, o de informar os quilos de cada validade.
- Um lote sem validade não gera aviso. O hortifruti é a maior parte do que chega, então boa parte do estoque fica sem aviso.

## Origem

Decisão D-05 da arquitetura.

**RF-02.** Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso de cada categoria.

> Wagner: "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."

Wagner, reunião 2026-02-03-1500 `02:54`

**RF-04.** Quando um alimento com etiqueta for separado no galpão, o sistema deve registrar a data de validade dele.

> Wagner: "O que tem etiqueta, tem a data. Aí dá pra anotar a validade quando separa no galpão."

Wagner, reunião 2026-02-03-1500 `03:27`

**RF-07.** Quando um alimento for descartado, o sistema deve registrar o peso e o motivo do descarte.

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

Heloísa, reunião 2026-02-03-1500 `04:30`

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
