# Arquitetura do sistema de pedidos

## Visão geral

O vendedor registra o pedido em um app Android que funciona sem internet. O app envia os pedidos a um servidor quando a conexão volta. O servidor confere as regras, segura os descontos acima de 7% e põe os demais em uma fila. Um segundo processo, o integrador, executa as tarefas da fila: leva os pedidos ao ERP e traz de lá clientes, preços e estoque.

São dois processos em uma máquina e um PostgreSQL, que guarda também a fila. O ERP continua como está.

## Como um pedido atravessa o sistema

1. **Antes da rota.** Com internet, o app baixa um pacote com a carteira do vendedor, preços, estoque, bloqueios e os três últimos pedidos de cada cliente.
2. **Na visita, sem sinal.** O app mostra o estoque com a data e a hora da leitura, impede pedido para cliente bloqueado e aplica o preço da região e o mínimo de R$ 300. O pedido concluído vira um arquivo no aparelho, com um identificador único.
3. **Quando o sinal volta.** O Android executa a tarefa de envio, sem ação do vendedor. Se o mesmo pedido chegar duas vezes, o servidor guarda um só.
4. **No servidor.** As regras são conferidas de novo. Até 7% de desconto no total, o pedido vai para a fila. Acima disso, espera o supervisor da região, que aprova ou recusa em uma página no celular.
5. **No ERP.** O integrador grava o pedido como "pendente de faturamento". Se o ERP estiver fora do ar, o pedido espera na fila.
6. **De volta ao vendedor.** A sincronização seguinte mostra a situação de cada pedido: recebido, aguardando aprovação, recusado, retido ou no ERP.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| D-01: arquivos no aparelho | Registrar pedidos sem internet, com o PostgreSQL como único banco |
| D-02: JobScheduler | Enviar sem o vendedor apertar botão |
| D-03: identificador único e conferência no servidor | Não perder nem repetir pedidos no pico, mesmo com dados velhos no aparelho |
| D-04: página do supervisor | Aprovar em qualquer celular e trocar o aprovador por cadastro |
| D-05: fila no PostgreSQL | Receber pedidos mesmo com o ERP lento ou parado |
| D-06: cópia dos dados do ERP | Sincronizar sem depender do ERP e sem trazer o valor da dívida |
| D-07: login com Django | Mostrar a cada vendedor só a carteira dele |
| D-08: máquina virtual e banco gerenciado | Operar poucas peças, com backup automático |
| D-09: fila única para o segundo plano | Repetir, registrar e vigiar envios e leituras do ERP do mesmo jeito |

A decisão mais discutível é a D-01. Arquivos atendem porque cada vendedor carrega poucos dados, lidos e trocados por inteiro. O preço é fazer buscas em memória e não ter transação entre arquivos. Vale medir o tamanho real do catálogo no aparelho da empresa antes de construir o resto.

A D-02 tem um limite que precisa ser aceito: o Android pode adiar o envio para poupar bateria. O sistema garante o envio sem ação do vendedor, mas não um prazo em minutos.

Na D-09, uma trava permite só uma leitura do ERP por vez, e o integrador executa duas tarefas ao mesmo tempo. Uma leitura lenta não segura os pedidos. O resgate de tarefas presas e a limpeza das antigas precisam ser configurados desde o início. Falta testar que pedido e tarefa são gravados ou desfeitos juntos: o código da biblioteca indica isso, mas a documentação não afirma para o Django.

## Chokepoints

- **Servidor de pedidos:** roda em uma só máquina. Se parar, os pedidos ficam nos aparelhos e sobem depois. A aprovação também para.
- **PostgreSQL:** guarda pedidos, fila e sessões. Precisa de backup automático, restauração testada e alerta de disco.
- **ERP:** se a API cair, os pedidos esperam na fila e os dados do app envelhecem. A hora da leitura fica visível.

Há um risco que depende do ERP. Se a resposta dele se perder, o integrador precisa consultar se o pedido entrou. Sem essa consulta na API, o caso vai para conferência de uma pessoa, e ainda resta chance de repetição.

## Suposições a confirmar

- Cliente bloqueado depois do pedido: o pedido fica retido até a decisão (PA-01).
- Litoral: Cláudio aprova por enquanto (PA-02).
- Cheque devolvido: fora da conta até a regra escrita (PA-03).
- Mínimo de R$ 300: vale sobre o total com desconto (PA-04).
- Desconto de até 7%: segue direto ao ERP (PA-05).
- Pedido recusado: é encerrado, e o vendedor faz outro (PA-08).
- Mudança de preço enquanto o aparelho está sem sinal: vale a tabela que estava nele.
- A API do ERP permite ler os dados e localizar um pedido pela nossa referência, e aceita duas chamadas ao mesmo tempo.

## O que ficou de fora

- Loja online para o cliente final e troca do ERP, descartadas na reunião.
- Aviso ao supervisor quando chega um pedido. Nenhum requisito pede, mas sem ele o pedido pode ficar parado.
- Forma de instalar e atualizar o app nos aparelhos, a definir com a TI.

## Fontes

- **Aparelho:** [AtomicFile](https://developer.android.com/reference/android/util/AtomicFile), [arquivos do app](https://developer.android.com/training/data-storage/app-specific), [backup automático do Android](https://developer.android.com/identity/data/autobackup), [Android Keystore](https://developer.android.com/privacy-and-security/keystore)
- **Envio:** [JobInfo.Builder](https://developer.android.com/reference/android/app/job/JobInfo.Builder), [Doze e App Standby](https://developer.android.com/training/monitoring-device-state/doze-standby), [app que funciona primeiro sem internet](https://developer.android.com/topic/architecture/data-layer/offline-first)
- **Fila e repetição:** [SELECT](https://www.postgresql.org/docs/current/sql-select.html), [INSERT](https://www.postgresql.org/docs/current/sql-insert.html), [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [AWS Builders Library](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/), [filas no PostgreSQL em produção](https://brandur.org/postgres-queues), [Procrastinate, tarefas periódicas](https://procrastinate.readthedocs.io/en/stable/howto/advanced/cron.html), [Procrastinate, tarefas presas](https://procrastinate.readthedocs.io/en/stable/howto/production/retry_stalled_jobs.html)
- **Login e acesso:** [Django, autenticação](https://docs.djangoproject.com/en/5.2/topics/auth/), [Django, sessões](https://docs.djangoproject.com/en/5.2/topics/http/sessions/), [OWASP API1](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization), [OWASP API3](https://api-security.owasp.org/editions/2023/en/0xa3-broken-object-property-level-authorization)
- **Hospedagem:** [backups do Amazon RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithAutomatedBackups.html), [systemd](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html), [AWS Site-to-Site VPN](https://docs.aws.amazon.com/vpn/latest/s2svpn/VPC_VPN.html)

As demais fontes, com as opções descartadas, estão em `decisoes.yaml`.
