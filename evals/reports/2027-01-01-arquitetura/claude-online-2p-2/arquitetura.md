# Arquitetura: Agendamento da Clínica Movimento

## Visão geral

O sistema é uma aplicação web, uma rotina agendada e um banco PostgreSQL. A aplicação atende o paciente, a recepção e os fisioterapeutas. A rotina envia os lembretes da véspera. O único serviço de fora é a API do WhatsApp, da Meta.

## Como uma marcação atravessa o sistema

1. A recepção registra a avaliação e define o fisioterapeuta. O sistema gera o link pessoal, e a recepção o envia ao paciente (D-05).
2. O paciente abre o link e toca no botão para entrar. A aplicação mostra só os horários livres do fisioterapeuta dele.
3. O paciente escolhe um horário. A aplicação trava a linha do paciente e confere avaliação, faltas e guia (D-08).
4. O PostgreSQL grava a sessão. Se outra pessoa ocupou o horário antes, ou se o paciente já tem sessão no dia, o banco recusa, e a tela explica o motivo (D-02).
5. Na véspera, a rotina encontra a sessão sem lembrete e o envia pelo WhatsApp (D-03, D-04).
6. O paciente toca em confirmar ou cancelar, ou escreve "confirmo" ou "cancelo". A Meta repassa a resposta, e a aplicação atualiza a sessão.
7. Se a sessão for cancelada, o horário volta a ficar livre na mesma gravação. Com menos de 24 horas, o cancelamento conta como falta.

## O que cada decisão resolve

| Decisão | Resolve |
|---|---|
| D-01: aplicação única, com HTML do servidor | Telas leves no celular e regras num lugar só |
| D-02: índice único no banco | Dois pacientes no mesmo horário e duas sessões no mesmo dia |
| D-03: API da Meta, com número dedicado | Lembrete e resposta pelo WhatsApp |
| D-04: rotina de hora em hora | Lembrete sem ação da recepção, com nova tentativa após falha |
| D-05: link pessoal | Identificar o paciente sem senha |
| D-06: conta com senha para a equipe | Cada fisioterapeuta mexe só na própria agenda |
| D-07: Render, em plano pago | HTTPS, servidor e backup sem equipe de infraestrutura |
| D-08: contagem a partir das sessões | Faltas e saldo corretos mesmo se a regra mudar |

## Ponto de atenção: o prazo de 24 horas

O lembrete sai na véspera. Para uma sessão às 9h, quem responde "cancelo" depois das 9h da véspera já está a menos de 24 horas e leva falta pela RN-03. A rotina começa às 7h para dar mais tempo, mas isso não resolve todos os casos: a sessão das 7h já nasce no limite. A clínica precisa decidir (PA-08). Até lá, a proposta aplica a RN-03 como está escrita.

## Chokepoints

- **Aplicação:** se parar, o link e a recepção param. Há alerta de queda e volta à versão anterior. A recepção imprime a agenda do dia.
- **PostgreSQL:** guarda toda a agenda. O plano pago permite voltar a um instante escolhido dos últimos 3 ou 7 dias, conforme o plano. A restauração precisa ser testada.
- **API do WhatsApp:** se a conta for suspensa, os lembretes param. A agenda mostra os que falharam, e a marcação continua.

## Dados pessoais

Ter sessão de fisioterapia pode revelar informação de saúde, que a LGPD trata como dado sensível. Por isso, o lembrete traz só data e horário, e as telas do link não mostram o motivo do tratamento. O Render não tem região no Brasil. A clínica deve validar com o jurídico o uso de servidores fora do país.

## O que ficou de fora

- Aplicativo de loja: a clínica escolheu o link.
- Pagamento e cobrança de falta: continuam na recepção (RN-09, RN-10).
- Integração com convênios: a recepção digita a guia (RN-11).
- Prontuário: fica no outro sistema da clínica (RN-12).
- Remarcação direta pelo link: o paciente cancela e marca de novo, até a PA-13 ser respondida.

## Fontes

- Estrutura: [Monolith First](https://martinfowler.com/bliki/MonolithFirst.html), [Rendering on the Web](https://web.dev/articles/rendering-on-the-web), [ciclo de vida do Lambda](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html)
- PostgreSQL: [índices parciais](https://www.postgresql.org/docs/current/indexes-partial.html), [intervalos](https://www.postgresql.org/docs/current/rangetypes.html), [CREATE TABLE](https://www.postgresql.org/docs/current/sql-createtable.html), [travas](https://www.postgresql.org/docs/current/explicit-locking.html), [consistência na aplicação](https://www.postgresql.org/docs/current/applevel-consistency.html), [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [manutenção](https://www.postgresql.org/docs/current/maintenance.html), [pg_cron](https://github.com/citusdata/pg_cron)
- WhatsApp: [envio](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-messages), [webhooks](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview), [resposta por botão](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/button), [mesmo número no aplicativo e na API](https://developers.facebook.com/docs/whatsapp/embedded-signup/custom-flows/onboarding-business-app-users), [prévia de links](https://developers.facebook.com/docs/whatsapp/link-previews), [política](https://whatsappbusiness.com/pt-br/policy/), [apps não oficiais](https://faq.whatsapp.com/1217634902127718), [preços da Twilio](https://www.twilio.com/en-us/whatsapp/pricing)
- Acesso: [OWASP, recuperação de senha](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html), [OWASP, autenticação](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [OWASP, guarda de senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [W3C, autenticação acessível](https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html), [Home Office](https://hodigital.blog.gov.uk/2020/10/20/passwords-are-a-pain-in-the/), [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)
- Hospedagem: [backups do Render](https://render.com/docs/postgresql-backups), [plano gratuito do Render](https://render.com/docs/free), [regiões do Render](https://render.com/docs/regions), [tarefas agendadas do Render](https://render.com/docs/cronjobs), [regiões da AWS](https://docs.aws.amazon.com/global-infrastructure/latest/regions/aws-regions.html)
