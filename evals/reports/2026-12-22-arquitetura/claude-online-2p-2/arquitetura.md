# Arquitetura do agendamento

## Visão geral

O sistema é uma aplicação web, uma tarefa agendada e um banco PostgreSQL. A aplicação atende o paciente e a equipe. A tarefa envia os lembretes. A única peça de fora é a API oficial do WhatsApp.

O banco faz a parte mais delicada: recusar duas marcações no mesmo horário. Por isso não há fila nem cache em outro produto, o que também respeita a regra C-01.

## Como uma sessão atravessa o sistema

1. A recepção registra a avaliação e define o fisioterapeuta. A aplicação envia ao paciente, pelo WhatsApp, um link só dele.
2. O paciente abre o link e toca em "Entrar". Ele vê apenas os horários livres do seu fisioterapeuta.
3. Ele escolhe um horário. A aplicação confere faltas, guia e o limite de uma sessão por dia, e grava.
4. Se outra pessoa gravou o mesmo horário antes, o banco recusa, e a tela avisa que ele foi ocupado.
5. No dia anterior, a tarefa envia o lembrete com os botões "Confirmo" e "Cancelo".
6. O paciente responde. O WhatsApp avisa a aplicação, que confirma ou cancela a sessão. No cancelamento, o horário volta a ficar livre na hora.

Se o cancelamento vier com menos de 24 horas, a sessão conta como falta. O sistema não gera cobrança.

## O que cada decisão resolve

- **D-01, uma aplicação só:** telas do paciente e da equipe no mesmo código, em Django, com HTML pronto no servidor. Nada para instalar no celular.
- **D-02, conflito de horário no banco:** sessões, avaliações e bloqueios dividem uma tabela. O banco recusa sobreposição por fisioterapeuta, inclusive em férias de vários dias.
- **D-03, saldo e faltas calculados:** os números saem do histórico de sessões, então uma correção na sessão corrige o total. Com uma guia de 10 e 4 sessões usadas, a tela mostra 6 restantes; as já marcadas aparecem ao lado.
- **D-04, WhatsApp oficial:** modelo de mensagem aprovado, botões de resposta e número dedicado.
- **D-05, tarefa agendada:** roda a cada 10 minutos e envia só o que falta. Se uma execução falhar, a seguinte recupera.
- **D-06, link pessoal:** dispensa senha. Quem recebe o link encaminhado consegue entrar, então a recepção pode cancelá-lo e enviar outro.
- **D-07, contas da equipe:** cada pessoa tem a sua, com papel de recepção, de fisioterapeuta ou os dois.
- **D-08, hospedagem no Render, em Frankfurt:** HTTPS, tarefa agendada e backup vêm prontos. Os dados ficam na União Europeia, não no Brasil.

## Chokepoints

| Peça | Se parar | O que reduz o dano |
| --- | --- | --- |
| Aplicação | Ninguém vê nem muda a agenda | Plano que não dorme, alerta de queda, agenda do dia impressa |
| PostgreSQL | Tudo para, e uma perda apaga a agenda | Restauração a um ponto no tempo de 3 dias, testada antes de abrir aos pacientes |
| WhatsApp | Não saem lembretes nem links novos | Novas tentativas e lista de falhas para a recepção ligar |

## Suposições que as respostas podem mudar

- **PA-01 e PA-02:** o limite de faltas é uma configuração, que precisa ser preenchida antes de abrir o link. As faltas contam desde a última liberação feita pela recepção.
- **PA-03:** com a guia vencida ou esgotada, o paciente procura a recepção.
- **PA-05 e PA-06:** a sessão marcada reserva uma da guia. A falta no convênio é ajustada pela recepção.
- **PA-07 e PA-12:** só a recepção remarca e registra o não comparecimento.
- **PA-08:** a regra das 24 horas também vale para a resposta ao lembrete, e o texto dele avisa isso.
- **PA-09:** um bloqueio sobre sessão marcada é recusado até a sessão ser resolvida.
- **PA-10:** o paciente se identifica pelo link pessoal.
- **PA-13:** para remarcar, o paciente cancela e marca de novo.
- **PA-15:** o saldo da guia aparece para a recepção e para o paciente.

Nenhuma dessas respostas muda as peças do diagrama. Mudam regras e telas.

## O que ficou de fora

- Aplicativo de loja, pagamento, cobrança de falta, prontuário e integração com convênios: os requisitos excluem.
- Escolha do fisioterapeuta pelo paciente e marcação de avaliação pelo link.
- Fila separada, cache e segundo servidor: nenhum requisito pede.

## A confirmar antes de construir

- Se os dados podem ficar fora do Brasil. Um horário ligado a uma pessoa e a uma clínica pode revelar dado de saúde, que a LGPD trata como sensível. Vale ouvir um advogado.
- O tempo de resposta das telas a partir do Brasil, num celular comum.
- O texto dos dois modelos de mensagem (link e lembrete), que a Meta precisa aprovar.

## Fontes

- **Aplicação:** [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html), [web tradicional ou SPA](https://learn.microsoft.com/en-us/dotnet/architecture/modern-web-apps-azure/choose-between-traditional-web-and-single-page-apps), [versões do Django](https://www.djangoproject.com/download/), [WCAG 2.2, Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html)
- **Banco:** [intervalos](https://www.postgresql.org/docs/current/rangetypes.html), [índices parciais](https://www.postgresql.org/docs/current/indexes-partial.html), [travas](https://www.postgresql.org/docs/current/explicit-locking.html), [ExclusionConstraint no Django](https://docs.djangoproject.com/en/5.2/ref/contrib/postgres/constraints/)
- **WhatsApp:** [modelos](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview), [toque em botão](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/button), [webhooks](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/set-up-webhooks), [preços](https://developers.facebook.com/docs/whatsapp/pricing), [aplicativos não oficiais](https://faq.whatsapp.com/1217634902127718)
- **Lembretes:** [Render Cron Jobs](https://render.com/docs/cronjobs), [Heroku Scheduler](https://devcenter.heroku.com/articles/scheduler), [comandos do Django](https://docs.djangoproject.com/en/5.2/howto/custom-management-commands/)
- **Acesso:** [OWASP, Forgot Password](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html), [OWASP, dados na URL](https://community.owasp.org/vulnerabilities/Information_exposure_through_query_strings_in_url), [prévias de link](https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews/), [idosos e portais de saúde](https://pmc.ncbi.nlm.nih.gov/articles/PMC6707886), [autenticação no Django](https://docs.djangoproject.com/en/5.2/topics/auth/), [OWASP, Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- **Hospedagem:** [preços do Render](https://render.com/pricing), [backups](https://render.com/docs/postgresql-backups), [extensões](https://render.com/docs/postgresql-extensions), [preços do Fly.io](https://fly.io/pricing.md), [ANPD](https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados/international-affairs), [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)
