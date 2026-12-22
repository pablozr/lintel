# Fase 4: Preço, estoque e últimos pedidos sem internet

Estado: não iniciada  
Depende de: 3  
ADRs: [0002](../adr/0002-guardar-os-dados-do-aparelho-em-arquivos-json.md), [0006](../adr/0006-copiar-os-dados-do-erp-por-leitura-periodica.md), [0007](../adr/0007-aplicar-as-regras-no-app-e-conferi-las-no-servidor.md)

## Objetivo

Sem internet, o vendedor monta o pedido com o preço da região do cliente e vê os três últimos pedidos e o estoque com data e hora.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-21.** Ler do ERP os produtos com preço por região e o estoque, e guardar no PostgreSQL também as tabelas de preço anteriores, cada uma com identificação própria.
- [ ] **T-22.** Ler do ERP os últimos pedidos de cada cliente, com produtos e quantidades.

### Onda 2

- [ ] **T-23.** Incluir na sincronização os preços, o estoque, os três últimos pedidos de cada cliente da carteira, a hora da sincronização e a hora da última leitura do ERP. (depois de T-21, T-22)

### Onda 3 (em paralelo)

- [ ] **T-24.** Mostrar os três últimos pedidos do cliente quando o vendedor inicia um pedido. (depois de T-23)
- [ ] **T-25.** Calcular o pedido no app pela tabela da região do cliente e gravar no pedido o preço visto e a identificação da tabela. (depois de T-23)
- [ ] **T-26.** Mostrar o estoque com a data e a hora da sincronização e, se a leitura do ERP estiver atrasada, também a hora dela. (depois de T-23)
- [ ] **T-27.** Medir no aparelho da empresa o tempo de abertura e a memória usada com a maior carteira real, e registrar o resultado. (depois de T-23)

## Fica fora

- Conferência do preço no servidor, que é a fase 5.
- Desconto, mínimo e bloqueio, que são a fase 5.
- Estoque em tempo real, que não faz parte do projeto.

## Entregáveis

- Tela de pedido com preço da região, últimos pedidos e estoque, funcionando sem internet.
- Registro da medição com a maior carteira real.

## Pronto quando

- [ ] O mesmo produto aparece com o preço da região de cada cliente. **Verificar:** Teste automático com um produto de preços diferentes em Serra, Litoral e Capital, e um cliente de cada região.
- [ ] O vendedor vê os três pedidos mais recentes do cliente, com produtos e quantidades. **Verificar:** No modo avião, iniciar um pedido para um cliente com 5 pedidos e ver os 3 mais recentes. Com um cliente de 1 pedido, ver só esse.
- [ ] O estoque mostra a data e a hora da sincronização. **Verificar:** Sincronizar, ligar o modo avião e consultar um produto mais tarde. O estoque e o horário são os da sincronização, no formato "13/01 08:00".
- [ ] O pedido guarda a tabela de preço que o vendedor viu. **Verificar:** Teste automático que muda o preço no servidor depois da venda sem internet. O pedido chega com o preço e a tabela antigos, e o servidor ainda tem essa tabela.
- [ ] A maior carteira real cabe no aparelho da empresa. **Verificar:** Ler o registro da T-27 e abrir essa carteira no aparelho sem o app fechar por falta de memória.

## Requisitos

### RN-01

O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital.

**Critérios de aceite**

- Dado um cliente da Serra, quando o vendedor inclui um produto no pedido, então o preço é o da tabela da Serra.
- Um mesmo produto com preços diferentes nas 3 tabelas aparece com o preço da região de cada cliente.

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

- A ADR 0006 está como proposta: se a API do ERP não ler preços, estoque ou últimos pedidos, esta fase muda.
- PA-11 em aberto: a resposta pode tirar ou acrescentar dados na cópia do aparelho.
- Se a maior carteira não couber na memória, a suposição da ADR 0002 caiu. Avise antes de seguir.
- A fase 5 usa a identificação da tabela de preço para refazer a conta no servidor.

_Gerado pelo Lintel de roadmap.yaml._
