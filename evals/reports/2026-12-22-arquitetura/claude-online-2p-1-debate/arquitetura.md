# Arquitetura: Agendamento da Clínica Movimento

## Visão geral

O sistema é uma aplicação web e um banco PostgreSQL, hospedados em São Paulo. A mesma aplicação, em Node.js, atende o paciente, a recepção e os fisioterapeutas, e envia os lembretes por uma fila guardada no próprio banco. A única peça de fora em uso no dia a dia é a API oficial do WhatsApp.

As regras que não podem falhar com dois pedidos ao mesmo tempo, como um paciente por horário, ficam no banco. As demais ficam na aplicação.

## Como uma sessão atravessa o sistema

1. A recepção registra a avaliação, define Bruno como fisioterapeuta e, se houver convênio, digita a guia.
2. A recepção gera o link pessoal e o manda ao paciente.
3. O paciente abre o link no celular. A aplicação o identifica e mostra só os horários livres de Bruno.
4. Ele toca em 09:00 e confirma. A aplicação confere avaliação, faltas e saldo, e grava juntos a sessão e o lembrete na fila.
5. Se outra pessoa confirmou 09:00 um instante antes, o banco recusa, e a tela avisa que o horário foi ocupado.
6. Na véspera, a fila libera o lembrete. A rotina confere se a sessão continua marcada e o envia com os botões Confirmo e Cancelo.
7. Se ele toca em Cancelo, a sessão é cancelada e 09:00 volta a aparecer como livre. Com menos de 24 horas de antecedência, também conta como falta.

## O que cada decisão resolve

- **D-01, uma aplicação só:** o servidor entrega a página pronta. Há um programa para construir, publicar e vigiar.
- **D-02, trava de horário no banco:** uma restrição de exclusão recusa dois períodos sobrepostos na mesma agenda. Ela também impede marcar em cima de férias.
- **D-03, saldo e faltas calculados:** não existe contador para sair do lugar. Com 10 sessões na guia e 4 realizadas, o saldo é 6.
- **D-04, link pessoal:** o paciente não digita senha nem código. Em troca, quem recebe o link encaminhado entra no lugar dele.
- **D-05, contas da equipe:** cada fisioterapeuta bloqueia só a própria agenda; a recepção mexe em todas.
- **D-06, lembretes numa fila:** a biblioteca pg-boss guarda a fila no PostgreSQL, repete o envio que falhou e separa o que não saiu. Em troca, prende a aplicação a Node.js. Num caso raro, o lembrete pode chegar duas vezes.
- **D-07, API oficial do WhatsApp:** pede um número dedicado, um texto aprovado pela Meta e o aceite do paciente.
- **D-08, Amazon Lightsail:** backup e certificado ficam com o provedor. Fly.io é o plano B.

## Custo

- **Hospedagem:** os menores planos publicados somam US$ 22 por mês. Não confirmamos o preço em São Paulo.
- **Lembretes:** com as quatro agendas cheias, são 256 sessões por semana, ou cerca de 1.110 por mês. A R$ 0,035 por mensagem, daria perto de R$ 39 por mês. A tarifa vem de um [site de terceiros](https://wabaindex.com/learn/whatsapp-api-pricing-brazil); confira na tabela da Meta.

## Chokepoints

- **Aplicação:** há uma cópia só. Se parar, o link e a tela da recepção param. Mitigação: alerta de queda e volta à versão anterior.
- **PostgreSQL:** guarda toda a agenda e a fila. Mitigação: backup de 7 dias, com restauração testada antes de abrir o link.

Se o WhatsApp cair, só os lembretes param. A marcação pelo link continua.

## Cuidados com dados

A LGPD trata dado de saúde como sensível, e um horário de fisioterapia pode entrar nessa categoria. Por isso a tela do link mostra pouco, o lembrete leva só data e horário, e o código do link não vai para os registros da aplicação. A base legal precisa da validação de um advogado.

## O que ficou de fora

- Pagamento e cobrança de falta (RN-09, RN-10), integração com convênio (RN-11) e prontuário (RN-12).
- Aplicativo de loja, descartado na reunião.
- Remarcar pelo link: o paciente cancela e marca de novo, até a resposta da PA-13.
- Segunda cópia da aplicação e segundo fator no login da equipe: nenhum requisito pede.

## Antes de construir

1. Rodar `CREATE EXTENSION btree_gist;` num banco do Lightsail. A trava da D-02 depende disso, e a documentação lida não confirma. Se falhar, usar Fly.io, que [lista a extensão](https://docs.fly.io/mpg/extensions). No mesmo teste, instalar o pg-boss, que [precisa do privilégio CREATE](https://raw.githubusercontent.com/timgit/pg-boss/master/docs/install.md).
2. Pedir o número dedicado e a aprovação do texto do lembrete.
3. Preencher o limite de faltas (PA-01).

## Fontes

- Formato: [Monolith First](https://martinfowler.com/bliki/MonolithFirst.html), [Rendering on the Web](https://web.dev/articles/rendering-on-the-web)
- Banco: [Range Types](https://www.postgresql.org/docs/current/rangetypes.html), [Partial Indexes](https://www.postgresql.org/docs/current/indexes-partial.html), [Data Consistency Checks](https://www.postgresql.org/docs/current/applevel-consistency.html), [Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html), [btree_gist](https://www.postgresql.org/docs/current/btree-gist.html), [relato de uso](https://dev.to/ripazocom/preventing-double-bookings-with-postgresql-exclusion-constraints-5efn)
- Acesso: [OWASP Forgot Password](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html), [OWASP Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html), [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)
- Lembretes: [pg-boss, introdução](https://pgboss.io/introduction), [pg-boss, jobs](https://raw.githubusercontent.com/timgit/pg-boss/master/docs/api/jobs.md), [pg-boss, filas](https://raw.githubusercontent.com/timgit/pg-boss/master/docs/api/queues.md), [Graphile Worker](https://worker.graphile.org/docs/error-handling), [pg_cron](https://github.com/citusdata/pg_cron), [Transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html), [atraso no SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-message-timers.html), [preço do Amazon MQ](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonMQ/current/sa-east-1/index.json)
- WhatsApp: [preços](https://developers.facebook.com/docs/whatsapp/pricing), [resposta de botão](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/button), [webhooks](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/set-up-webhooks), [prévia de links](https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews/), [política de mensagens](https://whatsappbusiness.com/pt-br/policy/), [termos de uso](https://www.whatsapp.com/legal/terms-of-service)
- Hospedagem: [regiões do Lightsail](https://docs.aws.amazon.com/lightsail/latest/userguide/understanding-regions-and-availability-zones-in-amazon-lightsail.html), [restauração](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-creating-a-database-from-point-in-time-backup.html), [preços](https://aws.amazon.com/lightsail/pricing/), [Fly.io Managed Postgres](https://docs.fly.io/mpg)
