# 0008. Aprovar descontos por uma página web do supervisor

Estado: aceita  
Data: 2026-12-22

## Contexto

Desconto acima de 7% precisa da aprovação do supervisor da região, feita pelo celular (RF-04, RN-04). Não sabemos se o supervisor usa o aparelho da empresa (PA-10), e uma página funciona em qualquer celular. O Litoral está sem supervisor. Por enquanto quem aprova é Cláudio, que ficou de definir (PA-02). Supomos que o supervisor pode recusar, que o pedido recusado é encerrado e que o vendedor vê a recusa (RF-10, PA-08).

## Decisão

A API serve uma página web que o supervisor abre no celular. A página lista os pedidos parados da região dele, com os botões aprovar e recusar. Uma tabela no PostgreSQL liga cada região ao seu supervisor. O Litoral começa ligado a Cláudio. O servidor confere a região em cada ação, e não só ao montar a lista. O pedido aprovado segue para a fila do ERP. O recusado é encerrado, e o app mostra a recusa ao vendedor.

## Alternativas consideradas

- Tela de aprovação dentro do app Android: Obrigaria o supervisor a ter um Android com o app instalado, o que ninguém confirmou.

## Consequências

- O supervisor aprova de qualquer celular, sem instalar nada.
- Trocar quem aprova em uma região é mudar uma linha da tabela.
- O supervisor precisa de internet para aprovar.
- Não há aviso automático. O supervisor precisa abrir a página para ver a lista.
- É obrigatório testar que o supervisor de uma região não aprova nem recusa pedido de outra.

## Origem

Decisão D-08 da arquitetura.

**RF-04.** O sistema deve permitir que o supervisor aprove pelo celular os pedidos com desconto acima de 7%.

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

Cláudio, reunião 2026-01-13-1400 `02:22`

**RF-10.** O sistema deve permitir que o supervisor recuse um pedido com desconto acima de 7%.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-04.** Desconto acima de 7% precisa da aprovação do supervisor da região.

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

Cláudio, reunião 2026-01-13-1400 `02:02`

_Gerado pelo Lintel de adrs.yaml._
