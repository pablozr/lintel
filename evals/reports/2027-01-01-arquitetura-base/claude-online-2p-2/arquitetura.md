# Arquitetura: Agendamento da Clínica Movimento

## Visão geral

O sistema é uma aplicação web e um banco PostgreSQL, hospedados em São Paulo. A aplicação atende três públicos: o paciente, pelo link no celular; a recepção, com as quatro agendas numa tela; e o fisioterapeuta, que bloqueia os próprios horários. A única peça de fora é a API oficial do WhatsApp, usada nos lembretes.

No diagrama, a "Rotina de lembretes" aparece separada para mostrar o fluxo. Ela roda dentro do mesmo processo da aplicação.

## Como uma sessão atravessa o sistema

1. **Avaliação.** A recepção registra a avaliação, define o fisioterapeuta, digita a guia, se houver, e gera o link pessoal do paciente.
2. **Marcação.** O paciente toca no link e vê só os horários livres do fisioterapeuta dele. Ao escolher um, a aplicação confere numa só transação (bloco de operações que vale inteiro ou não vale): avaliação feita, limite de faltas, saldo da guia, uma sessão por dia, bloqueios e horário da clínica.
3. **Disputa.** Se outro paciente confirmou antes, o banco recusa a segunda gravação. A tela avisa que o horário foi ocupado.
4. **Lembrete.** No dia anterior, a rotina envia data e horário pelo WhatsApp, com os botões Confirmo e Cancelo.
5. **Resposta.** O WhatsApp repassa a resposta, e a aplicação confirma ou cancela a sessão certa. O cancelamento libera o horário na hora. Se faltam menos de 24 horas, também registra a falta.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| D-01: uma aplicação só | Cada regra existe uma vez e vale para o link, a recepção e o WhatsApp. |
| D-02: páginas HTML do servidor | O link abre em qualquer navegador de celular, com letra grande e pouco peso. |
| D-03: regras garantidas no PostgreSQL | Dois pacientes não ficam com o mesmo horário. |
| D-04: lembretes numa tabela | Uma reinicialização não perde lembretes, e a recepção vê o que falhou. |
| D-05: API oficial do WhatsApp | O paciente responde por botão, sem o risco de bloqueio das bibliotecas não oficiais. |
| D-06: link pessoal | O paciente é identificado sem senha nem código. |
| D-07: usuário e senha da equipe | O fisioterapeuta só altera a própria agenda. |
| D-08: Google Cloud em São Paulo | Servidor e backup ficam com o provedor, e os dados ficam no Brasil. |

## Chokepoints

- **Aplicação:** se parar, param as telas e os lembretes. O provedor repõe a instância, e um alerta avisa quem mantém o sistema.
- **PostgreSQL:** guarda tudo. Tem backup diário e recuperação para um instante dos últimos dias. A restauração deve ser testada antes de o sistema entrar no ar.
- **WhatsApp:** se falhar, os lembretes param, mas o link continua funcionando. A recepção vê a lista de quem não recebeu.

## Suposições sobre perguntas em aberto

Nenhuma delas muda as peças do diagrama. Mudam regras ou telas.

- **Faltas (PA-01, PA-02, PA-08, PA-12):** o limite é configurável e precisa ser definido antes de entrar no ar. As faltas contam até a recepção zerar. Só a recepção registra ausência. Cancelar pelo lembrete com menos de 24 horas conta como falta.
- **Convênio (PA-03 a PA-06, PA-15):** a sessão marcada reserva uma autorização, e a realizada desconta do saldo. Em caso de falta, a recepção ajusta à mão. Com a guia vencida, o paciente fala com a recepção. O saldo aparece para o paciente e para a recepção. As regras próprias de cada convênio aguardam a lista da clínica.
- **Agenda (PA-07, PA-09, PA-11, PA-13):** só a recepção remarca, e ela também marca avaliações e sessões de quem liga. Ao bloquear um horário ocupado, a sessão continua marcada e aparece para a recepção resolver. Pelo link, o paciente cancela e marca de novo.
- **Identificação e telas (PA-10, PA-14):** link pessoal, 360 px de largura e letra de 18 px no mínimo.

## O que ficou de fora

- Prontuário, pagamento, cobrança de falta e integração com convênios, por regra (RN-09 a RN-12).
- Aplicativo de loja, serviço de filas, cache e segundo banco: nenhum requisito precisa deles.
- Verificação em duas etapas para a equipe, que pode entrar depois sem mudar o desenho.
- Linguagem e framework: nenhum requisito os define. Use o que quem vai manter já domina.

## O que não foi confirmado

- A mensalidade do Google Cloud em São Paulo.
- O preço oficial da Meta em reais; o valor em D-05 vem de um site de terceiro.
- Se o número atual da clínica pode ficar no aplicativo e na API ao mesmo tempo no Brasil.
- Se a Meta aprova o texto do lembrete na categoria de utilidade. Vale enviar o modelo para aprovação no começo do projeto.

## Fontes

- **Formato e telas:** [Monolith First](https://martinfowler.com/bliki/MonolithFirst.html), [Goodbye Microservices](https://www.twilio.com/en-us/blog/developers/best-practices/goodbye-microservices), [GOV.UK: progressive enhancement](https://www.gov.uk/service-manual/technology/using-progressive-enhancement), [Rendering on the Web](https://web.dev/articles/rendering-on-the-web), [W3C: Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html)
- **PostgreSQL e lembretes:** [índices parciais](https://www.postgresql.org/docs/current/indexes-partial.html), [travas](https://www.postgresql.org/docs/current/explicit-locking.html), [isolamento](https://www.postgresql.org/docs/current/transaction-iso.html), [SELECT e SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [filas no Postgres em produção](https://brandur.org/postgres-queues), [filas do SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-delay-queues.html)
- **WhatsApp:** [modelos](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview), [resposta por botão](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/button), [webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started), [preços da Meta](https://developers.facebook.com/docs/whatsapp/pricing), [preço no Brasil, por terceiro](https://tolky.to/en/resources/whatsapp-api-cost-calculator/brazil), [política empresarial](https://whatsappbusiness.com/policy/), [preços da Twilio](https://www.twilio.com/en-us/whatsapp/pricing), [whatsapp-web.js](https://github.com/pedroslopez/whatsapp-web.js)
- **Acesso:** [OWASP: códigos em URL](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html), [OWASP: sessões](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [OWASP: autenticação](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [OWASP: senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [W3C: autenticação acessível](https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html)
- **Hospedagem e LGPD:** [regiões do Cloud Run](https://docs.cloud.google.com/run/docs/locations), [cobrança por instância](https://docs.cloud.google.com/run/docs/configuring/billing-settings), [regiões do Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/locations), [recuperação no Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/backup-recovery/configure-pitr), [regiões da Render](https://render.com/docs/regions), [preços da Render](https://render.com/pricing), [backup contínuo no PostgreSQL](https://www.postgresql.org/docs/current/continuous-archiving.html), [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)
