# Fase 2: Pedido dentro do ERP sem digitação

Estado: não iniciada  
Depende de: 1  
ADRs: [0004](../adr/0004-rodar-um-processo-e-um-postgresql-em-um-so-servidor.md), [0005](../adr/0005-enviar-pedidos-ao-erp-por-uma-fila-no-postgresql.md)

## Objetivo

O pedido que sobe do aparelho aparece na homologação do ERP como "pendente de faturamento", sem ninguém digitar.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-08.** Criar a tabela de fila do ERP e gravar nela o pedido liberado, na mesma transação da liberação.
- [ ] **T-09.** Criar o cliente da API do ERP que grava um pedido com o nosso código e o status "pendente de faturamento", e que busca um pedido por esse código.
- [ ] **T-12.** Trocar os clientes e produtos de exemplo do app por códigos que existem na homologação do ERP.

### Onda 2

- [ ] **T-10.** Criar a tarefa que lê a fila, grava o pedido no ERP e o marca como enviado. Se o ERP estiver fora do ar, o pedido fica na fila para nova tentativa. (depois de T-08, T-09)

### Onda 3 (em paralelo)

- [ ] **T-11.** Tratar o envio sem resposta, com a busca do código no ERP antes de reenviar. (depois de T-10)
- [ ] **T-13.** Gerar um alerta para a TI quando a fila atrasar, com limite configurável. (depois de T-10)

## Fica fora

- Pedido com desconto. Nesta fase o app não oferece desconto, e todo pedido recebido é liberado.
- Pedido aprovado pelo supervisor, que é a fase 6 e usa a mesma fila.
- ERP de produção, que é a fase 7.

## Entregáveis

- Pedido feito no aparelho e visível na homologação do ERP.
- Fila que segura os pedidos enquanto o ERP está fora do ar.

## Pronto quando

- [ ] Um pedido feito no aparelho aparece no ERP com o status "pendente de faturamento". **Verificar:** Concluir um pedido no app e abri-lo na homologação do ERP. Cliente, produtos, quantidades e status conferem.
- [ ] O ERP fora do ar não impede o aparelho de enviar. **Verificar:** Teste automático com um ERP simulado desligado. A API confirma o pedido, ele fica na fila e entra no ERP quando o simulado volta.
- [ ] Um envio sem resposta não cria pedido repetido no ERP. **Verificar:** Teste automático em que o ERP simulado grava e não responde. A tarefa busca o código, encontra o pedido e não o grava de novo.
- [ ] A TI é avisada quando a fila atrasa. **Verificar:** Desligar o ERP simulado, esperar passar o limite configurado e ver o alerta.

## Requisitos

### RF-08

Quando um pedido for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento".

**Critérios de aceite**

- Dado um pedido aprovado, quando ele é enviado pela API do ERP, então aparece no ERP com o status "pendente de faturamento", sem digitação do escritório.

## Notas para o agente

- PA-05 em aberto: supomos que o pedido com até 7% de desconto entra no ERP sem conferência do escritório. Outra resposta muda o momento da liberação.
- PA-06 em aberto: não há prazo definido para o pedido do pico estar no ERP. Por isso o limite do alerta é configurável.
- Se a API do ERP não buscar pelo código, a T-11 muda. O envio sem resposta fica parado até uma pessoa conferir e nunca é reenviado sozinho.
- A arquitetura não diz por onde o alerta chega à TI. Combine com o Diego antes da T-13.

_Gerado pelo Lintel de roadmap.yaml._
