# Arquitetura

## Visão geral

O vendedor usa um app Android que guarda tudo o que precisa no próprio aparelho. Um servidor na nuvem recebe os pedidos, aplica as regras e os repassa ao ERP. O supervisor decide os descontos em uma página web, pelo celular.

No servidor há um processo e um banco PostgreSQL. As "Rotinas do ERP" aparecem separadas no diagrama porque têm outro papel, mas rodam nesse mesmo processo.

## Como um pedido atravessa o sistema

1. **Antes da rota.** Com internet, o app baixa a carteira do vendedor, os preços da região de cada cliente, o estoque, os três últimos pedidos e a marca de bloqueio. O valor da dívida não sai do servidor.
2. **Sem sinal.** O vendedor monta o pedido. O app confere o bloqueio e o mínimo de R$ 300, cria um código único e grava o pedido em um arquivo.
3. **O sinal volta.** O Android dispara o envio. Se a resposta se perder, o app envia de novo, e o servidor reconhece o código e não duplica.
4. **No servidor.** As regras são conferidas outra vez. Desconto de até 7% do total segue para a fila. Acima disso, o pedido fica parado.
5. **Aprovação.** O supervisor da região aprova ou recusa. Só o aprovado vai para a fila.
6. **No ERP.** A rotina grava o pedido como "pendente de faturamento". Se o ERP não responder, ela tenta depois.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| D-01: app Android nativo | Trabalhar horas sem sinal e enviar com o app fechado |
| D-02: arquivos no aparelho | Guardar dados offline sem um segundo banco |
| D-03: agendador e código único | Enviar sozinho, sem perda nem repetição |
| D-04: fila no PostgreSQL | Receber o pico das 18h mesmo com o ERP lento |
| D-05: cópia dos dados do ERP | Sincronizar sem pesar no ERP e filtrar carteira e dívida |
| D-06: página do supervisor | Aprovar em qualquer celular |
| D-07: login próprio | Saber quem é a pessoa, a carteira e a região dela |
| D-08: nuvem com banco gerenciado | Receber pela internet e ter backup sem equipe dedicada |

**A C-01 tem um custo no aparelho.** O caminho que o Android recomenda para muitos dados locais é o Room, que usa SQLite, e a regra o proíbe. Arquivos atendem os requisitos, mas as buscas e o controle de gravação passam a ser código nosso (D-02). Pelo mesmo motivo, o envio usa o JobScheduler, e não o WorkManager (D-03).

## Chokepoints

- **Servidor:** se parar, nada sincroniza. Os pedidos esperam nos aparelhos, e o processo reinicia sozinho.
- **PostgreSQL:** se parar, nenhum pedido entra. Precisa de backup automático com restauração testada.
- **ERP:** não sabemos quanto a API aguenta. A fila segura os pedidos, e o teste de carga vai na homologação.

## O que foi suposto

- A API do ERP permite **ler** clientes, preços, estoque, títulos e histórico. Na reunião só se falou da entrada de pedidos. Se ela não permitir, a D-05 precisa de outra forma de leitura.
- A API permite consultar um pedido pelo nosso código. Sem isso, uma resposta perdida pode duplicar o pedido no ERP.
- A nuvem é aceita, e o ERP pode ser alcançado a partir dela.
- Pedido offline de cliente bloqueado depois fica **retido** no servidor até a PA-01 ser decidida.
- Até 7% de desconto, o pedido segue direto para o ERP (PA-05). O mínimo de R$ 300 vale depois do desconto (PA-04). O pedido recusado é encerrado (PA-08).

## O que ficou de fora

- Loja online e troca do ERP, descartadas na reunião.
- Aviso ao supervisor quando há pedido parado: nenhum requisito pede.
- Regra de cheque devolvido, até a resposta da PA-03.
- Broker de mensagens, provedor de identidade e segundo servidor: nenhum requisito precisa deles.

## Fontes

- Aparelho: [armazenamento do app](https://developer.android.com/training/data-storage/app-specific), [AtomicFile](https://developer.android.com/reference/android/util/AtomicFile), [camada de dados](https://developer.android.com/topic/architecture/data-layer), [backup automático](https://developer.android.com/identity/data/autobackup), [PGlite](https://github.com/electric-sql/pglite), [apps privados](https://support.google.com/googleplay/work/answer/6145139?hl=en)
- Web: [remoção de dados no navegador](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), [Background Sync no Chromium](https://chromium.googlesource.com/chromium/src/+/main/content/public/browser/background_sync_parameters.cc), [Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API), [notificações web no iOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- Envio: [JobInfo.Builder](https://developer.android.com/reference/android/app/job/JobInfo.Builder), [Doze](https://developer.android.com/training/monitoring-device-state/doze-standby), [WorkManager](https://developer.android.com/topic/libraries/architecture/workmanager), [repetição segura](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/), [INSERT no PostgreSQL](https://www.postgresql.org/docs/current/sql-insert.html)
- ERP: [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [fila para picos](https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling), [RabbitMQ](https://www.rabbitmq.com/docs/reliability), [Materialized View](https://learn.microsoft.com/en-us/azure/architecture/patterns/materialized-view), [Cache-Aside](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside)
- Login: [senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [sessões](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [Keycloak](https://www.keycloak.org/high-availability/single-cluster/concepts-memory-and-cpu-sizing)
- Hospedagem: [restauração no RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html), [backup contínuo no PostgreSQL](https://www.postgresql.org/docs/current/continuous-archiving.html), [VPN site-to-site](https://docs.aws.amazon.com/vpn/latest/s2svpn/VPC_VPN.html)
