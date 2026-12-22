# 0007. Aprovar descontos por uma página web no celular do supervisor

Estado: aceita  
Data: 2026-12-22

## Contexto

Desconto acima de 7% deixa o pedido parado até o supervisor da região aprovar, e ele aprova pelo celular (RF-03, RF-04). O supervisor também pode recusar (RF-10). Não se sabe se ele usa o Android da empresa (PA-10). A página funciona nos dois casos. O Litoral está sem supervisor. Suposições em vigor até a resposta do cliente: no Litoral, o aprovador provisório é o Cláudio, do comercial (PA-02); a recusa encerra o pedido, e o vendedor faz outro se quiser (PA-08).

## Decisão

A API serve uma página web adaptada à tela do celular, com os pedidos parados da região do supervisor. Ele aprova ou recusa ali. O pedido aprovado é liberado para o ERP. O recusado é encerrado e não vai para o ERP. Uma tabela no banco liga cada região ao seu aprovador e pode ser alterada sem nova versão do sistema. A API confere se quem aprova ou recusa é o aprovador da região do pedido.

## Alternativas consideradas

- Tela de aprovação dentro do app Android: Deixaria de fora um supervisor com iPhone, e a PA-10 ainda está aberta.
- Aprovar respondendo uma mensagem de WhatsApp: Traz mais um serviço de fora e dificulta provar quem aprovou.

## Consequências

- O supervisor aprova de qualquer celular com navegador.
- A aprovação exige internet.
- A primeira versão não avisa o supervisor. Ele precisa abrir a página para ver os pedidos parados.
- Trocar o aprovador do Litoral é uma mudança de dado, não de código.

## Origem

Decisão D-07 da arquitetura.

**RF-03.** Se o desconto do pedido passar de 7%, então o sistema deve manter o pedido parado até a aprovação.

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

Cláudio, reunião 2026-01-13-1400 `02:22`

**RF-04.** O sistema deve permitir que o supervisor aprove pelo celular os pedidos com desconto acima de 7%.

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

Cláudio, reunião 2026-01-13-1400 `02:22`

**RF-10.** O sistema deve permitir que o supervisor recuse um pedido com desconto acima de 7%.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-04.** Desconto acima de 7% precisa da aprovação do supervisor da região.

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

Cláudio, reunião 2026-01-13-1400 `02:02`

_Gerado pelo Lintel de adrs.yaml._
