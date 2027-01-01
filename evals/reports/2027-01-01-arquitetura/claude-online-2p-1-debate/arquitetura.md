# Arquitetura: Agendamento da Clínica Movimento

## Visão geral

O sistema é uma aplicação web e um banco PostgreSQL, hospedados em São Paulo. A mesma aplicação atende o paciente, a recepção e os fisioterapeutas. Os lembretes passam por uma fila guardada no mesmo PostgreSQL, e uma tarefa dentro da aplicação os envia. O único serviço de fora é o WhatsApp.

## Como uma sessão atravessa o sistema

1. **Avaliação.** A recepção registra a avaliação e define o fisioterapeuta. Se houver convênio, digita a guia. O paciente autoriza as mensagens e recebe no WhatsApp um link só dele.
2. **Marcação.** O paciente toca no link e vê só os horários livres do seu fisioterapeuta. Ao confirmar, o site checa a guia, as faltas e o limite de uma sessão por dia. A sessão e o lembrete na fila são gravados juntos.
3. **Disputa.** Se outra pessoa ocupou o horário antes, o banco recusa a gravação. O paciente é avisado e vê os horários que restam.
4. **Lembrete.** No dia anterior, a tarefa retira o lembrete da fila e confere se a sessão continua marcada. Então envia a mensagem com data, horário e os botões Confirmo e Cancelo. Se o envio falha, ele volta à fila para nova tentativa.
5. **Resposta.** O WhatsApp repassa a resposta ao site, que confirma ou cancela a sessão. O cancelamento libera o horário na hora. Se o lembrete ainda não saiu, ele deixa a fila.
6. **Falta.** Cancelar com menos de 24 horas conta como falta. Quando o paciente não vem, a recepção registra.

## O que cada decisão resolve

- **D-01, uma aplicação com páginas do servidor.** As telas são listas e formulários. Há um só código para publicar, e o celular recebe a página pronta.
- **D-02, o banco recusa horário repetido.** Link, recepção e bloqueio passam pela mesma trava. Funciona porque toda sessão ocupa um bloco de uma hora.
- **D-03, link pessoal.** O paciente entra com um toque. O custo é que quem recebe o link encaminhado também entra, até a recepção cancelá-lo.
- **D-04, e-mail e senha para a equipe.** Há dois papéis, recepção e fisioterapeuta, conferidos no servidor a cada ação.
- **D-05, fila no PostgreSQL.** O lembrete é agendado junto com a sessão, e uma biblioteca cuida das tentativas. O custo é manter a biblioteca e reagendar os envios se a hora do lembrete mudar.
- **D-06, API oficial do WhatsApp.** O sistema usa um número próprio, e o da recepção continua como está. A Meta cobra por mensagem entregue e aprova o texto antes.
- **D-07, hospedagem gerenciada em São Paulo.** O provedor cuida do servidor e da recuperação do banco. Os dados dos pacientes ficam no Brasil.
- **D-08, saldo e faltas contados das sessões.** Não há total gravado para corrigir quando uma regra mudar.

## Pontos únicos de falha

- **Site.** Há uma só cópia. Se parar, param a marcação e os lembretes. Os pendentes saem quando ele voltar.
- **PostgreSQL.** Guarda toda a agenda e a fila. A restauração precisa ser testada antes de entrar no ar.
- **WhatsApp.** Se falhar, o lembrete atrasa ou não chega. A recepção vê a falha na tela, e a marcação pelo link continua.

## Suposições que dependem de resposta

| Pergunta | O que a proposta assume |
|---|---|
| PA-01, PA-02 | O limite de faltas é configurável e todas as faltas contam. |
| PA-05 | A tela desconta as usadas e mostra as marcadas à parte. As duas contam para aceitar nova marcação. |
| PA-06 | A recepção ajusta à mão a falta no convênio. |
| PA-08 | Cancelar pela resposta com menos de 24 horas conta como falta, e o lembrete avisa. |
| PA-09 | O bloqueio não cancela sessões marcadas; elas aparecem para a recepção resolver. |
| PA-10 | O paciente se identifica por um link pessoal. |
| PA-15 | A recepção e o próprio paciente veem o saldo. |

A hora de envio do lembrete também não foi dita. Ela fica como configuração.

## O que ficou de fora

- Aplicativo de loja (RF-01), pagamento (RN-10), cobrança de falta (RN-09), integração com convênio (RN-11) e prontuário (RN-12).
- Remarcação direta pelo paciente ou pelo fisioterapeuta, até a resposta da PA-07 e da PA-13. Hoje o caminho é cancelar e marcar de novo.
- A linguagem de programação, que depende de quem vai desenvolver. Ela define a biblioteca de fila: pg-boss em Node, Procrastinate em Python ou River em Go, por exemplo.

## Antes de contratar

- Conferir no painel da AWS se o PostgreSQL gerenciado do Lightsail está disponível em São Paulo. A documentação lida lista a região, mas não confirma o banco nela.
- Conferir na tabela da Meta o preço do lembrete em reais.
- Validar com o jurídico o tratamento dos dados pela LGPD, inclusive o envio de mensagens pela Meta.

## Fontes

- Aplicação: [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html), [Rendering on the Web](https://web.dev/articles/rendering-on-the-web)
- Banco: [índices parciais](https://www.postgresql.org/docs/current/indexes-partial.html), [intervalos](https://www.postgresql.org/docs/current/rangetypes.html), [travas](https://www.postgresql.org/docs/current/explicit-locking.html), [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [funções de soma](https://www.postgresql.org/docs/current/functions-aggregate.html), [gatilhos](https://www.postgresql.org/docs/current/plpgsql-trigger.html), [recuperação](https://www.postgresql.org/docs/current/continuous-archiving.html), [saldos na Modern Treasury](https://moderntreasury.com/journal/behind-the-scenes-how-we-built-ledgers-for-high-throughput)
- Fila: [pg-boss](https://raw.githubusercontent.com/timgit/pg-boss/master/docs/api/jobs.md), [River](https://riverqueue.com/docs/transactional-enqueueing), [Procrastinate](https://procrastinate.readthedocs.io/en/stable/howto/production/retry_stalled_jobs.html), [filas no Postgres, Brandur](https://brandur.org/postgres-queues), [atraso no Amazon SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-delay-queues.html), [transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)
- Agendadores: [pg_cron](https://github.com/citusdata/pg_cron), [cron da Vercel](https://vercel.com/docs/cron-jobs/manage-cron-jobs)
- Acesso: [links secretos, W3C](https://www.w3.org/TR/capability-urls/), [autenticação acessível, W3C](https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html), [sessões, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [senhas, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [autorização, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [OpenID Connect, Google](https://developers.google.com/identity/openid-connect/openid-connect)
- WhatsApp: [preços](https://developers.facebook.com/docs/whatsapp/pricing), [política](https://whatsappbusiness.com/pt-br/policy/), [resposta por botão](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/button), [uso conjunto do número](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users), [envio automático não autorizado](https://faq.whatsapp.com/5957850900902049/?locale=pt_BR), [preços da Twilio](https://www.twilio.com/en-us/whatsapp/pricing)
- Hospedagem: [regiões do Lightsail](https://docs.aws.amazon.com/lightsail/latest/userguide/understanding-regions-and-availability-zones-in-amazon-lightsail.html), [contêineres](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-container-services.html), [recuperação do banco](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-creating-a-database-from-point-in-time-backup.html), [preços](https://aws.amazon.com/lightsail/pricing/), [regiões da Render](https://render.com/docs/regions), [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)
