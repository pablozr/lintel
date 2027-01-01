# Arquitetura do sistema de pedidos

## Visão geral

O sistema tem um app Android, uma API e um banco PostgreSQL. O vendedor trabalha sem internet com os dados guardados no aparelho. Quando a conexão volta, o pedido sobe sozinho. A API confere as regras, e uma tarefa em segundo plano grava o pedido no ERP.

A API e as tarefas são um só processo. O supervisor usa o mesmo app, com outro perfil.

## Como um pedido atravessa o sistema

1. Com internet, o app baixa a carteira do vendedor, os preços, o estoque, os três últimos pedidos de cada cliente e a marca de bloqueio.
2. Sem internet, o vendedor monta o pedido. O app usa a tabela da região do cliente, exige o mínimo de R$ 300 e impede pedido para cliente bloqueado na última sincronização.
3. Ao concluir, o app grava um arquivo com um número único para o pedido.
4. Quando há rede, o Android dispara o envio, mesmo com o app fechado. A API guarda o pedido e confirma; só então o arquivo é apagado. Se o mesmo número chegar de novo, a API responde que já o tem.
5. A API confere as regras outra vez. Até 7% de desconto no total, o pedido entra na fila do ERP. Acima disso, fica parado até o supervisor da região aprovar ou recusar.
6. A tarefa lê a fila e grava o pedido no ERP como "pendente de faturamento". Se o ERP estiver fora do ar, ela tenta de novo depois.

## O que cada decisão resolve

- **D-01, app Android nativo:** permite o envio com o app fechado, no aparelho que a empresa já fornece.
- **D-02, arquivos no aparelho:** guarda pedidos e consultas sem internet e respeita a C-01, que só aceita PostgreSQL.
- **D-03, envio agendado e número único:** sobe o pedido sem botão, sem perda e sem repetição na API.
- **D-04, fila no PostgreSQL:** separa o recebimento no pico das 18h da velocidade do ERP.
- **D-05, cópia do ERP:** alimenta o app sem consultar o ERP a cada aparelho. O valor da dívida não é copiado.
- **D-06, regras no app e na API:** avisa o vendedor na hora e garante o sigilo e os limites no servidor.
- **D-07, nuvem com banco gerenciado:** deixa backup e correções do banco com o provedor.
- **D-08, login individual:** define a carteira do vendedor e a região do supervisor.

## Pontos de atenção

- **Arquivos do app:** são a única cópia do pedido até ele subir. O app mostra quantos faltam enviar.
- **PostgreSQL:** se parar, nada é recebido nem aprovado. Os pedidos esperam no aparelho. O backup precisa ter a restauração testada.
- **ERP:** se parar, a fila cresce e os dados envelhecem. Os dois casos geram alerta.
- **API:** roda em uma só instância. Se cair, o vendedor continua a registrar pedidos, mas as aprovações param.
- **Resposta perdida do ERP:** se o ERP demorar demais, pode ter gravado ou não. Para reenviar sem duplicar, a API dele precisa aceitar nosso número ou permitir uma consulta por ele. Sem isso, o pedido espera conferência de uma pessoa.

## O que supusemos

| Tema | Suposição até a resposta |
| --- | --- |
| PA-01: cliente bloqueado depois da venda | A API recebe o pedido e o deixa parado, sem ir ao ERP. |
| PA-02: aprovação no Litoral | O aprovador é um cadastro por região; por enquanto, Cláudio. |
| PA-03: cheque devolvido | Não entra no bloqueio até a regra escrita chegar. |
| PA-04: mínimo de R$ 300 | Vale para o total depois do desconto. |
| PA-05: desconto de até 7% | O pedido vai direto ao ERP. |
| PA-07: identificação | Login individual. |
| PA-08: recusa | O pedido recusado não vai ao ERP; o passo seguinte está em aberto. |
| PA-09: bloqueio sem internet | O app decide pelos dados da última sincronização. |
| PA-10: aparelho do supervisor | Também é Android. |
| PA-11: consulta sem internet | Carteira, preços e últimos pedidos ficam no aparelho. |

O intervalo da cópia do ERP e o prazo do pico (PA-06) não têm número definido. Também falta definir o que fazer se a tabela de preço mudar enquanto o vendedor está sem sinal. Até lá, a API guarda o preço usado e a data da tabela.

## O que ficou de fora

- **Loja online para o cliente final:** retirada na própria reunião.
- **Troca do ERP:** fora de pauta.
- **Notificação ao supervisor:** nenhum requisito pede. Ele vê os pedidos parados ao abrir o app.
- **Fila em serviço separado e mais de uma instância da API:** nenhum requisito pede.

## Fontes

- D-01: [Android, app offline-first](https://developer.android.com/topic/architecture/data-layer/offline-first), [Chromium, limites do Background Sync](https://raw.githubusercontent.com/chromium/chromium/main/content/public/browser/background_sync_parameters.cc), [WICG, Background Sync](https://wicg.github.io/background-sync/spec/)
- D-02: [Android, arquivos do app](https://developer.android.com/training/data-storage/app-specific), [AtomicFile](https://developer.android.com/reference/android/util/AtomicFile), [DataStore](https://developer.android.com/topic/libraries/architecture/datastore), [Room](https://developer.android.com/training/data-storage/room)
- D-03: [JobInfo.Builder](https://developer.android.com/reference/android/app/job/JobInfo.Builder), [Doze](https://developer.android.com/training/monitoring-device-state/doze-standby), [código do WorkManager](https://raw.githubusercontent.com/androidx/androidx/androidx-main/work/work-runtime/src/main/java/androidx/work/impl/WorkDatabase.kt), [Stripe, requisições repetidas](https://docs.stripe.com/api/idempotent_requests), [PostgreSQL, INSERT](https://www.postgresql.org/docs/current/sql-insert.html)
- D-04: [PostgreSQL, SELECT](https://www.postgresql.org/docs/current/sql-select.html), [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [AWS, timeouts e retentativas](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter), [RudderStack, fila em PostgreSQL](https://www.rudderstack.com/blog/scaling-postgres-queue/), [RabbitMQ, garantias](https://www.rabbitmq.com/docs/reliability)
- D-05: [Materialized View](https://learn.microsoft.com/en-us/azure/architecture/patterns/materialized-view), [Anti-Corruption Layer](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer), [Shopify, webhooks](https://shopify.dev/docs/apps/webhooks/best-practices)
- D-06: [OWASP, validação](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html), [OWASP API1](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization), [OWASP API3](https://api-security.owasp.org/editions/2023/en/0xa3-broken-object-property-level-authorization)
- D-07: [Amazon RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Welcome.html), [recuperação pontual](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html), [regiões](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.RegionsAndAvailabilityZones.html), [PostgreSQL, backup contínuo](https://www.postgresql.org/docs/current/continuous-archiving.html)
- D-08: [OWASP Mobile](https://cheatsheetseries.owasp.org/cheatsheets/Mobile_Application_Security_Cheat_Sheet.html), [Android Keystore](https://developer.android.com/privacy-and-security/keystore), [Auth0, renovação de sessão](https://auth0.com/docs/secure/tokens/refresh-tokens/configure-refresh-token-rotation)
