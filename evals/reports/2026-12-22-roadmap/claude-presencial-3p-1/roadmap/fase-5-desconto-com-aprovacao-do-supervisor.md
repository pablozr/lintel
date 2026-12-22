# Fase 5: Desconto com aprovação do supervisor

Estado: não iniciada  
Depende de: 4  
ADRs: [0003](../adr/0003-identificar-cada-pedido-por-um-codigo-unico-criado-no.md), [0004](../adr/0004-entregar-os-pedidos-ao-erp-por-uma-fila-no-postgresql.md), [0006](../adr/0006-aprovar-descontos-em-uma-pagina-web-aberta-no-celular-do.md), [0007](../adr/0007-identificar-cada-pessoa-por-login-individual-com-sessao-no.md)

## Objetivo

O vendedor dá desconto no pedido, e o que passa de 7% espera o supervisor da região aprovar ou recusar pelo celular.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-27.** Permitir desconto no pedido do app e calcular o percentual sobre o total, com o mínimo de R$ 300 conferido depois do desconto.
- [ ] **T-28.** Recalcular o desconto e o mínimo na API, enfileirar o pedido com até 7% e deixar parado o que passar disso.
- [ ] **T-29.** Criar o cadastro que liga cada região ao seu aprovador.

### Onda 2 (em paralelo)

- [ ] **T-30.** Criar as rotas que listam, aprovam e recusam os pedidos parados da região do supervisor, gravando quem decidiu e quando. (depois de T-28, T-29)
- [ ] **T-33.** Mostrar no app o status dos pedidos enviados, atualizado na sincronização. (depois de T-28)

### Onda 3 (em paralelo)

- [ ] **T-31.** Colocar o pedido aprovado na fila do ERP, na mesma transação da aprovação, e encerrar o recusado. (depois de T-30)
- [ ] **T-32.** Montar a página do supervisor para celular, com login, lista de pedidos parados e botões de aprovar e recusar. (depois de T-30)

## Fica fora

- Aviso no celular quando chega pedido novo, que nenhum requisito pede. O supervisor abre a página para ver.
- Devolução do pedido recusado ao vendedor para correção, que depende da PA-08.
- Pedido retido por bloqueio do cliente, que é a fase 6.

## Entregáveis

- Página de aprovação funcionando no celular e pedidos aprovados chegando ao ERP de homologação.

## Pronto quando

- [ ] Um pedido com exatos 7% segue para o ERP, e um com 7,01% fica parado. **Verificar:** Teste automático dos dois valores na API. Só o primeiro gera item na fila.
- [ ] O desconto é medido no total do pedido, não no item. **Verificar:** Teste automático com pedido de R$ 1.000 e R$ 50 de desconto em um item de R$ 100. O resultado é 5%, sem aprovação.
- [ ] O supervisor da Serra aprova um pedido da Serra com 8%, e o da Capital não consegue. **Verificar:** Teste automático das duas tentativas pela API. Depois, abrir a página no celular como supervisor da Serra, aprovar e conferir o pedido no ERP de homologação.
- [ ] Um pedido recusado não entra no ERP, e o vendedor vê o status. **Verificar:** Recusar um pedido na página, conferir que não há item na fila e sincronizar o app. O pedido aparece como recusado.
- [ ] Cada decisão guarda quem decidiu e quando. **Verificar:** Teste automático que aprova um pedido e recusa outro e confere a pessoa e a hora gravadas.
- [ ] Trocar o aprovador do Litoral não exige mudar o código. **Verificar:** Teste automático que muda o cadastro e confere que o novo aprovador vê os pedidos do Litoral e o anterior não.

## Requisitos

### RF-03

Se o desconto do pedido passar de 7%, então o sistema deve manter o pedido parado até a aprovação.

**Critérios de aceite**

- Dado um pedido com 7,01% de desconto, quando ele é enviado, então fica aguardando aprovação e não entra no ERP.
- Dado um pedido parado por desconto, quando ele é aprovado, então segue para o ERP.

### RF-04

O sistema deve permitir que o supervisor aprove pelo celular os pedidos com desconto acima de 7%.

**Critérios de aceite**

- Dado um pedido aguardando aprovação, quando o supervisor da região o abre no celular, então consegue aprová-lo sem usar o computador.

### RF-08

Quando um pedido for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento".

**Critérios de aceite**

- Dado um pedido aprovado, quando ele é enviado pela API do ERP, então aparece no ERP com o status "pendente de faturamento", sem digitação do escritório.

### RF-10

O sistema deve permitir que o supervisor recuse um pedido com desconto acima de 7%.

**Critérios de aceite**

- Dado um pedido aguardando aprovação, quando o supervisor o recusa, então o pedido não entra no ERP.

### RN-02

O vendedor pode dar até 7% de desconto sem aprovação.

**Critérios de aceite**

- Um pedido com exatos 7% de desconto não precisa de aprovação do supervisor.

### RN-03

O limite de 7% de desconto vale para o total do pedido, não para cada item.

**Critérios de aceite**

- Um pedido de R$ 1.000 com R$ 50 de desconto em um único item de R$ 100 tem 5% de desconto e não precisa de aprovação.

### RN-04

Desconto acima de 7% precisa da aprovação do supervisor da região.

**Critérios de aceite**

- Dado um pedido da Serra com 8% de desconto, quando ele aguarda aprovação, então o supervisor da Serra pode aprovar e o da Capital não.

### RN-05

O valor mínimo do pedido é de R$ 300.

**Critérios de aceite**

- Um pedido de R$ 299,99 não pode ser concluído.
- Um pedido de R$ 300,00 pode ser concluído.

## Notas para o agente

- PA-02 em aberto. Cadastre Cláudio como aprovador do Litoral até ele definir outra pessoa.
- PA-04 em aberto. Supõe-se que o mínimo de R$ 300 vale depois do desconto.
- PA-05 em aberto. Se o escritório precisar aprovar pedidos com até 7%, a T-28 muda.
- PA-08 em aberto. Supõe-se que a recusa encerra o pedido.
- PA-10 em aberto. A página atende qualquer celular, com ou sem o Android da empresa.
- A ADR 0007 está como proposta, e o login do supervisor depende dela (PA-07).
- Duas aprovações seguidas do mesmo pedido não podem gerar dois itens na fila.

_Gerado pelo Lintel de roadmap.yaml._
