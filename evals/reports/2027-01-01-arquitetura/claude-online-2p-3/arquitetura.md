# Arquitetura: Agendamento da Clínica Movimento

## Visão geral

O sistema é uma aplicação web e um banco PostgreSQL, hospedados em São Paulo. A única peça de fora é o WhatsApp, usado para os lembretes.

A mesma aplicação atende o paciente, a recepção e os fisioterapeutas. A tarefa de lembretes aparece separada no diagrama para mostrar o fluxo, mas roda dentro dela.

## Como um pedido atravessa o sistema

**Marcar uma sessão**

1. Na avaliação, a recepção define o fisioterapeuta e envia ao paciente o link dele.
2. O paciente abre o link no celular. A aplicação o reconhece e mostra só os horários livres desse fisioterapeuta.
3. Ele escolhe um horário e confirma. A aplicação confere avaliação, limite de faltas e saldo da guia.
4. O banco grava a sessão. Se outra pessoa ocupou o horário um instante antes, ele recusa, e o paciente vê o aviso e os outros horários.

**Lembrar e receber a resposta**

1. Na véspera, a tarefa busca as sessões de amanhã sem lembrete e envia a mensagem com data, horário e dois botões.
2. O paciente toca em "Confirmo" ou "Cancelo", ou digita a palavra.
3. A Meta avisa a aplicação, que confere a origem do aviso e atualiza a sessão.
4. No cancelamento, o horário volta a aparecer como livre, sem ação da recepção.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| D-01 | O banco aceita um só registro por fisioterapeuta e hora, e uma só sessão por paciente e dia. Cancelar libera o horário. |
| D-02 | Uma aplicação única entrega as telas e guarda as regras em um só lugar. |
| D-03 | A aplicação procura lembretes pendentes, então um reinício não faz perder o envio do dia. |
| D-04 | Os lembretes saem pela API oficial da Meta, de um número só para isso. |
| D-05 | O paciente entra por um link só dele, sem senha nem código. |
| D-06 | Aplicação e dados ficam em São Paulo, em serviços que o Google mantém. |
| D-07 | Cada pessoa da equipe tem conta própria, e o fisioterapeuta só bloqueia a própria agenda. |
| D-08 | Saldo da guia e faltas são contados a partir das sessões, porque as regras ainda estão em aberto. |

## Chokepoints

- **Aplicação:** se parar, ninguém marca nem vê a agenda. Precisa de alerta de queda e volta rápida à versão anterior. A agenda impressa do dia seguinte mantém a clínica atendendo.
- **PostgreSQL:** guarda tudo. Precisa de backup automático e de um teste de restauração antes de entrar no ar.

Se o WhatsApp parar, só os lembretes e as respostas param. A marcação pelo link continua.

## Suposições que dependem da clínica

- A avaliação ocupa uma hora, como a sessão.
- O fisioterapeuta não consegue bloquear um horário já marcado; ele resolve antes com a recepção (PA-09).
- Cancelar pelo lembrete com menos de 24 horas conta como falta (PA-08).
- A sessão marcada reserva vaga na guia, mas só sai do saldo mostrado depois de acontecer (PA-05).
- A falta não desconta do saldo sozinha (PA-06), e as faltas contam sem prazo (PA-02).
- O fisioterapeuta não remarca pacientes (PA-07), e a recepção registra as faltas (PA-12).

O limite de faltas (PA-01) é uma configuração e não trava o desenvolvimento.

## O que ficou de fora

- Aplicativo de loja (RF-01).
- Cobrança de falta e pagamento (RN-09, RN-10).
- Conexão com convênios (RN-11) e prontuário (RN-12).
- Fila dedicada, cache e serviços separados: nenhum requisito pede.
- Conversa livre no número de lembretes: outras mensagens recebem o contato da recepção.

## Fontes

- Banco: [índice parcial](https://www.postgresql.org/docs/current/indexes-partial.html), [unicidade com gravações simultâneas](https://www.postgresql.org/docs/current/index-unique-checks.html), [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html) e [travas](https://www.postgresql.org/docs/current/explicit-locking.html)
- Formato: [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html) e [Rendering on the Web](https://web.dev/articles/rendering-on-the-web)
- WhatsApp: [política](https://whatsappbusiness.com/pt-br/policy/), [preços](https://developers.facebook.com/docs/whatsapp/pricing) e [mesmo número no aplicativo e na API](https://developers.facebook.com/docs/whatsapp/embedded-signup/custom-flows/onboarding-business-app-users)
- Acesso: [links pessoais, W3C](https://www.w3.org/TR/capability-urls/), [sessões, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) e [senhas, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- Hospedagem e dados: [Cloud Run](https://docs.cloud.google.com/run/docs/locations), [Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/region-availability-overview) e [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)

As demais fontes estão em cada decisão, em `decisoes.yaml`.
