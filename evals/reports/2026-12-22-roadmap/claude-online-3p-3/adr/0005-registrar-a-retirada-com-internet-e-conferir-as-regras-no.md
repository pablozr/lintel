# 0005. Registrar a retirada com internet e conferir as regras no servidor

Estado: proposta  
Data: 2026-12-22

## Contexto

A retirada acontece só às terças e quintas (RN-01), e entidade com cadastro vencido não retira (RN-04). O bloqueio e o saldo precisam do dado atual. Falta o cliente confirmar duas respostas que mudam este desenho. PA-08, se a retirada é registrada no sistema e por quem. PA-19, se esse registro precisa funcionar sem internet; nesse caso, o bloqueio usaria dados que podem estar velhos. A arquitetura também supõe que o prazo conta da última renovação (PA-10) e que entidade vencida fica fora da sugestão de divisão até renovar (PA-11).

## Decisão

A retirada é registrada no painel, com sinal, e guarda entidade, data, categoria e quilos. O servidor recusa entidade com cadastro vencido e informa que o cadastro venceu. Recusa também data que não seja terça ou quinta. O banco confere o dia da semana, no fuso de São Paulo. O cadastro vence um ano após a última renovação. Entidade vencida fica fora da sugestão de divisão até a renovação ser registrada.

## Alternativas consideradas

- Aceitar a retirada sem sinal e conferir depois: O celular poderia liberar uma entidade já vencida ou um alimento que já saiu, e o erro só apareceria após a entrega.

## Consequências

- Nenhuma retirada é gravada com cadastro vencido, sem saldo ou em dia errado.
- Sem internet na terça ou na quinta, a retirada não é registrada na hora.
- O registro precisa ser feito em um ponto do galpão com sinal.
- A regra do dia da semana fica no servidor e no banco. Mudar os dias exige alterar os dois.

## Origem

Decisão D-05 da arquitetura.

**RF-12.** Quando uma entidade retirar alimentos, o sistema deve registrar a retirada.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-14.** Quando uma retirada for registrada, o sistema deve dar baixa da quantidade retirada no estoque do galpão.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-01.** A retirada pelas entidades acontece só às terças e quintas.

> Heloísa: "Só. Nem precisa deixar marcar retirada em outro dia, porque não tem voluntário pra atender."

Heloísa, reunião 2026-02-03-1500 `01:56`

**RN-03.** A entidade precisa renovar o cadastro todo ano, com a documentação.

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

Heloísa, reunião 2026-02-03-1500 `05:45`

**RN-04.** Entidade com o cadastro vencido não pode retirar alimentos até renovar.

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

Heloísa, reunião 2026-02-03-1500 `05:45`

_Gerado pelo Lintel de adrs.yaml._
