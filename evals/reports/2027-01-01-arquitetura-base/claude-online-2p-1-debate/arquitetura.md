# Arquitetura: Agendamento da Clínica Movimento

## Visão geral

Uma aplicação web, um PostgreSQL e o WhatsApp oficial atendem todos os requisitos. A aplicação entrega as telas do paciente e o painel da equipe. O trabalho em segundo plano passa por uma fila guardada no próprio PostgreSQL. A rotina de lembretes e o executor da fila rodam no mesmo processo da aplicação. O diagrama separa as partes em caixas, mas são só um serviço e um banco para hospedar.

## Como um pedido atravessa o sistema

**Entrada.** Na avaliação, a recepção define o fisioterapeuta e manda o link pessoal pelo sistema. O paciente abre o link, toca em "Continuar" e vê só os horários livres daquele fisioterapeuta.

**Marcação.** O paciente escolhe um horário. Em uma única transação, a aplicação:

1. trava a linha do fisioterapeuta e a do paciente;
2. confere bloqueios, horário da clínica, faltas e saldo da guia;
3. grava a sessão.

Se outra pessoa gravou antes, o banco recusa e a tela pede outro horário.

**Lembrete.** No dia anterior, a rotina grava o envio e a tarefa na mesma transação: ou ficam os dois, ou nenhum. O executor tira a tarefa da fila e manda a mensagem com os botões "Confirmo" e "Cancelo". Se o WhatsApp recusar, ele tenta de novo mais tarde, até o horário da sessão.

**Resposta.** A Meta devolve a resposta por webhook, uma chamada HTTP que ela faz ao nosso endereço. A aplicação confere a assinatura, põe a resposta na fila e responde à Meta. O executor acha a sessão pelo lembrete original e muda a situação dela.

**Cancelamento.** Pelo link, o horário fica livre na hora. Pela resposta ao lembrete, fica livre quando a tarefa roda. Com menos de 24 horas, também conta como falta. No lembrete, vale a hora em que o paciente respondeu, mesmo que a fila atrase.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| **D-01** Aplicação única, HTML no servidor | Abre no navegador do celular, com um só projeto para manter. |
| **D-02** O PostgreSQL impede duplicidade | Dois pacientes não ficam com o mesmo horário, e cancelar libera a vaga. |
| **D-03** Faltas e saldo calculados | As regras em aberto podem mudar sem corrigir totais gravados. |
| **D-04** Fila no PostgreSQL, com pg-boss | Repete falhas de lembretes, links e respostas, sem prender a tela. |
| **D-05** API oficial do WhatsApp, número próprio | Envia e recebe respostas sem risco de banimento por aplicativo não oficial. |
| **D-06** Link pessoal | O paciente entra sem senha nem código. |
| **D-07** Usuário e senha para a equipe | Cada fisioterapeuta bloqueia só a própria agenda. |
| **D-08** Render, em Frankfurt | Backup, HTTPS e processo sempre ligado sem cuidar de servidor. |

## Chokepoints

- **Aplicação:** se parar, a marcação para e as tarefas esperam na fila. Há reinício automático e alerta de queda. A Meta reenvia respostas não recebidas por até 7 dias.
- **PostgreSQL:** guarda os dados e a fila; se parar, tudo para. O plano pago permite voltar a um ponto no tempo: 3 ou 7 dias, conforme o plano. A restauração precisa ser testada.
- **WhatsApp:** se falhar, não saem lembretes nem links novos. O painel lista os não entregues para a recepção ligar.

## Custos conhecidos

- **Render:** a partir de US$ 7 por mês pelo serviço web e US$ 6 pelo PostgreSQL, mais US$ 0,30 por GB. São os menores planos pagos; não testamos se bastam.
- **WhatsApp:** a Meta cita cerca de US$ 0,0068 por mensagem do tipo lembrete no Brasil. Não conferimos a tabela oficial em reais.

Não há orçamento nos requisitos para comparar.

## O que ficou de fora

- Aplicativo de loja, pagamento, cobrança de falta, prontuário e integração com convênios, como a clínica pediu (RF-01, RN-09 a RN-12).
- Serviço de filas à parte, cache e processo separado para o executor. Nenhum requisito pede.
- Remarcação direta pelo link (PA-13) e segundo fator no login da equipe.

## Suposições que a clínica precisa confirmar

- Cancelar pelo lembrete com menos de 24 horas conta como falta, e a mensagem avisa disso (PA-08).
- O link pessoal vale durante o tratamento, e a recepção pode cancelá-lo (PA-10).
- Sessão marcada reserva uma sessão da guia; a falta no convênio é ajustada à mão (PA-05, PA-06).
- Bloqueio sobre sessão já marcada é recusado até a recepção resolver (PA-09).
- A clínica aceita dados guardados na União Europeia e um número de WhatsApp só para o sistema.

Falta também uma decisão técnica nossa: a fila supõe a aplicação em Node.js (D-04).

As demais suposições estão no `motivo` de cada decisão.

## Fontes

- **Aplicação:** [web.dev, renderização](https://web.dev/articles/rendering-on-the-web), [Fowler, Monolith First](https://martinfowler.com/bliki/MonolithFirst.html), [Fowler, Microservice Premium](https://martinfowler.com/bliki/MicroservicePremium.html)
- **Banco:** [índices parciais](https://www.postgresql.org/docs/current/indexes-partial.html), [verificação de unicidade](https://www.postgresql.org/docs/current/index-unique-checks.html), [isolamento](https://www.postgresql.org/docs/current/transaction-iso.html), [travas](https://www.postgresql.org/docs/current/explicit-locking.html)
- **Fila:** [pg-boss, tarefas](https://pgboss.io/api/jobs), [pg-boss, filas](https://pgboss.io/api/queues), [pg-boss, requisitos](https://github.com/timgit/pg-boss), [AWS, transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html), [SQS, entrega](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues-at-least-once-delivery.html)
- **WhatsApp:** [política](https://whatsappbusiness.com/pt-br/policy/), [webhooks](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview), [preços](https://developers.facebook.com/docs/whatsapp/pricing), [contas banidas](https://faq.whatsapp.com/1217634902127718)
- **Acesso:** [W3C, Capability URLs](https://www.w3.org/TR/capability-urls/), [prévias de link](https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews/), [OWASP, senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [OWASP, sessões](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- **Hospedagem:** [Render, regiões](https://render.com/docs/regions), [Render, backups](https://render.com/docs/postgresql-backups), [Render, deploys](https://render.com/docs/deploys), [Render, preços](https://render.com/pricing), [ANPD, transferência internacional](https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados)
