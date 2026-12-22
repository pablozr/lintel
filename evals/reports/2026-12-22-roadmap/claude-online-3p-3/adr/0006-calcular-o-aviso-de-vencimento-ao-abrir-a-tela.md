# 0006. Calcular o aviso de vencimento ao abrir a tela

Estado: proposta  
Data: 2026-12-22

## Contexto

O sistema avisa quando faltam dois dias para um alimento vencer (RF-06). Alimento retirado por inteiro não gera aviso (RF-14). Falta o cliente responder PA-06, quem recebe o aviso e por qual canal. A arquitetura supõe que ele aparece na tela do sistema. Notificação ou e-mail pediriam uma tarefa diária, e WhatsApp pediria também um serviço de fora. Também está em aberto o que fazer com o alimento que vence entre a quinta e a terça seguinte (PA-05).

## Decisão

O painel e o app mostram, na primeira tela, os lotes com saldo cuja validade está a dois dias ou menos. A conta é feita na hora da consulta, com a data e o saldo do momento. Sem sinal, o app usa a última lista recebida e a data do celular. O lote "sem data" não gera aviso e aparece em lista própria.

## Alternativas consideradas

- Tarefa diária que envia notificação ao celular: Pede uma tarefa agendada e permissão em cada aparelho, e no iPhone só funciona com o app instalado. Vale rever quando PA-06 for respondida.

## Consequências

- O aviso some sozinho quando o lote fica sem saldo, sem tarefa agendada para manter.
- Quem não abre o sistema não vê o aviso.
- Sem sinal, o aviso pode mostrar um lote que já saiu, porque usa a última lista recebida.
- Alimento que vence no domingo só entra no aviso na sexta, depois da última retirada. Resolver isso depende da resposta de PA-05.

## Origem

Decisão D-06 da arquitetura.

**RF-06.** Quando faltarem dois dias para um alimento vencer, o sistema deve emitir um aviso de vencimento.

> Heloísa: "Tá, pode ser dois dias. Aviso quando faltar dois dias pra vencer."

Heloísa, reunião 2026-02-03-1500 `04:13`

**RF-14.** Quando uma retirada for registrada, o sistema deve dar baixa da quantidade retirada no estoque do galpão.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

_Gerado pelo Lintel de adrs.yaml._
