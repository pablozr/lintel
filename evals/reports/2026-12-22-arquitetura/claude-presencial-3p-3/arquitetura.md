# Arquitetura

## Visão geral

O vendedor usa um app Android que funciona com os dados guardados no próprio aparelho. Quando há rede, o app envia os pedidos e atualiza esses dados sozinho.

No servidor há um processo e um PostgreSQL. O processo recebe os pedidos, confere as regras, serve a página do supervisor e conversa com o ERP. O aparelho nunca fala com o ERP.

O diagrama está em `diagrama.mmd`, e o detalhe de cada escolha, em `decisoes.yaml`.

## Como um pedido atravessa o sistema

1. O vendedor, sem sinal, abre um cliente da carteira. O app mostra os três últimos pedidos, o preço da região e o estoque com a data e a hora da sincronização.
2. O app impede o pedido se o cliente estava bloqueado na última sincronização ou se o total ficar abaixo de R$ 300.
3. O pedido concluído vira um arquivo no aparelho, com um código único.
4. A conexão volta, e o Android dispara o envio. O servidor grava o pedido e confirma. Só então o app apaga o arquivo. Se a confirmação se perder, o app reenvia, e o código único impede a repetição.
5. O servidor refaz as contas e escolhe um destino:
   - **Liberado:** desconto de até 7% no total. Segue para a fila do ERP.
   - **Aguardando aprovação:** desconto acima de 7%. O supervisor da região aprova ou recusa pelo celular. Aprovado, segue para a fila. Recusado, é encerrado.
   - **Em conferência:** o cliente foi bloqueado depois da venda. O pedido espera, porque a empresa ainda não decidiu esse caso (PA-01).
6. Uma tarefa tira o pedido da fila e o grava no ERP como "pendente de faturamento". Se o ERP estiver fora do ar, ela tenta de novo.

## O que cada decisão resolve

| Decisão | Resolve |
|---|---|
| `D-01` App Android nativo | Enviar os pedidos com o app fechado |
| `D-02` Arquivos JSON no aparelho | Trabalhar sem internet e sem um segundo banco |
| `D-03` Agendador do Android e código único | Enviar sem botão, sem perda e sem repetição |
| `D-04` Um processo e um PostgreSQL | Atender os 22 vendedores com pouca coisa para operar |
| `D-05` Fila no PostgreSQL | Não depender do ERP no ar para receber pedidos |
| `D-06` Leitura periódica do ERP | Levar carteira, preço, estoque e bloqueio aos aparelhos |
| `D-07` Regras no app e no servidor | Avisar na hora e conferir com o dado mais novo |
| `D-08` Página web do supervisor | Aprovar em qualquer celular, só na própria região |
| `D-09` Login próprio | Separar carteiras e esconder o valor da dívida |

### O efeito da regra C-01

A C-01 permite só o PostgreSQL. Isso exclui o SQLite, que é o banco comum em apps Android, e também o WorkManager, a biblioteca comum de envio, porque ela usa SQLite por dentro. Por isso o app usa arquivos (`D-02`) e o agendador do próprio sistema (`D-03`).

Funciona porque cada aparelho guarda só uma carteira. O preço é escrever a busca e o controle de gravação à mão. É preciso medir com a maior carteira real.

## Chokepoints

- **Arquivos do app:** antes de subir, o pedido só existe no aparelho. O app mostra quantos faltam e tenta enviar ao ser aberto.
- **PostgreSQL:** divide a máquina com a API. Se ela parar, os vendedores seguem vendendo, mas aprovação e sincronização esperam. O backup contínuo vai para fora dela.
- **ERP:** fora do ar, a fila segura os pedidos, e a última cópia dos dados continua valendo.

## O que precisa ser confirmado antes de construir

- **API do ERP:** ela lê clientes, carteiras, preços, estoque, títulos e últimos pedidos? Permite procurar um pedido pelo nosso código? Se não ler, `D-06` precisa mudar.
- **Envio no aparelho da empresa:** a economia de bateria pode atrasar o envio. Teste cedo, com o app fechado, depois de horas sem rede e depois de reiniciar.
- **Pico:** teste com 22 aparelhos enviando juntos e conexões cortadas no meio.

## O que ficou de fora

- Loja online para o cliente final e troca do ERP, descartadas na reunião.
- Aviso automático ao supervisor, porque nenhum requisito pede.
- Broker de mensagens, Kubernetes e serviço de login de terceiros.

## Fontes

- App e envio: [Background Sync](https://wicg.github.io/background-sync/spec/), [parâmetros do Chromium](https://chromium.googlesource.com/chromium/src/+/main/content/public/browser/background_sync_parameters.cc), [apps privados e verificação](https://support.google.com/work/android/answer/17266330), [JobInfo.Builder](https://developer.android.com/reference/android/app/job/JobInfo.Builder), [WorkManager](https://developer.android.com/topic/libraries/architecture/workmanager), [Doze](https://developer.android.com/training/monitoring-device-state/doze-standby)
- Arquivos: [AtomicFile](https://developer.android.com/reference/android/util/AtomicFile), [armazenamento do app](https://developer.android.com/training/data-storage/app-specific), [Auto Backup](https://developer.android.com/identity/data/autobackup), [PGlite](https://github.com/electric-sql/pglite)
- Repetição e fila: [AWS Builders Library](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/), [ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html), [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [Prequel](https://www.prequel.co/blog/sql-maxis-why-we-ditched-rabbitmq-and-replaced-it-with-a-postgres-queue), [RabbitMQ](https://www.rabbitmq.com/docs/production-checklist)
- Cópia do ERP: [Materialized View](https://learn.microsoft.com/en-us/azure/architecture/patterns/materialized-view), [polling e webhooks](https://hookdeck.com/webhooks/faq/when-is-polling-better-than-webhooks)
- Servidor: [backup contínuo](https://www.postgresql.org/docs/current/continuous-archiving.html), [Amazon RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Welcome.html), [Kubernetes](https://kubernetes.io/docs/setup/production-environment/)
- Acesso: [senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [sessões](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [autorização](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [dados expostos em APIs](https://api-security.owasp.org/editions/2023/en/0xa3-broken-object-property-level-authorization), [Firebase](https://firebase.google.com/docs/auth/admin/manage-sessions), [Keycloak](https://www.keycloak.org/server/db)
