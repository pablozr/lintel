# Fase 7: Últimos pedidos e estoque na hora da venda

Estado: não iniciada  
Depende de: 4  
ADRs: [0001](../adr/0001-guardar-os-dados-offline-do-app-android-em-arquivos-json.md), [0002](../adr/0002-disparar-a-sincronizacao-pelo-jobscheduler-do-android.md), [0005](../adr/0005-integrar-com-o-erp-por-uma-fila-no-postgresql.md)

## Objetivo

Ao fazer um pedido, o vendedor vê os três últimos pedidos do cliente e o estoque, com a data e a hora dos dados.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-39.** Copiar do ERP os pedidos anteriores dos clientes, com produtos e quantidades.
- [ ] **T-40.** Copiar do ERP o estoque dos produtos, com a data e a hora da cópia.

### Onda 2

- [ ] **T-41.** Incluir nos dados do app os três pedidos mais recentes de cada cliente da carteira, o estoque e a data e a hora da cópia do estoque. (depois de T-39, T-40)

### Onda 3 (em paralelo)

- [ ] **T-42.** Mostrar os três últimos pedidos, com produtos e quantidades, quando o vendedor inicia um pedido. (depois de T-41)
- [ ] **T-43.** Mostrar o estoque de cada produto com a data e a hora da cópia, no formato "13/01 08:00". (depois de T-41)

## Fica fora

- Estoque em tempo real. Sem internet não há como, e a reunião combinou mostrar a data e a hora.
- Reserva de estoque ou impedimento de venda sem estoque. Nenhum requisito pede.
- Repetir um pedido anterior com um toque. Nenhum requisito pede.

## Entregáveis

- A tela de pedido com os três últimos pedidos e o estoque datado, também sem internet.

## Pronto quando

- [ ] Um cliente com 5 pedidos anteriores mostra os 3 mais recentes, e um com 1 mostra esse único. **Verificar:** Iniciar um pedido para cada um dos dois clientes e comparar datas, produtos e quantidades com o ERP de homologação.
- [ ] Sem internet, o estoque aparece com a data e a hora da última cópia. **Verificar:** Usar uma cópia do estoque de 13/01 às 08:00, sincronizar, ligar o modo avião e consultar o produto às 11:00. A tela mostra o estoque das 08:00 e "13/01 08:00".
- [ ] Um download interrompido não estraga os dados do aparelho. **Verificar:** Teste automático que corta a resposta no meio. O app continua com os dados e a hora da sincronização anterior.

## Requisitos

### RF-06

Quando o vendedor for fazer um pedido, o sistema deve mostrar os três últimos pedidos do cliente.

**Critérios de aceite**

- Dado um cliente com 5 pedidos anteriores, quando o vendedor inicia um pedido, então vê os 3 mais recentes, com os produtos e as quantidades.
- Dado um cliente com 1 pedido anterior, quando o vendedor inicia um pedido, então vê esse único pedido.

### RF-07

O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora dela.

**Critérios de aceite**

- Dada uma sincronização feita em 13/01 às 08:00, quando o vendedor consulta um produto às 11:00 sem internet, então vê o estoque das 08:00 com a indicação "13/01 08:00".

## Notas para o agente

- A hora na tela é a da cópia feita do ERP, como manda a ADR 0005, e não a hora em que o aparelho baixou os dados.
- Os dados do app são lidos inteiros na memória. Meça o tamanho com a maior carteira da homologação, porque a ADR 0001 só supõe que ela cabe.
- Em aberto: se os últimos pedidos precisam aparecer sem internet (PA-11). A arquitetura supôs que sim.

_Gerado pelo Lintel de roadmap.yaml._
