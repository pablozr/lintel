# Arquitetura proposta

## Visão geral

O vendedor usa um app Android que funciona com os dados guardados no aparelho. Um único processo na nuvem recebe os pedidos, aplica as regras e conversa com o ERP. O PostgreSQL é o único banco. O supervisor aprova numa página web, pelo celular.

A ideia central: **nenhuma etapa espera a seguinte**. Sem internet, o pedido espera no aparelho. Sem ERP, espera numa fila no PostgreSQL.

## Como um pedido atravessa o sistema

1. **Antes da rota.** O app sincroniza a carteira, os preços da região, o estoque com data e hora, a marca de bloqueio e os três últimos pedidos de cada cliente.
2. **No cliente, sem sinal.** O app calcula o preço, confere o mínimo e o bloqueio, e grava o pedido num arquivo com um identificador único.
3. **Quando há rede.** O Android aciona o envio. O pedido só deixa de ser pendente no aparelho depois da confirmação da API.
4. **No servidor.** A API confere as regras de novo e escolhe um destino:
   - **liberado**, com desconto de até 7%;
   - **aguardando aprovação**, com desconto acima de 7% no total;
   - **retido**, se alguma conferência falhar, como a de cliente bloqueado antes de o pedido subir.
5. **Aprovação.** O supervisor da região aprova ou recusa. O recusado não vai para o ERP.
6. **No ERP.** O integrador envia o pedido liberado ou aprovado, que entra como "pendente de faturamento".

Na sincronização seguinte, o app mostra ao vendedor a situação de cada pedido.

## O que cada decisão resolve

| Decisão | Resolve | Principal custo |
|---|---|---|
| D-01: arquivos no aparelho | Vender sem internet, respeitando a C-01 | O app cuida da gravação segura e das buscas |
| D-02: envio pelo Android | Enviar sem ação do vendedor | O Android escolhe a hora exata |
| D-03: identificador criado no aparelho | Reenviar sem repetir pedido | Exige também um número curto para as pessoas |
| D-04: fila no PostgreSQL | Receber pedidos com o ERP fora do ar | O pedido chega ao ERP um pouco depois |
| D-05: conferência no servidor | Barrar decisões tomadas com dados velhos | As regras existem em dois lugares |
| D-06: página do supervisor | Aprovar em qualquer celular | Não avisa que há pedido esperando |
| D-07: login próprio e dados filtrados | Separar carteiras e esconder a dívida | O sistema cuida de senhas e acessos |
| D-08: máquina virtual e banco gerenciado | Acesso pela internet e backup | Custo mensal; instância única pode parar |

**O efeito da C-01.** No Android, o caminho comum seria o Room com o WorkManager. Os dois usam SQLite, que a regra proíbe. Por isso a proposta usa arquivos (D-01) e o agendador do próprio Android (D-02). Funciona para o tamanho de uma carteira, mas dá mais trabalho.

**Pedidos repetidos no ERP.** O identificador evita repetição entre o aparelho e a API. Entre a API e o ERP, a garantia depende do que a API do ERP oferece. Se ela não permitir consultar por esse identificador, um envio sem resposta vai para conferência manual (D-04).

## Chokepoints

- **API:** um processo em uma máquina. Se parar, os pedidos esperam no aparelho, mas a aprovação fica fora do ar.
- **PostgreSQL:** guarda os pedidos e a fila. A proteção é o backup com recuperação a um ponto no tempo, com a restauração testada.
- **ERP:** se cair, a fila segura os envios, e os cadastros ficam com a data da última cópia.

## Suposições a confirmar

- A API do ERP permite ler clientes, carteiras, títulos, preços, estoque e pedidos anteriores.
- A nuvem é permitida e consegue chamar a API do ERP.
- Se a tabela de preço mudar com o vendedor sem sinal, vale o preço mostrado a ele. O pedido registra a versão da tabela usada.
- O mínimo de R$ 300 vale depois do desconto (PA-04), e o desconto de até 7% dispensa o escritório (PA-05).
- O pedido de cliente bloqueado antes do envio fica retido até a decisão da PA-01. Aceitar ou recusar depois muda uma regra, não a arquitetura.
- Cheque devolvido não conta como título vencido até chegar a regra escrita (PA-03).

## O que ficou de fora

- **Loja online e troca do ERP:** descartadas na reunião.
- **Aviso de aprovação pendente:** nenhum requisito pede.
- **Segunda máquina e banco em alta disponibilidade:** nenhum requisito define tempo máximo parado.
- **Linguagem do servidor, provedor de nuvem e forma de instalar o app:** não mudam o desenho e ficam para o planejamento.

## Fontes

- **Aparelho:** [AtomicFile](https://developer.android.com/reference/androidx/core/util/AtomicFile), [armazenamento do app](https://developer.android.com/training/data-storage/app-specific), [Room](https://developer.android.com/training/data-storage/room), [cotas do navegador](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), [PGlite 0.4](https://electric.ax/blog/2026/03/25/announcing-pglite-v04)
- **Envio automático:** [JobInfo.Builder](https://developer.android.com/reference/android/app/job/JobInfo.Builder), [Doze](https://developer.android.com/training/monitoring-device-state/doze-standby), [WorkManager](https://developer.android.com/develop/background-work/background-tasks/persistent)
- **Pedidos e fila:** [INSERT no PostgreSQL](https://www.postgresql.org/docs/current/sql-insert.html), [SELECT e SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [repetição segura, AWS](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/), [filas em produção, Brandur](https://brandur.org/postgres-queues)
- **Acesso e aprovação:** [senhas, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [sessões, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [autorização por registro, OWASP](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization), [CSRF, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- **Hospedagem:** [recuperação no RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html), [alta disponibilidade no Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/high-availability), [arquivamento contínuo](https://www.postgresql.org/docs/current/continuous-archiving.html)

A lista completa, por decisão, está em `decisoes.yaml`.
