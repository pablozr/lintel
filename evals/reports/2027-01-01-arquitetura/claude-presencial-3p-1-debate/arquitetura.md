# Arquitetura do sistema de pedidos

## Visão geral

O vendedor registra pedidos num app Android que funciona sem internet. Quando o sinal volta, o app envia os pedidos a um servidor na nuvem. O servidor confere as regras, segura os descontos acima de 7% e repassa ao ERP os pedidos liberados.

São um app, uma página web e um programa no servidor, com um banco PostgreSQL. Tudo o que o servidor faz em segundo plano passa por uma fila, que é uma tabela desse banco: o envio de pedidos ao ERP e a cópia dos dados que vêm dele.

## Como um pedido atravessa o sistema

1. **Sincronização.** Com internet, o app baixa a carteira do vendedor, os preços, o estoque, os três últimos pedidos e a situação de cada cliente: "bloqueado" ou "liberado".
2. **Registro.** Sem sinal, o vendedor monta o pedido. O app aplica a tabela da região e o mínimo de R$ 300, e não deixa fazer pedido para cliente bloqueado. O pedido vira um arquivo no aparelho, com um código único.
3. **Envio.** Quando há rede, o agendador do Android dispara o envio. O servidor grava o pedido e só então confirma. Se o mesmo código chegar duas vezes, a segunda é ignorada.
4. **Conferência.** O servidor recalcula preço, mínimo e desconto sobre o total do pedido. Com até 7%, o pedido vai para a fila. Acima disso, fica parado.
5. **Aprovação.** O supervisor da região abre a página no celular e aprova ou recusa. O aprovado vai para a fila; o recusado não entra no ERP.
6. **ERP.** A rotina de integração lê a fila e grava o pedido no ERP como "pendente de faturamento". Se o ERP estiver fora do ar, ela tenta de novo.

Em paralelo, um relógio no servidor põe na fila a tarefa de copiar os dados do ERP. Essa cópia alimenta a sincronização do passo 1.

## O que cada decisão resolve

- **D-01, dados no aparelho:** arquivos internos do app guardam pedidos e consultas. Atendem ao uso sem internet e respeitam a C-01.
- **D-02, tipo de app:** o app nativo controla onde grava e envia mesmo fechado, no modelo de Android que a empresa fornece.
- **D-03, envio:** o agendador do Android dispensa o botão. O código único permite repetir o envio sem duplicar o pedido no servidor.
- **D-04, entrada no ERP:** a fila permite receber os 22 vendedores às 18h mesmo com o ERP lento ou parado.
- **D-05, dados do ERP:** uma cópia no servidor atende às sincronizações. O valor da dívida não é copiado, então o vendedor não tem como vê-lo.
- **D-06, aprovação:** uma página web funciona em qualquer celular de supervisor. O aprovador de cada região é um cadastro.
- **D-07, acesso:** o login é individual, e o servidor entrega a cada vendedor só a própria carteira.
- **D-08, hospedagem:** um programa na nuvem e um banco com backup cuidado pelo provedor.
- **D-09, cópia dos dados do ERP:** a cópia é uma tarefa da mesma fila, com novas tentativas e registro de falha. Trabalhadores separados evitam que uma cópia longa segure os pedidos.

## Chokepoints

- **Arquivos do app:** até o envio, o pedido existe só no aparelho. O app grava um arquivo por pedido e mostra o que ainda não foi enviado. Isso reduz o risco, mas não protege contra um aparelho quebrado.
- **PostgreSQL:** se parar, nada é recebido nem aprovado. Há backup automático, restauração testada e alerta de disco. Os pedidos esperam nos aparelhos.
- **ERP:** se parar, os pedidos esperam na fila e os dados de consulta envelhecem. Um alerta avisa quando um envio ou uma cópia fica parado.

## Suposições a confirmar

- **Bloqueio antes de o pedido subir (PA-01):** o servidor guarda o pedido retido, fora do ERP. Ele não é aceito nem recusado até a empresa decidir.
- **Desconto de até 7% (PA-05):** o pedido segue direto para o ERP.
- **Mínimo de R$ 300 (PA-04):** conta o total depois do desconto.
- **Recusa (PA-08):** encerra o pedido, e o vendedor vê a situação no app.
- **Bloqueio sem internet (PA-09):** vale a última sincronização.
- **Login (PA-07):** individual, com a primeira entrada feita com internet.
- **Cheque devolvido (PA-03):** não bloqueia até a regra escrita chegar.
- **API do ERP:** lê clientes, títulos, preços, estoque e histórico, pode ser acessada da nuvem e permite achar um pedido pelo nosso código. Sem esse último ponto, uma resposta perdida pode gerar pedido repetido no ERP.

## O que ficou de fora

- Loja online para o cliente final e troca do ERP, descartadas na reunião.
- Aviso automático ao supervisor, que nenhum requisito pede.
- Serviço de filas separado e divisão em vários serviços: nenhum requisito precisa deles.

## Fontes

- Aparelho: [arquivos do app](https://developer.android.com/training/data-storage/app-specific), [AtomicFile](https://developer.android.com/reference/android/util/AtomicFile), [Room](https://developer.android.com/training/data-storage/room), [PGlite](https://github.com/electric-sql/pglite), [notas do Chrome 156](https://chromestatus.com/release-notes/156), [apps privados](https://support.google.com/googleplay/work/answer/6145139?hl=en)
- Envio: [JobInfo.Builder](https://developer.android.com/reference/android/app/job/JobInfo.Builder), [Doze](https://developer.android.com/training/monitoring-device-state/doze-standby), [WorkManager](https://developer.android.com/develop/background-work/background-tasks/persistent), [envio em segundo plano no Chromium](https://chromium.googlesource.com/chromium/src/+/main/content/public/browser/background_sync_parameters.cc), [APIs idempotentes](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/), [ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html)
- Integração: [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [filas no Postgres](https://www.brandur.org/postgres-queues), [RabbitMQ](https://www.rabbitmq.com/docs/production-checklist), [Materialized View](https://learn.microsoft.com/en-us/azure/architecture/patterns/materialized-view), [Anti-corruption Layer](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer)
- Cópia pela fila: [tarefas periódicas](https://riverqueue.com/docs/periodic-jobs), [filas separadas](https://riverqueue.com/docs/multiple-queues), [tarefa única](https://raw.githubusercontent.com/timgit/pg-boss/master/docs/api/queues.md), [caso do GitLab](https://about.gitlab.com/blog/scaling-our-use-of-sidekiq/), [temporizadores do systemd](https://man7.org/linux/man-pages/man5/systemd.timer.5.html)
- Acesso e telas: [autorização](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [revogação no Entra](https://learn.microsoft.com/en-us/entra/identity/users/users-revoke-access), [apps nativos e web](https://www.nngroup.com/articles/mobile-native-apps/), [avisos web no iPhone](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- Hospedagem: [Amazon RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Welcome.html), [backup contínuo](https://www.postgresql.org/docs/current/continuous-archiving.html), [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html)
