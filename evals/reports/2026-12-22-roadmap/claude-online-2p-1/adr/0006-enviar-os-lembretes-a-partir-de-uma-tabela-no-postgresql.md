# 0006. Enviar os lembretes a partir de uma tabela no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

O sistema envia um lembrete na véspera de cada sessão, sem ação da recepção (RF-07). Há um só tipo de envio e pouco volume. O que está pendente precisa sobreviver a um reinício da aplicação. O PostgreSQL é o único banco permitido (C-01). Quem cancela com menos de 24 horas leva falta (RN-03), então o horário do envio importa. A clínica ainda não respondeu se isso vale para quem cancela pelo lembrete (PA-08).

## Decisão

Uma rotina dentro da própria aplicação procura, de tempos em tempos, as sessões marcadas para o dia seguinte. Ela registra um lembrete por sessão numa tabela do PostgreSQL e o envia pelo WhatsApp. O envio começa às 7h da véspera, horário ajustável. Se o envio falhar, a rotina tenta de novo até o fim do dia.

## Alternativas consideradas

- Biblioteca de fila sobre PostgreSQL, como Graphile Worker ou pg-boss: Traz recursos para vários tipos de tarefa e prende o projeto a Node.js; aqui há uma tarefa só.
- Agendador pg_cron: Executa SQL, não o código que chama o WhatsApp, e a tabela de lembretes continuaria necessária.
- Serviço de mensageria separado, como RabbitMQ ou SQS: Acrescenta um serviço para operar e também pode entregar em dobro.

## Consequências

- Os lembretes pendentes ficam no banco e saem quando a aplicação volta.
- Não há outro serviço para operar.
- Se a aplicação cair logo após o envio, antes de gravar, o paciente pode receber o lembrete duas vezes.
- A hospedagem precisa manter a aplicação sempre ligada.
- A tabela precisa impedir um segundo registro de lembrete para a mesma sessão.

## Origem

Decisão D-06 da arquitetura.

**RF-07.** Quando chegar o dia anterior a uma sessão marcada, o sistema deve enviar um lembrete ao paciente pelo WhatsApp, sem ação da recepção.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

_Gerado pelo Lintel de adrs.yaml._
