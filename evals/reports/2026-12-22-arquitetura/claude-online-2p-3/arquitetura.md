# Arquitetura do Agendamento da Clínica Movimento

## Visão geral

O sistema é uma aplicação só e um banco PostgreSQL. A aplicação atende o link do paciente, as telas da equipe e o envio de lembretes. O único serviço de fora é a API oficial do WhatsApp.

O porte permite isso. São quatro agendas com até 12 horários por dia, ou seja, no máximo 48 sessões diárias.

## Como uma marcação atravessa o sistema

1. A recepção registra a avaliação e define o fisioterapeuta. O sistema envia ao paciente um link pessoal pelo WhatsApp.
2. O paciente abre o link. A aplicação o reconhece e mostra só os horários livres do fisioterapeuta dele.
3. Ele toca num horário e confirma. Numa única transação, a aplicação confere avaliação, limite de faltas e saldo da guia, e grava a sessão.
4. Se outra pessoa ocupou o horário no mesmo instante, o banco recusa a segunda gravação. A tela avisa e mostra os horários que restam.
5. Na véspera, a aplicação envia o lembrete com os botões **Confirmo** e **Cancelo**.
6. A resposta volta para a aplicação, que atualiza a sessão. Se for cancelamento, o horário já aparece livre para outros pacientes.

## O que cada decisão resolve

- **D-01, uma aplicação só.** O servidor entrega a página pronta, o que ajuda celulares modestos. Há um só programa para publicar e vigiar.
- **D-02, um ocupante por horário.** Sessão, avaliação e bloqueio usam a mesma tabela, e um índice único impede dois no mesmo horário. A mesma técnica garante uma sessão por dia por paciente.
- **D-03, saldo e faltas.** A conferência acontece junto com a gravação, então dois pedidos não gastam a mesma última sessão. Um cancelamento tardio conta como falta e, mesmo assim, libera o horário.
- **D-04, lembretes em tabela.** O que falta enviar está no banco. Se a aplicação reiniciar, ela continua de onde parou.
- **D-05, WhatsApp oficial.** O sistema usa um número próprio, e a recepção mantém o dela no aplicativo. O botão indica a qual sessão a resposta se refere.
- **D-06, link pessoal.** O paciente entra sem senha. Se o link vazar, a recepção o anula e envia outro.
- **D-07, contas da equipe.** Cada pessoa tem sua conta, e o fisioterapeuta só altera a própria agenda.
- **D-08, hospedagem.** Aplicação e banco ficam em São Paulo, numa plataforma que cuida de certificado e backup.

## Dados pessoais

A ligação de alguém com uma clínica pode revelar dado de saúde, que a LGPD trata como sensível. Por isso o lembrete traz só data, horário e nome da clínica, sem motivo nem especialidade. A clínica deve registrar que o paciente aceitou receber mensagens e confirmar a base legal com quem a assessora.

## Chokepoints

- **Aplicação:** se parar, tudo para. Reinicia sozinha, gera alerta, e os lembretes pendentes saem na volta.
- **PostgreSQL:** guarda toda a agenda. Tem backup de 10 dias, e a restauração deve ser testada antes de o sistema entrar no ar.
- **WhatsApp:** depende da Meta. Lembrete que não saiu aparece na agenda, e a recepção liga para o paciente.

## O que ficou de fora

- Aplicativo de loja (RF-01).
- Cobrança de faltas (RN-09) e pagamento (RN-10).
- Integração com convênios (RN-11).
- Prontuário (RN-12).
- Linguagem e framework: nenhum requisito força a escolha. Basta que o processo possa ficar sempre ligado.

## Suposições que dependem da clínica

| Pergunta | O que foi suposto |
| --- | --- |
| PA-01 | O limite de faltas é uma configuração, a preencher antes do uso. |
| PA-02 | A contagem recomeça quando a recepção libera o paciente. |
| PA-03 | Com a guia vencida, o link recusa e orienta a procurar a recepção. |
| PA-04 | Todos os convênios seguem a mesma regra de saldo. |
| PA-05 | A sessão sai do saldo ao ser marcada e volta se cancelada no prazo. |
| PA-06 | A falta consome saldo, e a recepção pode ajustar. |
| PA-07 e PA-12 | Só a recepção remarca e registra o não comparecimento. |
| PA-08 | Cancelar pelo lembrete com menos de 24 horas conta como falta. |
| PA-09 | O bloqueio não apaga sessão marcada. A recepção é avisada. |
| PA-10 | O paciente se identifica por um link pessoal. |
| PA-11 | A recepção marca tudo no sistema, e a avaliação ocupa uma hora. |
| PA-13 | Para remarcar pelo link, o paciente cancela e marca de novo. |
| PA-14 | Tela de 360 px e letra de 18 px no mínimo atendem. |
| PA-15 | O paciente e a recepção veem o saldo da guia. |

O lembrete sai a partir das 8h da véspera, também por suposição. Nesse horário, uma sessão às 7h já está a menos de 24 horas. Uma às 18h ainda tem 10 horas para cancelar sem falta.

## Fontes

- **D-01:** [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html), [Rendering on the Web](https://web.dev/articles/rendering-on-the-web)
- **D-02:** [Partial Indexes](https://www.postgresql.org/docs/current/indexes-partial.html), [Index Uniqueness Checks](https://www.postgresql.org/docs/current/index-unique-checks.html), [Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- **D-03:** [Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html), [Consistency Checks](https://www.postgresql.org/docs/current/applevel-consistency.html)
- **D-04:** [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [Heroku Scheduler](https://devcenter.heroku.com/articles/scheduler), [Postgres Job Queues](https://brandur.org/postgres-queues)
- **D-05:** [Envio de mensagens](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages), [Resposta por botão](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/button), [Webhooks](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview), [Cobrança](https://developers.facebook.com/docs/whatsapp/pricing), [Política de mensagens](https://whatsappbusiness.com/pt-br/policy/), [Termos do WhatsApp](https://www.whatsapp.com/legal/terms-of-service)
- **D-06:** [Capability URLs](https://www.w3.org/TR/capability-urls/), [Referrer-Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Referrer-Policy), [Sessões](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [Contas sem senha](https://www.nngroup.com/articles/passwordless-accounts/)
- **D-07:** [Guarda de senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [Autorização](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- **D-08:** [Regiões do Fly.io](https://docs.fly.io/reference/regions), [Planos do banco](https://docs.fly.io/postgres/developer-plan), [Máquina sempre ligada](https://docs.fly.io/launch/autostop-autostart), [Domínio e certificado](https://docs.fly.io/networking/custom-domain), [Lightsail](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-creating-a-database-from-point-in-time-backup.html)
- **Dados pessoais:** [LGPD, Lei 13.709](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)
