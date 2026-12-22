# Arquitetura do sistema de pedidos

## Visão geral

O vendedor usa um app Android que funciona sem internet. O app grava os pedidos em arquivos e os envia sozinho quando a conexão volta. Um único programa na nuvem recebe os pedidos, confere as regras e repassa os liberados ao ERP. O PostgreSQL é o único banco, como pede a C-01. O supervisor aprova descontos por uma página web no celular.

## Como um pedido atravessa o sistema

1. **Antes da rota:** com internet, o app baixa a carteira do vendedor, os preços por região, o estoque, os bloqueios e os três últimos pedidos de cada cliente.
2. **Sem sinal:** o vendedor monta o pedido. O app aplica preço da região, mínimo de R$ 300, desconto e bloqueio com os dados da última sincronização. O pedido recebe um UUID (identificador único) e vira um arquivo no aparelho.
3. **O sinal volta:** o Android dispara o envio. A API grava o pedido uma só vez, mesmo que ele chegue repetido, e então confirma. Só aí o app o tira dos pendentes.
4. **Conferência:** a API refaz as contas. Com até 7% de desconto no total, o pedido é liberado. Acima disso, espera o supervisor da região.
5. **Aprovação:** o supervisor aprova ou recusa na página web. O recusado não vai para o ERP.
6. **ERP:** o pedido liberado entra numa fila no PostgreSQL. O integrador o grava no ERP como "pendente de faturamento". Se o ERP estiver fora do ar, tenta de novo depois.

## O que cada decisão resolve

- **D-01, dados offline em arquivos:** o pedido sobrevive sem internet e ao fechar o app. O Room, escolha comum no Android, usa SQLite e por isso está fora.
- **D-02, envio pelo JobScheduler:** o agendador do próprio Android envia sem botão. O WorkManager também está fora, porque guarda suas tarefas em SQLite.
- **D-03, UUID criado no aparelho:** o reenvio evita perda, e a chave única evita repetição.
- **D-04, regras e filtro no servidor:** o aparelho nunca recebe o valor da dívida nem a carteira de outro vendedor.
- **D-05, fila para o ERP:** a lentidão do ERP não trava o pico das 18h.
- **D-06, login individual:** define a carteira e a região, e permite cancelar o acesso de um celular perdido.
- **D-07, aprovação por página web:** funciona sem saber qual celular o supervisor usa.
- **D-08, AWS em São Paulo:** uma máquina para o programa e um PostgreSQL com backup gerenciado.

## Chokepoints

- **API:** uma máquina só. Se parar, os pedidos esperam nos aparelhos até ela voltar.
- **PostgreSQL:** guarda pedidos, fila e sessões. Tem backup automático, e a restauração precisa ser testada.
- **API do ERP:** se parar, os pedidos esperam na fila e os dados copiados envelhecem.

Há também um risco no aparelho: se ele for perdido antes do envio, os pedidos pendentes se perdem com ele (D-01).

## Suposições a confirmar

- **Cliente bloqueado antes de o pedido subir (PA-01):** o pedido fica retido, sem entrar no ERP e sem ser descartado.
- **Mínimo de R$ 300 (PA-04):** vale para o total depois do desconto.
- **Desconto de até 7% (PA-05):** o pedido entra direto no ERP.
- **Recusa (PA-08):** encerra o pedido.
- **Preço alterado durante a rota:** vale a tabela que o vendedor tinha ao concluir o pedido.
- **API do ERP:** aceita uma referência externa, permite consultar por ela e fornece clientes, carteiras, preços, estoque, vencimentos e histórico.
- **Hospedagem:** a empresa aceita nuvem. Preço e orçamento não foram avaliados.

## O que ficou de fora

- Loja online e troca do ERP, descartadas na reunião.
- Aviso automático ao supervisor. Nenhum requisito pede, mas um pedido pode ficar parado até ele abrir a página.
- Linguagem do servidor. Nenhum requisito a define; a equipe escolhe a que já conhece.
- Tratamento de cheque devolvido, até a regra escrita chegar (PA-03).

## Fontes

- **Dados no aparelho:** [AtomicFile](https://developer.android.com/reference/android/util/AtomicFile), [código do AtomicFile](https://raw.githubusercontent.com/androidx/androidx/androidx-main/core/core/src/main/java/androidx/core/util/AtomicFile.java), [arquivos do app](https://developer.android.com/training/data-storage/app-specific), [Auto Backup](https://developer.android.com/identity/data/autobackup), [Room](https://developer.android.com/training/data-storage/room), [despejo no navegador](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), [PGlite](https://pglite.dev/docs/filesystems)
- **Envio automático:** [JobInfo.Builder](https://developer.android.com/reference/android/app/job/JobInfo.Builder), [código do JobStore](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/apex/jobscheduler/service/java/com/android/server/job/JobStore.java), [WorkManager](https://developer.android.com/topic/libraries/architecture/workmanager), [limites de energia](https://developer.android.com/topic/performance/power/power-details), [SyncManager](https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/SyncManager.json)
- **Recebimento e fila:** [INSERT](https://www.postgresql.org/docs/current/sql-insert.html), [SELECT](https://www.postgresql.org/docs/current/sql-select.html), [Stripe, idempotência](https://docs.stripe.com/api/idempotent_requests), [Stripe, erros](https://docs.stripe.com/error-low-level), [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [relato da Prequel](https://www.prequel.co/blog/sql-maxis-why-we-ditched-rabbitmq-and-replaced-it-with-a-postgres-queue), [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html)
- **Acesso:** [senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [sessões](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [JWT](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html), [autorização](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [OWASP API3](https://api-security.owasp.org/editions/2023/en/0xa3-broken-object-property-level-authorization), [OWASP API1](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization), [Keystore](https://developer.android.com/privacy-and-security/keystore), [Keycloak](https://www.keycloak.org/high-availability/single-cluster/concepts-memory-and-cpu-sizing)
- **Página web:** [web responsiva](https://web.dev/articles/responsive-web-design-basics), [notificações no iOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- **Hospedagem:** [regiões do RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.RegionsAndAvailabilityZones.html), [retenção de backup](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithAutomatedBackups.BackupRetention.html), [recuperação a um ponto no tempo](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html), [VPN](https://docs.aws.amazon.com/vpn/latest/s2svpn/VPC_VPN.html), [backup contínuo próprio](https://www.postgresql.org/docs/current/continuous-archiving.html), [Cloud Run](https://docs.cloud.google.com/run/docs/configuring/billing-settings)
