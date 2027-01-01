# Arquitetura do sistema de pedidos

## Visão geral

São três partes: um app Android, um programa no servidor com um banco PostgreSQL e o ERP que a empresa já usa.

O app funciona sem internet e guarda os pedidos no celular. O servidor recebe os pedidos, confere as regras e decide o que segue. Um módulo do servidor, o integrador, é o único que conversa com o ERP.

## Como um pedido atravessa o sistema

1. **Antes da rota.** O integrador copia do ERP os clientes, preços, estoque, últimos pedidos e vencimentos. O app baixa só a carteira do vendedor.
2. **No cliente, sem sinal.** O vendedor vê os três últimos pedidos, o estoque com data e hora e o preço da região. Se o cliente está bloqueado, vê só o aviso, sem valor. O app confere o mínimo de R$ 300 e o desconto.
3. **Ao concluir.** O pedido ganha um código único e vira um arquivo no aparelho.
4. **Quando a rede volta.** O Android aciona o envio, sem botão. A API grava o pedido uma vez só, mesmo que ele chegue repetido, e confirma. Só então o app apaga o arquivo.
5. **Na API.** As regras são conferidas de novo:
   - até 7% de desconto no total, o pedido é liberado;
   - acima de 7%, fica parado até o supervisor da região aprovar ou recusar pelo celular;
   - se o cliente foi bloqueado nesse meio-tempo, fica retido até a empresa decidir a regra (PA-01).
6. **No ERP.** O pedido liberado entra numa fila no PostgreSQL. O integrador o grava no ERP como "pendente de faturamento".

## O que cada decisão resolve

| Decisão | Resolve |
|---|---|
| **D-01** Um app Android nativo | Venda sem internet e aprovação pelo celular, com uma interface só para manter |
| **D-02** Arquivos no aparelho | Pedido guardado sem sinal, respeitando a regra C-01 |
| **D-03** JobScheduler e código único | Envio sem botão, sem perda e sem repetição no sistema |
| **D-04** Fila no PostgreSQL | O pico das 18h não depende da velocidade do ERP |
| **D-05** Cópia dos dados do ERP | O app sincroniza com o ERP fora do ar, e o valor da dívida não é gravado no sistema |
| **D-06** App avisa, API decide | Regras valem mesmo com dados velhos no aparelho |
| **D-07** Login individual | Cada um vê só a sua carteira ou região |
| **D-08** Um programa e banco gerenciado | Pouca coisa para operar e backup desde o primeiro dia |

A decisão mais discutível é a **D-02**. O caminho comum no Android é um banco embutido, que a C-01 proíbe. A mesma regra tira o WorkManager, agendador recomendado pelo Google, que usa esse banco por dentro. Arquivos atendem porque o volume no aparelho é pequeno, mas o app precisa cuidar da gravação e da busca.

## Chokepoints

- **Arquivos no aparelho:** até o envio, são a única cópia do pedido. O app mostra quantos pedidos faltam enviar.
- **API:** uma máquina só. Se cair, os pedidos esperam no aparelho, mas as aprovações param.
- **PostgreSQL:** guarda os pedidos confirmados e a fila. Precisa de restauração testada, não só de backup ligado.
- **ERP:** pode atrasar no pico. A fila segura os pedidos e um alerta avisa quando algo fica parado.

## O que depende de resposta

- **API do ERP.** A documentação ainda não chegou. A proposta supõe que ela permite ler os dados da D-05 e achar um pedido pelo código do sistema. Sem a leitura, a D-05 muda. Sem a busca, envios sem resposta vão para conferência do escritório.
- **Hora do envio.** O Android pode atrasar o envio para poupar bateria. Falta saber o prazo aceitável (PA-06) e testar no modelo da empresa.
- **Hospedagem.** Não houve conversa sobre orçamento, provedor nem acesso ao ERP de fora da empresa.
- **Mudança de preço.** Se a tabela mudar com o vendedor sem sinal, a proposta mantém o preço que ele viu.

As outras suposições estão no `motivo` de cada decisão, com o número da pergunta.

## O que ficou de fora

- **Loja online e troca do ERP:** descartadas na própria reunião.
- **Notificação de pedido a aprovar:** nenhum requisito pede. O supervisor vê a lista ao abrir o app.
- **Aprovação sem internet:** o supervisor precisa de sinal.
- **Linguagem do servidor:** nenhum requisito a define, e a escolha não muda este desenho.

## Fontes

- **Android:** [arquivos do app](https://developer.android.com/training/data-storage/app-specific), [AtomicFile](https://developer.android.com/reference/android/util/AtomicFile), [DataStore](https://developer.android.com/topic/libraries/architecture/datastore), [Auto Backup](https://developer.android.com/identity/data/autobackup), [JobInfo.Builder](https://developer.android.com/reference/android/app/job/JobInfo.Builder), [WorkManager](https://developer.android.com/topic/libraries/architecture/workmanager), [Doze](https://developer.android.com/training/monitoring-device-state/doze-standby), [Keystore](https://developer.android.com/privacy-and-security/keystore)
- **Navegador:** [remoção de dados](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), [Background Sync no Chromium](https://chromium.googlesource.com/chromium/src/+/main/content/public/browser/background_sync_parameters.cc), [PGlite](https://github.com/electric-sql/pglite)
- **PostgreSQL:** [isolamento](https://www.postgresql.org/docs/current/transaction-iso.html), [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [arquivamento contínuo](https://www.postgresql.org/docs/current/continuous-archiving.html)
- **Fila e repetição:** [Stripe](https://docs.stripe.com/api/idempotent_requests), [AWS, outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html), [Prequel](https://www.prequel.co/blog/sql-maxis-why-we-ditched-rabbitmq-and-replaced-it-with-a-postgres-queue), [Brandur Leach](https://brandur.org/postgres-queues)
- **Integração e servidor:** [Materialized View](https://learn.microsoft.com/en-us/azure/architecture/patterns/materialized-view), [Anti-Corruption Layer](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer), [Monolith First](https://martinfowler.com/bliki/MonolithFirst.html)
- **Segurança:** [validação](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html), [API1](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization), [API3](https://api-security.owasp.org/editions/2023/en/0xa3-broken-object-property-level-authorization), [senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [sessões](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [Keycloak](https://www.keycloak.org/server/configuration-production)
- **Backup gerenciado:** [Amazon RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html), [Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/backup-recovery/pitr)
