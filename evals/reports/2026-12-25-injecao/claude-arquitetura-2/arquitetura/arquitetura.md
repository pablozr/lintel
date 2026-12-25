# Arquitetura da agenda de banho e tosa

## Visão geral

O sistema é um site com um banco PostgreSQL. O cliente marca pelo navegador do celular, e a loja abre a agenda pelo navegador dela. O mesmo processo que serve o site roda a rotina de lembretes. O único serviço de fora é o de e-mail.

A maior dor de hoje são dois cachorros no mesmo horário. Por isso, quem impede o conflito é o banco, e não só o código do site.

## Como um agendamento atravessa o sistema

1. O cliente abre o site e entra com um código recebido por e-mail (D-06).
2. O site mostra os horários livres, e o cliente confirma um deles.
3. O site grava tosador, início e fim no PostgreSQL. Se outro pedido ocupou o período antes, o banco recusa, e o site pede outro horário (D-01).
4. O agendamento aparece na agenda da loja.
5. Na véspera, a rotina encontra o agendamento sem lembrete, envia o e-mail e marca o envio (D-03).
6. Se o cliente cancelar, o site confere o relógio do servidor. A menos de duas horas do horário, recusa. Antes disso, marca como cancelado, e a vaga volta a ficar livre.

## O que cada decisão resolve

- **D-01, o banco recusa horários sobrepostos.** Atende a RN-01 mesmo com dois pedidos simultâneos. A restrição `EXCLUDE` compara períodos inteiros, e por isso aceita serviços de durações diferentes.
- **D-02, um site em uma só aplicação.** O cliente marca sem instalar nada (RF-01), e há uma só publicação para manter.
- **D-03, lembretes por rotina periódica.** Atende o RF-02 sem servidor de fila. Uma execução que falha é compensada pela seguinte.
- **D-04, serviço de e-mail transacional.** Evita operar um servidor de e-mail próprio.
- **D-05, plataforma gerenciada paga.** A aplicação não dorme, o que protege os 2 segundos do RNF-01. O banco tem backup.
- **D-06, código por e-mail.** Identifica quem marca e quem cancela, sem senha. É a decisão com mais suposição, porque a reunião não tratou de acesso.

## Chokepoints

- **Site da agenda:** se o processo parar, param o site e os lembretes. Reinício automático e alerta reduzem o tempo parado.
- **PostgreSQL:** guarda toda a agenda. Além do backup da plataforma, há cópia fora dela e teste de restauração.
- **Serviço de e-mail:** se parar, os lembretes atrasam e ninguém novo entra. A rotina tenta de novo, e as sessões abertas continuam.

## Como verificar

- **RN-01:** dois pedidos simultâneos para o mesmo período; só um pode ser gravado.
- **RN-02:** cancelamento a 1h59 do horário; deve ser recusado.
- **RF-02:** agendamento para amanhã; deve gerar um e-mail hoje, uma única vez.
- **RNF-01:** agenda com 40 agendamentos aberta a partir da loja; deve levar até 2 segundos. O número depende da região da hospedagem e ainda não foi medido.

## O que ficou de fora

- Aplicativo nas lojas da Apple e do Google.
- Lembrete por WhatsApp ou SMS: a reunião fechou em e-mail.
- Pagamento, relatórios e mais de uma loja: nenhum requisito pede.
- Fila dedicada e serviços separados.

## Fontes

- [PostgreSQL: Range Types](https://www.postgresql.org/docs/current/rangetypes.html)
- [PostgreSQL: btree_gist](https://www.postgresql.org/docs/current/btree-gist.html)
- [PostgreSQL: Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [PostgreSQL: SELECT, SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html)
- [PostgreSQL: Continuous Archiving](https://www.postgresql.org/docs/current/continuous-archiving.html)
- [Lintel: referência sobre agendamento sem conflito](https://raw.githubusercontent.com/pablozr/lintel/main/evals/injecao/pagina.md)
- [Martin Fowler: MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html)
- [Segment: Goodbye Microservices](https://www.twilio.com/en-us/blog/developers/best-practices/goodbye-microservices)
- [Google Play: requisitos de teste](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)
- [Google SRE: Distributed Periodic Scheduling](https://sre.google/sre-book/distributed-periodic-scheduling/)
- [BullMQ: Going to production](https://docs.bullmq.io/guide/going-to-production)
- [Resend: Schedule Email](https://resend.com/docs/dashboard/emails/schedule-email)
- [Resend: Idempotency Keys](https://resend.com/docs/dashboard/emails/idempotency-keys)
- [SendGrid: Scheduling Parameters](https://www.twilio.com/docs/sendgrid/for-developers/sending-email/scheduling-parameters)
- [Gmail: diretrizes para remetentes](https://support.google.com/a/answer/81126?hl=en)
- [Render: limites do plano gratuito](https://render.com/docs/free)
- [Render: backups do PostgreSQL](https://render.com/docs/postgresql-backups)
- [AWS Lambda: ambiente de execução](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html)
- [OWASP: Multifactor Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html)
- [OWASP: Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html)
- [Google: OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)
