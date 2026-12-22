# Fase 4: Preço, estoque e histórico na hora do pedido

Estado: não iniciada  
Depende de: 3  
ADRs: [0001](../adr/0001-guardar-os-dados-do-app-em-arquivos-no-aparelho.md), [0003](../adr/0003-identificar-cada-pedido-por-um-codigo-unico-criado-no.md), [0005](../adr/0005-manter-no-servidor-uma-copia-dos-dados-do-erp.md)

## Objetivo

O vendedor monta o pedido com o preço da região do cliente, vendo o estoque e os três últimos pedidos, e o app exige o mínimo de R$ 300.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-19.** Copiar do ERP a região dos clientes e as tabelas de preço da Serra, do Litoral e da Capital, guardando cada versão da tabela.
- [ ] **T-20.** Copiar do ERP o estoque e os pedidos anteriores dos clientes.

### Onda 2 (em paralelo)

- [ ] **T-21.** Incluir no retrato da carteira os preços com a versão, o estoque e os três últimos pedidos de cada cliente. (depois de T-19, T-20)
- [ ] **T-26.** Conferir na API o preço, pela versão da tabela que veio no pedido, e o mínimo. (depois de T-19)

### Onda 3 (em paralelo)

- [ ] **T-22.** Aplicar no app o preço da região do cliente e gravar no pedido a versão da tabela usada. (depois de T-21)
- [ ] **T-23.** Mostrar no app o estoque com a data e a hora da sincronização. (depois de T-21)
- [ ] **T-24.** Mostrar os três últimos pedidos, com produtos e quantidades, ao iniciar um pedido. (depois de T-21)

### Onda 4

- [ ] **T-25.** Impedir no app a conclusão de pedido abaixo de R$ 300. (depois de T-22)

## Fica fora

- Desconto e o mínimo calculado depois dele (parte da RN-05), que são a fase 5.
- Títulos e bloqueio de cliente, que são a fase 6.
- Estoque em tempo real, que não faz parte do projeto.

## Entregáveis

- App que monta um pedido com preços, estoque e histórico reais do ambiente de homologação.

## Pronto quando

- [ ] O mesmo produto aparece com o preço da região de cada cliente. **Verificar:** Teste automático com um produto de preços diferentes nas 3 tabelas e um cliente por região. Cada pedido usa o preço da sua tabela.
- [ ] Um pedido de R$ 299,99 não é concluído, e um de R$ 300,00 é. **Verificar:** Teste automático dos dois valores no app e na API. Na API, o de R$ 299,99 não gera item na fila do ERP.
- [ ] O estoque aparece com a data e a hora da última sincronização. **Verificar:** Sincronizar, anotar a hora, ligar o modo avião e consultar um produto mais tarde. A tela mostra o estoque e a hora anotada, no formato "13/01 08:00".
- [ ] O vendedor vê os 3 pedidos mais recentes do cliente, ou os que houver. **Verificar:** Teste automático com um cliente de 5 pedidos e outro de 1. O primeiro mostra os 3 mais recentes, e o segundo mostra 1.
- [ ] Um pedido feito com uma tabela antiga passa na conferência depois que a tabela muda. **Verificar:** Teste automático que muda o preço depois da sincronização e envia o pedido com a versão anterior. A API o aceita com o preço antigo.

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

### RN-01

O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital.

**Critérios de aceite**

- Dado um cliente da Serra, quando o vendedor inclui um produto no pedido, então o preço é o da tabela da Serra.
- Um mesmo produto com preços diferentes nas 3 tabelas aparece com o preço da região de cada cliente.

### RN-05

O valor mínimo do pedido é de R$ 300.

**Critérios de aceite**

- Um pedido de R$ 299,99 não pode ser concluído.
- Um pedido de R$ 300,00 pode ser concluído.

## Notas para o agente

- Falta decidir o que a API faz com o pedido reprovado no preço ou no mínimo. Resolva na arquitetura antes da T-26.
- Supõe-se que vale o preço da tabela que estava no aparelho. Confirme com Cláudio.
- PA-11 em aberto. Supõe-se que preços e últimos pedidos também são consultados sem internet.
- Meça o tamanho do retrato com uma carteira real. A ADR 0005 só reabre a escolha do retrato completo se ele ficar pesado.

_Gerado pelo Lintel de roadmap.yaml._
