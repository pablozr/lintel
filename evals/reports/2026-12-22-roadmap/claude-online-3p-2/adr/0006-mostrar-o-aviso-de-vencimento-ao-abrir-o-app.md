# 0006. Mostrar o aviso de vencimento ao abrir o app

Estado: aceita  
Data: 2026-12-22

## Contexto

O aviso sai quando faltam dois dias para o alimento vencer (RF-06). Um alimento retirado por inteiro não gera aviso (RF-14). Suposição para a PA-06: o aviso na tela, para voluntários e coordenação, basta. Ninguém disse por onde quer recebê-lo.

## Decisão

A tela inicial mostra os lotes com saldo que vencem em até dois dias, para voluntários e coordenação. A lista é calculada na hora em que a tela abre, pela data de São Paulo. Sem sinal, o celular calcula com a última cópia dos lotes e mostra o horário dessa cópia.

## Alternativas consideradas

- Notificação no celular (Web Push): Exige permissão de cada pessoa e, no iPhone, app instalado. A entrega não é garantida, então a lista na tela seria necessária de qualquer forma.
- Rotina diária que envia e-mail ou WhatsApp: Traz um processo agendado e um serviço de fora, e ninguém disse por onde quer receber o aviso.

## Consequências

- Com sinal, a lista nunca fica atrasada em relação ao servidor, e um lote retirado por inteiro some sozinho.
- Não há rotina agendada para operar.
- Quem não abre o app não fica sabendo do vencimento.
- O aviso de dois dias não resolve o intervalo entre quinta e terça (PA-05). O que vence no domingo só aparece na sexta, sem retirada antes de vencer.

## Origem

Decisão D-06 da arquitetura.

**RF-06.** Quando faltarem dois dias para um alimento vencer, o sistema deve emitir um aviso de vencimento.

> Heloísa: "Tá, pode ser dois dias. Aviso quando faltar dois dias pra vencer."

Heloísa, reunião 2026-02-03-1500 `04:13`

**RF-14.** Quando uma retirada for registrada, o sistema deve dar baixa da quantidade retirada no estoque do galpão.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

_Gerado pelo Lintel de adrs.yaml._
