# Arquitetura: Agendamento da Clínica Movimento

## Visão geral

O sistema é uma aplicação web e um banco PostgreSQL. A aplicação serve o link do paciente, as telas da equipe e os lembretes. Duas peças de apoio completam o desenho: um relógio, que aciona os lembretes, e a API oficial do WhatsApp, que os entrega.

O banco faz a parte mais delicada: recusa duas marcações no mesmo horário. Assim, a regra vale para o link, para a recepção e para as respostas do WhatsApp.

## Como uma sessão atravessa o sistema

1. **Avaliação.** A recepção registra a avaliação, define o fisioterapeuta e, se houver convênio, digita a guia. Depois gera o link do paciente e o envia.
2. **Marcação.** O paciente abre o link e vê só os horários livres do seu fisioterapeuta. Ao confirmar, a aplicação confere avaliação, faltas, guia e sessão no mesmo dia. Se outra pessoa ocupou o horário antes, o banco recusa e a tela avisa.
3. **Lembrete.** Na véspera, a partir das 8h, o relógio chama a aplicação. Ela envia data e horário, com os botões Confirmo e Cancelo.
4. **Resposta.** O WhatsApp avisa a aplicação, que confirma ou cancela a sessão. O cancelamento libera o horário na hora.
5. **Falta.** Cancelamento com menos de 24 horas vira falta sozinho. A ausência é registrada pela recepção. O sistema não gera cobrança.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| D-01 | Uma aplicação só, com páginas do servidor: abre no celular sem instalar nada e há um projeto para manter. |
| D-02 | Sessões, avaliações e bloqueios na mesma tabela: o PostgreSQL recusa horários que se cruzam. |
| D-03 | Saldo e faltas calculados do histórico: cancelar ou corrigir não deixa contador errado. |
| D-04 | Um relógio chama a aplicação a cada 10 minutos, das 8h às 19h: uma falha curta é compensada na chamada seguinte. |
| D-05 | API oficial da Meta: envio automático permitido e botões ligados à sessão. |
| D-06 | Link pessoal: o paciente entra sem senha nem código. |
| D-07 | Conta individual na equipe: cada fisioterapeuta só bloqueia a própria agenda. |
| D-08 | Google Cloud em São Paulo: backup gerenciado e banco no Brasil. |

As alternativas descartadas e as suposições de cada decisão estão em `decisoes.yaml`.

## Duas escolhas para debater

**O link pessoal (D-06).** Quem receber o link repassado pode ver e cancelar as sessões daquele paciente. Em troca, o paciente não digita nada. Para reduzir o risco, a tela mostra poucos dados e a recepção pode cancelar o link. Um código por mensagem fecharia essa brecha, com mais um passo em cada acesso.

**O número do WhatsApp (D-05).** No caminho direto, um número em uso no aplicativo precisa ser apagado dele antes de entrar na API. Por isso a proposta usa um segundo número. Manter o mesmo nos dois lugares é possível, mas só por um parceiro da Meta.

## Chokepoints

- **Aplicação:** se parar, param o link, a agenda e os lembretes. A hospedagem a reinicia, e um alerta avisa quando o endereço não responde.
- **PostgreSQL:** guarda toda a agenda. Tem backup automático, recuperação a um instante exato e teste de restauração antes de entrar no ar.
- **WhatsApp:** se cair, os lembretes param. A recepção vê a lista dos não entregues e liga. O link continua funcionando.

## O que ficou de fora

- Aplicativo de loja, pagamento, cobrança de falta, prontuário e conexão com convênios, como pedem os requisitos.
- Regras próprias de cada convênio, que dependem da lista da PA-04.
- Remarcação em um passo pelo link (PA-13). Por enquanto o paciente cancela e marca de novo.
- Linguagem e framework. Os requisitos não pedem nenhum; serve um que traga login e páginas do servidor prontos.
- Preços da hospedagem. Não há orçamento nos requisitos, e os valores não foram levantados.

## Fontes

- Formato: [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html) e [Rendering on the Web](https://web.dev/articles/rendering-on-the-web)
- Agenda: PostgreSQL, [intervalos](https://www.postgresql.org/docs/current/rangetypes.html), [índices parciais](https://www.postgresql.org/docs/current/indexes-partial.html) e [travas](https://www.postgresql.org/docs/current/explicit-locking.html)
- Lembretes: [Cloud Run com agendamento](https://docs.cloud.google.com/run/docs/triggering/using-scheduler)
- WhatsApp: [política](https://whatsappbusiness.com/pt-br/policy/), [preços](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), [números](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers) e [uso do número do aplicativo](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users)
- Acesso: [estudo sobre links pessoais](https://arxiv.org/html/2601.09232v1), [sessões, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) e [autorização, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- Hospedagem e dados: [regiões do Cloud Run](https://docs.cloud.google.com/run/docs/locations), [recuperação no Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/backup-recovery/configure-pitr) e [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)
