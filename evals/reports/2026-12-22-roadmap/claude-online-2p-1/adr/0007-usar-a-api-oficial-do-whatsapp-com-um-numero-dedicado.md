# 0007. Usar a API oficial do WhatsApp com um número dedicado

Estado: aceita  
Data: 2026-12-22

## Contexto

O lembrete vai pelo WhatsApp, e o paciente responde ali mesmo que confirma ou cancela (RF-07, RF-08, RF-09). A resposta precisa achar a sessão certa, e o cancelamento precisa liberar o horário (RF-06). A Meta pode reenviar a mesma mensagem ao endereço da aplicação. A arquitetura supôs que cancelar pelo lembrete com menos de 24 horas conta como falta, como diz a RN-03. A clínica ainda não confirmou isso (PA-08).

## Decisão

A aplicação usa a WhatsApp Cloud API, da Meta, com um número só do sistema. O lembrete é um modelo aprovado pela Meta, com a data e o horário da sessão e os botões Confirmo e Cancelo. Cada botão leva o identificador da sessão. A resposta chega por um endereço da aplicação, que confere a assinatura e ignora mensagens repetidas. O texto "confirmo" ou "cancelo" digitado vale quando o número tem um só lembrete em aberto. Nos outros casos, o sistema pede o toque no botão. O cancelamento pelo WhatsApp segue o mesmo caminho do link, com a mesma regra de falta.

## Alternativas consideradas

- Empresa intermediária, como Twilio ou 360dialog: Cobra além da tarifa da Meta. Volta a valer se a clínica quiser usar o mesmo número no aplicativo e no sistema, pois isso exige um parceiro da Meta.
- Biblioteca não oficial, como Baileys ou whatsapp-web.js: Os termos do WhatsApp proíbem automação não autorizada e o número pode ser bloqueado.

## Consequências

- A resposta do paciente atualiza a sessão sem ação da recepção.
- A clínica passa a ter dois números, o atual e o dos lembretes.
- A Meta cobra por mensagem entregue e precisa aprovar o texto antes do primeiro envio.
- A recepção precisa registrar que o paciente aceitou receber mensagens.
- Se o WhatsApp cair, só os lembretes param. A marcação pelo link continua.
- Se a clínica responder à PA-08 que não há falta nesse caso, a regra do cancelamento pelo lembrete muda.

## Origem

Decisão D-07 da arquitetura.

**RF-07.** Quando chegar o dia anterior a uma sessão marcada, o sistema deve enviar um lembrete ao paciente pelo WhatsApp, sem ação da recepção.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

**RF-08.** Quando o paciente responder ao lembrete que confirma, o sistema deve registrar a sessão como confirmada.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

**RF-09.** Quando o paciente responder ao lembrete que cancela, o sistema deve cancelar a sessão.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

**RF-06.** Quando uma sessão for cancelada, o sistema deve liberar o horário para outros pacientes, sem ação da recepção.

> Marina: "Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar."

Marina, reunião 2026-01-12-1000 `03:56`

**RN-03.** Cancelamento com menos de 24 horas de antecedência conta como falta.

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

Marina, reunião 2026-01-12-1000 `03:23`

_Gerado pelo Lintel de adrs.yaml._
