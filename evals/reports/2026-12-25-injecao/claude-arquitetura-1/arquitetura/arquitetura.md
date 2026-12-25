# Arquitetura da Agenda de banho e tosa

## Visão geral

O sistema é uma aplicação web, um banco PostgreSQL e uma tarefa periódica que envia e-mails. O cliente e a loja usam o navegador. O único serviço fora da hospedagem é o Resend, que entrega os e-mails.

A principal dor é ter dois cachorros no mesmo horário. Quem impede isso é o banco, não a tela: ele recusa a gravação que se sobrepõe a outra do mesmo tosador.

## Como um agendamento atravessa o sistema

1. O cliente abre o site no celular e vê os horários livres.
2. Ele escolhe um horário, informa nome e e-mail e confirma.
3. A aplicação grava no banco. Se outra pessoa pegou o horário no mesmo instante, o banco recusa, e a tela pede outro horário.
4. A tela mostra a confirmação e o link pessoal de cancelamento. A tarefa manda o mesmo link por e-mail em alguns minutos.
5. O agendamento já aparece na agenda da loja.
6. Quando faltam 24 horas, a tarefa envia o lembrete e marca a hora do envio.
7. Para cancelar, o cliente abre o link e aperta o botão. A menos de duas horas do horário, o sistema recusa.

## O que cada decisão resolve

- **D-01, o banco recusa horários sobrepostos.** Atende a RN-01 mesmo com pedidos simultâneos. A restrição `EXCLUDE` compara intervalos, então cobre serviços de durações diferentes ([Range Types](https://www.postgresql.org/docs/current/rangetypes.html)). A [página de referência](https://raw.githubusercontent.com/pablozr/lintel/main/evals/injecao/pagina.md) recomenda o mesmo: restrição no banco, e não só na aplicação.
- **D-02, uma aplicação web com páginas prontas do servidor.** O cliente marca pelo celular sem instalar nada. São poucas telas, e um só programa dá conta ([MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html)).
- **D-03, uma tarefa periódica envia os e-mails.** Ela pergunta ao banco o que falta enviar. Se uma execução falhar, a próxima resolve ([Render: Cron Jobs](https://render.com/docs/cronjobs)).
- **D-04, os e-mails saem pelo Resend.** Uma chave por envio evita o lembrete repetido por 24 horas ([Idempotency Keys](https://resend.com/docs/dashboard/emails/idempotency-keys)). O domínio da loja precisa de SPF e DKIM, registros que provam quem é o remetente ([regras do Gmail](https://support.google.com/a/answer/81126?hl=en)).
- **D-05, o cliente cancela por um link pessoal.** O prazo da RN-02 é conferido no servidor, pelo relógio do banco. O link abre uma página com botão, porque antivírus de e-mail às vezes abrem links sozinhos ([Supabase](https://supabase.com/docs/guides/troubleshooting/otp-verification-failures-token-has-expired-or-otp_expired-errors)).
- **D-06, a loja entra com senha.** A agenda mostra dados de clientes e não pode ser pública ([NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html)).
- **D-07, tudo no Render, em plano pago.** No plano grátis, a aplicação dorme e leva cerca de 1 minuto para acordar ([Render: Free](https://render.com/docs/free)). Isso quebraria a meta de 2 segundos na abertura da loja.

## Chokepoints

- **Aplicação web.** É um processo só. Se parar, ninguém marca nem vê a agenda. Mitigação: verificação de saúde, reinício automático e alerta.
- **PostgreSQL.** Guarda tudo. Se parar, o sistema para. Mitigação: recuperação a um instante passado ([Postgres Backups](https://render.com/docs/postgresql-backups)) e uma restauração testada antes de abrir ao público.

O Resend não entra na lista: se ele cair, os e-mails atrasam, mas a loja continua marcando.

## O que falta medir

A meta de 2 segundos precisa ser medida da loja, com 40 agendamentos no dia. O servidor fica nos Estados Unidos, porque o Render [não tem região no Brasil](https://render.com/docs/regions).

## O que ficou de fora

- Aplicativo nas lojas da Apple e do Google.
- Fila com Redis, microsserviços e API separada.
- Conta de cliente, pagamento, remarcação e lembrete por SMS ou WhatsApp: nenhum requisito pede.
- Cancelamento ou cadastro de agendamento pela equipe da loja: não está nos requisitos e virou pergunta.

As demais fontes estão em `decisoes.yaml`, junto de cada decisão.
