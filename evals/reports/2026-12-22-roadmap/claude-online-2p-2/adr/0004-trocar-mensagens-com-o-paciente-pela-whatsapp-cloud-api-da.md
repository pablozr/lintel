# 0004. Trocar mensagens com o paciente pela WhatsApp Cloud API da Meta

Estado: proposta  
Data: 2026-12-22

## Contexto

O sistema envia o lembrete pelo WhatsApp e registra a resposta "confirmo" ou "cancelo" (RF-07, RF-08, RF-09). A recepção já usa um número de WhatsApp com os pacientes, e ele deve continuar como está. Esta ADR depende de a clínica aceitar um segundo número, só para o sistema. Isso não foi perguntado na reunião. Também falta a resposta da PA-08, se o cancelamento pela resposta com menos de 24 horas conta como falta. A PA-08 muda a regra, não a escolha da API.

## Decisão

O sistema usa a WhatsApp Cloud API direto da Meta, com número dedicado. O lembrete é um modelo aprovado, com data, horário e os botões "Confirmo" e "Cancelo". O texto não cita diagnóstico nem tratamento. A resposta chega à aplicação por webhook (aviso que a Meta envia por HTTPS). A aplicação confere a assinatura do aviso e descarta repetidos pelo ID da mensagem. O aviso do botão traz o ID do lembrete, que leva à sessão certa. As palavras digitadas também são aceitas quando só há uma sessão possível. Até a resposta da PA-08, cancelar pela resposta segue a regra das 24 horas, contada pela hora em que o paciente respondeu, e o texto do lembrete avisa isso.

## Alternativas consideradas

- Biblioteca não oficial, como Baileys ou whatsapp-web.js: Viola os termos do WhatsApp e pode levar ao banimento do número.
- Intermediário, como a Twilio: Cobra uma taxa por mensagem além da tarifa da Meta e acrescenta um fornecedor.
- Usar o número atual da clínica no aplicativo e na API: Exige um parceiro da Meta, e a disponibilidade no Brasil não foi confirmada.

## Consequências

- O paciente responde com um toque, e a sessão é confirmada ou cancelada sem ação da recepção.
- A clínica precisa de conta na Meta, de um segundo número e dos modelos de link e de lembrete aprovados.
- Cada lembrete entregue é cobrado.
- A recepção precisa registrar que o paciente aceitou receber mensagens.
- Se o WhatsApp cair ou a conta for suspensa, não saem lembretes nem links novos. A recepção vê a lista de envios com falha e liga.

## Origem

Decisão D-04 da arquitetura.

**RF-07.** Quando chegar o dia anterior a uma sessão marcada, o sistema deve enviar um lembrete ao paciente pelo WhatsApp, sem ação da recepção.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

**RF-08.** Quando o paciente responder ao lembrete que confirma, o sistema deve registrar a sessão como confirmada.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

**RF-09.** Quando o paciente responder ao lembrete que cancela, o sistema deve cancelar a sessão.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

**RN-03.** Cancelamento com menos de 24 horas de antecedência conta como falta.

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

Marina, reunião 2026-01-12-1000 `03:23`

_Gerado pelo Lintel de adrs.yaml._
