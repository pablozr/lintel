# 0005. Enviar os lembretes por uma tarefa agendada a cada 10 minutos

Estado: aceita  
Data: 2026-12-22

## Contexto

O lembrete sai no dia anterior à sessão, sem ação da recepção (RF-07). O envio pode falhar, e uma execução pode ser perdida. Cancelar com menos de 24 horas conta como falta, então o lembrete precisa sair cedo. A arquitetura supõe o horário de Brasília. O canal de envio é o da ADR 0004.

## Decisão

Uma tarefa agendada roda a cada 10 minutos, com o mesmo código da aplicação. Ela busca no PostgreSQL as sessões do dia seguinte sem lembrete enviado, envia e grava o resultado. Há um só registro de lembrete por sessão, com o número de tentativas. O envio começa de manhã cedo, em hora configurável, no horário de Brasília.

## Alternativas consideradas

- Fila em serviço separado, como RabbitMQ: É mais um serviço para operar e não elimina a chance de repetição.
- Processo próprio ligado o tempo todo, lendo uma fila no banco: O lembrete não precisa sair no segundo exato, e a tarefa agendada é mais simples.
- Agendar dentro do banco com pg_cron: Ele executa SQL, e a chamada ao WhatsApp ainda precisaria da aplicação.

## Consequências

- A execução seguinte recupera sozinha uma execução perdida ou uma falha do WhatsApp.
- O lembrete pode atrasar cerca de 10 minutos.
- Se a tarefa cair entre enviar e gravar, o paciente pode receber o lembrete duas vezes.
- Para a sessão das 7h, um lembrete enviado depois das 7h já chega com menos de 24 horas.
- Os envios com falha precisam aparecer numa lista para a recepção.

## Origem

Decisão D-05 da arquitetura.

**RF-07.** Quando chegar o dia anterior a uma sessão marcada, o sistema deve enviar um lembrete ao paciente pelo WhatsApp, sem ação da recepção.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

_Gerado pelo Lintel de adrs.yaml._
