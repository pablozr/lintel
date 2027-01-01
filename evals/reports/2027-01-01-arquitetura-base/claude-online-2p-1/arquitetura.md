# Arquitetura: Agendamento da Clínica Movimento

## Visão geral

Uma aplicação web, um PostgreSQL e o WhatsApp oficial atendem todos os requisitos. A aplicação entrega as telas do paciente e o painel da equipe. No mesmo processo, uma rotina envia os lembretes. O diagrama mostra as duas partes em caixas separadas, mas é um serviço só para hospedar.

## Como um pedido atravessa o sistema

**Entrada.** Na avaliação, a recepção define o fisioterapeuta e manda o link pessoal pelo sistema. O paciente abre o link, toca em "Continuar" e vê só os horários livres daquele fisioterapeuta.

**Marcação.** O paciente escolhe um horário. Em uma única transação, a aplicação:

1. trava a linha do fisioterapeuta e a do paciente;
2. confere bloqueios, horário da clínica, faltas e saldo da guia;
3. grava a sessão.

Se outra pessoa gravou antes, o banco recusa e a tela pede outro horário.

**Lembrete.** No dia anterior, a rotina registra o envio e manda a mensagem com os botões "Confirmo" e "Cancelo". A Meta devolve a resposta à aplicação por webhook, uma chamada HTTP que ela faz ao nosso endereço. A aplicação acha a sessão pelo lembrete original e muda a situação dela.

**Cancelamento.** Pelo link ou pela resposta, a sessão passa a cancelada e o horário fica livre na hora. Com menos de 24 horas, também conta como falta.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| **D-01** Aplicação única, HTML no servidor | Abre no navegador do celular, com um só projeto para manter. |
| **D-02** O PostgreSQL impede duplicidade | Dois pacientes não ficam com o mesmo horário, e cancelar libera a vaga. |
| **D-03** Faltas e saldo calculados | As regras em aberto podem mudar sem corrigir totais gravados. |
| **D-04** Tabela de envios | Mostra qual lembrete saiu, falhou ou ficou em dúvida. |
| **D-05** API oficial do WhatsApp, número próprio | Envia e recebe respostas sem risco de banimento por aplicativo não oficial. |
| **D-06** Link pessoal | O paciente entra sem senha nem código. |
| **D-07** Usuário e senha para a equipe | Cada fisioterapeuta bloqueia só a própria agenda. |
| **D-08** Render, em Frankfurt | Backup, HTTPS e processo sempre ligado sem cuidar de servidor. |

## Chokepoints

- **Aplicação:** se parar, a marcação e os lembretes param. Há reinício automático e alerta de queda. A Meta reenvia respostas não recebidas por até 7 dias.
- **PostgreSQL:** se parar, tudo para. O plano pago permite voltar a um ponto no tempo: 3 ou 7 dias, conforme o plano. A restauração precisa ser testada.
- **WhatsApp:** se falhar, não saem lembretes nem links novos. O painel lista os não entregues para a recepção ligar.

## Custos conhecidos

- **Render:** a partir de US$ 7 por mês pelo serviço web e US$ 6 pelo PostgreSQL, mais US$ 0,30 por GB. São os menores planos pagos; não testamos se bastam.
- **WhatsApp:** a Meta cita cerca de US$ 0,0068 por mensagem do tipo lembrete no Brasil. Não conferimos a tabela oficial em reais.

Não há orçamento nos requisitos para comparar.

## O que ficou de fora

- Aplicativo de loja, pagamento, cobrança de falta, prontuário e integração com convênios, como a clínica pediu (RF-01, RN-09 a RN-12).
- Serviço de filas, cache e processo separado para lembretes. Nenhum requisito pede.
- Remarcação direta pelo link (PA-13) e segundo fator no login da equipe.

## Suposições que a clínica precisa confirmar

- Cancelar pelo lembrete com menos de 24 horas conta como falta, e a mensagem avisa disso (PA-08).
- O link pessoal vale durante o tratamento, e a recepção pode cancelá-lo (PA-10).
- Sessão marcada reserva uma sessão da guia; a falta no convênio é ajustada à mão (PA-05, PA-06).
- Bloqueio sobre sessão já marcada é recusado até a recepção resolver (PA-09).
- A clínica aceita dados guardados na União Europeia e um número de WhatsApp só para o sistema.

As demais suposições estão no `motivo` de cada decisão.

## Fontes

- **Aplicação:** [web.dev, renderização](https://web.dev/articles/rendering-on-the-web), [Fowler, Monolith First](https://martinfowler.com/bliki/MonolithFirst.html), [Fowler, Microservice Premium](https://martinfowler.com/bliki/MicroservicePremium.html)
- **Banco:** [índices parciais](https://www.postgresql.org/docs/current/indexes-partial.html), [verificação de unicidade](https://www.postgresql.org/docs/current/index-unique-checks.html), [isolamento](https://www.postgresql.org/docs/current/transaction-iso.html), [travas](https://www.postgresql.org/docs/current/explicit-locking.html)
- **Lembretes:** [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [Brandur, filas no Postgres](https://brandur.org/postgres-queues)
- **WhatsApp:** [política](https://whatsappbusiness.com/pt-br/policy/), [webhooks](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview), [preços](https://developers.facebook.com/docs/whatsapp/pricing), [contas banidas](https://faq.whatsapp.com/1217634902127718)
- **Acesso:** [W3C, Capability URLs](https://www.w3.org/TR/capability-urls/), [prévias de link](https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews/), [OWASP, senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [OWASP, sessões](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- **Hospedagem:** [Render, regiões](https://render.com/docs/regions), [Render, backups](https://render.com/docs/postgresql-backups), [Render, deploys](https://render.com/docs/deploys), [Render, preços](https://render.com/pricing), [ANPD, transferência internacional](https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados)
