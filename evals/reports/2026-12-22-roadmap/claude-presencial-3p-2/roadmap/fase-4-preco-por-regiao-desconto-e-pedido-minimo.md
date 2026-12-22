# Fase 4: Preço por região, desconto e pedido mínimo

Estado: não iniciada  
Depende de: 3  
ADRs: [0001](../adr/0001-guardar-os-dados-offline-do-app-android-em-arquivos-json.md), [0004](../adr/0004-conferir-as-regras-e-filtrar-os-dados-no-servidor.md), [0005](../adr/0005-integrar-com-o-erp-por-uma-fila-no-postgresql.md)

## Objetivo

O vendedor vende pelo preço da região do cliente e dá desconto, e só o pedido dentro da regra segue para o ERP.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-22.** Copiar do ERP os produtos e as tabelas de preço de Serra, Litoral e Capital, guardando cada versão anterior da tabela.
- [ ] **T-23.** Escrever os casos de teste de preço, desconto e mínimo num arquivo único, lido pelos testes do app e do servidor, com os limites de 7%, 7,01%, R$ 299,99 e R$ 300,00.

### Onda 2 (em paralelo)

- [ ] **T-24.** Baixar produtos e preços na sincronização e usar no pedido o preço da região do cliente, gravando no pedido a versão da tabela. (depois de T-22)
- [ ] **T-27.** Refazer na API o cálculo do pedido com a versão da tabela usada nele. Com até 7% no total, liberar; acima de 7%, deixar aguardando aprovação; fora da regra de preço ou de mínimo, reter com o motivo gravado. (depois de T-22, T-23)

### Onda 3

- [ ] **T-25.** Permitir desconto no pedido, mostrar o percentual sobre o total e avisar quando ele passar de 7% e precisar de aprovação. (depois de T-23, T-24)

### Onda 4

- [ ] **T-26.** Impedir no app a conclusão de pedido abaixo de R$ 300, contados depois do desconto. (depois de T-25)

## Fica fora

- Aprovar ou recusar o pedido parado, que é a fase 5. Aqui o RF-03 vai até deixar o pedido parado.
- Bloqueio de cliente, que é a fase 6.
- Estoque dos produtos, que é a fase 7.

## Entregáveis

- O app com preços reais da homologação, desconto e mínimo.
- O arquivo de casos de teste usado pelo app e pelo servidor.

## Pronto quando

- [ ] Um mesmo produto aparece com o preço da região de cada cliente. **Verificar:** Escolher um produto com três preços e montar um pedido para um cliente de cada região. Os preços batem com as três tabelas do ERP.
- [ ] Pedido com exatos 7% de desconto segue para o ERP, e com 7,01% fica parado. **Verificar:** Teste automático que envia os dois pedidos. Só o primeiro ganha linha na tabela de saída; o segundo fica aguardando aprovação.
- [ ] O desconto é medido pelo total do pedido. **Verificar:** Caso de teste de um pedido de R$ 1.000 com R$ 50 de desconto num item de R$ 100. O resultado é 5%, sem aprovação, no app e no servidor.
- [ ] Pedido de R$ 299,99 não pode ser concluído, e de R$ 300,00 pode. **Verificar:** Rodar os casos de teste no app e tentar concluir os dois pedidos na tela.
- [ ] Um pedido feito com a tabela antiga é conferido por ela. **Verificar:** Teste automático que cria a versão 1, troca pela versão 2 e envia um pedido feito com a versão 1. A API o aceita com o preço da versão 1.
- [ ] Um pedido alterado fora do app não chega ao ERP. **Verificar:** Teste automático que envia à API um pedido com preço diferente da tabela e outro de R$ 299,99. Os dois ficam retidos, sem linha na tabela de saída.

## Requisitos

### RF-03

Se o desconto do pedido passar de 7%, então o sistema deve manter o pedido parado até a aprovação.

**Critérios de aceite**

- Dado um pedido com 7,01% de desconto, quando ele é enviado, então fica aguardando aprovação e não entra no ERP.
- Dado um pedido parado por desconto, quando ele é aprovado, então segue para o ERP.

### RN-01

O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital.

**Critérios de aceite**

- Dado um cliente da Serra, quando o vendedor inclui um produto no pedido, então o preço é o da tabela da Serra.
- Um mesmo produto com preços diferentes nas 3 tabelas aparece com o preço da região de cada cliente.

### RN-02

O vendedor pode dar até 7% de desconto sem aprovação.

**Critérios de aceite**

- Um pedido com exatos 7% de desconto não precisa de aprovação do supervisor.

### RN-03

O limite de 7% de desconto vale para o total do pedido, não para cada item.

**Critérios de aceite**

- Um pedido de R$ 1.000 com R$ 50 de desconto em um único item de R$ 100 tem 5% de desconto e não precisa de aprovação.

### RN-05

O valor mínimo do pedido é de R$ 300.

**Critérios de aceite**

- Um pedido de R$ 299,99 não pode ser concluído.
- Um pedido de R$ 300,00 pode ser concluído.

## Notas para o agente

- Calcule dinheiro sem ponto flutuante e compare o desconto com 7% sem arredondar o percentual. Arredondar faria um pedido de 7,004% passar.
- Em aberto: se o mínimo de R$ 300 vale antes ou depois do desconto (PA-04). A arquitetura supôs depois. Deixe essa regra num ponto só do código em cada lado.
- A ADR 0004 não diz qual destino recebe o pedido fora da regra de preço ou de mínimo. Este roadmap usou "retido", um dos três que ela prevê. Confirme com quem fez a arquitetura.
- Em aberto: quem libera ou descarta um pedido retido, e por qual tela.

_Gerado pelo Lintel de roadmap.yaml._
