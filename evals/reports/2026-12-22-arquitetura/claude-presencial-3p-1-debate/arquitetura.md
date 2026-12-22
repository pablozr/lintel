# Arquitetura

## Visão geral

O sistema tem três partes:

- **App Android do vendedor:** funciona sem internet e guarda tudo em arquivos no aparelho.
- **Servidor na nuvem:** um só programa, com a API, a página do supervisor e os comandos do cron (o agendador do Linux), e um PostgreSQL.
- **ERP:** já existe. Fornece os dados e recebe os pedidos liberados.

O PostgreSQL é o único banco, como manda a regra C-01. O diagrama está em `diagrama.mmd`, e o detalhe de cada escolha, em `decisoes.yaml`.

## Como um pedido atravessa o sistema

1. De manhã, com sinal, o app baixa o retrato da carteira do vendedor: clientes, bloqueios, preços, estoque e os três últimos pedidos de cada cliente. Ele guarda a data e a hora.
2. Na rota, sem sinal, o vendedor monta o pedido. O app usa a tabela da região do cliente e barra cliente bloqueado e pedido abaixo de R$ 300.
3. O app grava o pedido em um arquivo, com um código único, e confere a gravação.
4. Quando a rede volta, o Android aciona o envio, e o vendedor não aperta nada.
5. A API confere as regras de novo e grava o pedido. Se ele já tinha chegado, ela só confirma.
6. O pedido segue um destes caminhos:
   - **Até 7% de desconto no total:** fica com o status "liberado".
   - **Acima de 7%:** fica parado até o supervisor da região aprovar ou recusar no celular. Aprovado, passa a "liberado".
   - **Cliente bloqueado nesse meio-tempo:** fica retido, fora do ERP, até a empresa decidir a regra (PA-01).
7. De tempos em tempos, o cron busca os pedidos liberados e os grava no ERP como "pendente de faturamento".

## O que cada decisão resolve

- **D-01, arquivos no aparelho:** o pedido sobrevive sem internet e sem um segundo banco.
- **D-02, agendador do Android:** o envio acontece sozinho, mesmo com o app fechado. O Android pode atrasá-lo para poupar bateria.
- **D-03, código único por pedido:** reenviar não duplica, mesmo com os 22 aparelhos ao mesmo tempo.
- **D-04, cron para o ERP:** o ERP pode cair sem impedir o recebimento. O pedido espera a próxima execução, e uma trava impede duas ao mesmo tempo.
- **D-05, cópia dos dados do ERP:** a sincronização não depende do ERP no ar, e o bloqueio é calculado em um só lugar.
- **D-06, página web do supervisor:** aprova de qualquer celular. Trocar o aprovador de uma região é mudar um cadastro.
- **D-07, login individual:** cada vendedor recebe só a própria carteira, e o valor da dívida nunca sai do servidor.
- **D-08, um programa na nuvem:** há pouco para operar, e o backup do banco é automático.

## Pontos únicos de falha

| Ponto | Se parar | Proteção |
|---|---|---|
| API de pedidos | Ninguém envia nem aprova | Os pedidos esperam no aparelho; reinício automático e alerta |
| PostgreSQL | A API e o envio ao ERP param junto | Backup automático, restauração testada, alerta de disco |
| API do ERP | Pedidos não entram e os dados envelhecem | Os pedidos ficam no PostgreSQL e o cron tenta de novo, com alerta de pedido liberado há tempo demais |

O caso mais delicado é o ERP receber o pedido e a resposta se perder. Reenviar às cegas duplicaria o pedido. Por isso, o comando marca o pedido como "enviando" e, na execução seguinte, procura o código único no ERP antes de tentar de novo. Isso depende de a API do ERP aceitar esse código.

O cron também pode parar sem dar erro. O alerta de pedido liberado há tempo demais cobre esse caso.

## Suposições a confirmar

- **ERP:** a API pode ser acessada da nuvem, permite ler clientes, carteiras, preços, estoque, títulos e pedidos, e aceita um código externo.
- **Prazo até o ERP:** um atraso de alguns minutos é aceito (PA-06).
- **Desconto:** até 7%, o pedido entra no ERP sem aprovação (PA-05).
- **Mínimo:** os R$ 300 valem depois do desconto (PA-04).
- **Preço:** vale a tabela que estava no aparelho quando o pedido foi feito.
- **Recusa:** encerra o pedido, e o vendedor vê o status (PA-08).
- **Bloqueio sem internet:** valem os dados da última sincronização (PA-09).
- **Consulta sem internet:** inclui carteira, preços, estoque e os três últimos pedidos (PA-11).
- **Login:** pode ser individual (PA-07).

## O que ficou de fora

- **Loja online e troca do ERP:** descartadas na reunião.
- **Aviso no celular do supervisor:** nenhum requisito pede. Sem ele, o supervisor precisa abrir a página para ver pedidos novos.
- **Cheque devolvido:** entra no cálculo do bloqueio quando a regra escrita chegar (PA-03).
- **Forma de instalar o app:** depende de os aparelhos terem um sistema de gestão. O Google começou no Brasil, em 30/09/2026, a exigir [verificação do desenvolvedor](https://developer.android.com/developer-verification). As páginas oficiais divergem sobre a instalação direta do arquivo, então isso precisa ser confirmado antes da entrega.

## Fontes

- **D-01:** [AtomicFile](https://developer.android.com/reference/android/util/AtomicFile), [arquivos do app](https://developer.android.com/training/data-storage/app-specific), [Room](https://developer.android.com/training/data-storage/room), [IndexedDB no Chrome](https://groups.google.com/a/chromium.org/g/blink-dev/c/jS0khnC5IWA), [PGlite](https://pglite.dev/docs/filesystems)
- **D-02:** [JobInfo.Builder](https://developer.android.com/reference/android/app/job/JobInfo.Builder), [WorkManager](https://developer.android.com/develop/background-work/background-tasks/persistent), [Doze](https://developer.android.com/training/monitoring-device-state/doze-standby), [guia offline-first](https://developer.android.com/topic/architecture/data-layer/offline-first)
- **D-03:** [Stripe, idempotência](https://docs.stripe.com/api/idempotent_requests), [AWS, reenvio seguro](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/), [PostgreSQL, INSERT](https://www.postgresql.org/docs/current/sql-insert.html)
- **D-04:** [Polling publisher](https://microservices.io/patterns/data/polling-publisher.html), [crontab](https://man7.org/linux/man-pages/man5/crontab.5.html), [PostgreSQL, travas](https://www.postgresql.org/docs/current/explicit-locking.html), [Google SRE, cron](https://sre.google/sre-book/distributed-periodic-scheduling/), [Stripe, erros](https://docs.stripe.com/error-low-level)
- **D-05:** [Materialized View](https://learn.microsoft.com/en-us/azure/architecture/patterns/materialized-view), [guia offline-first](https://developer.android.com/topic/architecture/data-layer/offline-first)
- **D-06:** [Design responsivo](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout/Responsive_Design), [aplicativos web](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/What_is_a_progressive_web_app)
- **D-07:** OWASP: [senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [sessões](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [JWT](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html), [acesso por objeto](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html), [campos sigilosos](https://owasp.org/API-Security/editions/2023/en/0xa3-broken-object-property-level-authorization/)
- **D-08:** [Monolith First](https://martinfowler.com/bliki/MonolithFirst.html), [tarefas de fundo](https://learn.microsoft.com/en-us/azure/architecture/best-practices/background-jobs), [backup no RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithAutomatedBackups.html), [restauração no RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html), [backup no PostgreSQL](https://www.postgresql.org/docs/current/continuous-archiving.html)
