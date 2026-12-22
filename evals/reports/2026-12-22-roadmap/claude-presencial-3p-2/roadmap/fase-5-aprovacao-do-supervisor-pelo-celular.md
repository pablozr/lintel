# Fase 5: Aprovação do supervisor pelo celular

Estado: não iniciada  
Depende de: 4  
ADRs: [0003](../adr/0003-identificar-cada-pedido-por-um-uuid-criado-no-aparelho.md), [0005](../adr/0005-integrar-com-o-erp-por-uma-fila-no-postgresql.md), [0006](../adr/0006-usar-login-individual-com-sessao-guardada-no-servidor.md), [0007](../adr/0007-aprovar-descontos-por-uma-pagina-web-no-celular-do.md)

## Objetivo

O supervisor abre uma página no celular, aprova ou recusa os pedidos da sua região, e o aprovado entra no ERP.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-28.** Criar a tabela que liga cada região ao seu aprovador e um comando para alterá-la sem nova versão do sistema.
- [ ] **T-31.** Criar o login do supervisor na página web, com as mesmas tabelas de usuários e de sessões do app.

### Onda 2

- [ ] **T-29.** Criar as rotas que listam os pedidos parados da região do aprovador e que aprovam ou recusam, conferindo se a pessoa é a aprovadora da região do pedido. (depois de T-28)

### Onda 3 (em paralelo)

- [ ] **T-30.** Gravar quem decidiu, quando e qual foi a decisão. A aprovação libera o pedido e grava a linha na tabela de saída, na mesma transação. (depois de T-29)
- [ ] **T-32.** Montar a página adaptada ao celular, com a lista de pedidos parados, os itens, o total, o desconto e os botões de aprovar e recusar. (depois de T-29, T-31)

### Onda 4

- [ ] **T-33.** Mostrar um número curto do pedido no app e na página, para as pessoas citarem o pedido por telefone. (depois de T-32)

## Fica fora

- Aviso automático ao supervisor. A ADR 0007 deixa isso fora da primeira versão.
- Correção do pedido recusado. A recusa encerra o pedido.
- Liberação de pedido retido, que não é o mesmo que pedido parado por desconto.

## Entregáveis

- A página de aprovação aberta no navegador de um celular.
- O pedido com desconto acima de 7% visível no ERP de homologação depois de aprovado.

## Pronto quando

- [ ] O supervisor aprova pelo celular, e o pedido entra no ERP. **Verificar:** Enviar do app um pedido da Serra com 8% de desconto, aprovar no celular com o usuário da Serra e ver o pedido no ERP de homologação como "pendente de faturamento".
- [ ] O supervisor da Capital não vê nem decide um pedido da Serra. **Verificar:** Teste automático com a sessão da Capital. O pedido não vem na lista, e a chamada direta de aprovar é recusada.
- [ ] Um pedido recusado não entra no ERP. **Verificar:** Teste automático que recusa um pedido e confere que não há linha na tabela de saída e que ele não pode mais ser aprovado.
- [ ] Duas decisões seguidas sobre o mesmo pedido não o enviam duas vezes. **Verificar:** Teste automático com duas aprovações simultâneas. Há uma só linha na tabela de saída.
- [ ] Trocar o aprovador do Litoral não exige nova versão. **Verificar:** Mudar o aprovador pelo comando e recarregar a página. O novo aprovador vê os pedidos do Litoral, e o anterior não.
- [ ] A página não mostra pedido antes do login. **Verificar:** Abrir o endereço da página sem sessão. Só a tela de login aparece.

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

### RF-09

O sistema deve identificar o usuário por login antes de mostrar clientes ou pedidos.

**Critérios de aceite**

- Dado um aparelho sem usuário identificado, quando o app é aberto, então nenhum cliente ou pedido aparece antes do login.

### RF-10

O sistema deve permitir que o supervisor recuse um pedido com desconto acima de 7%.

**Critérios de aceite**

- Dado um pedido aguardando aprovação, quando o supervisor o recusa, então o pedido não entra no ERP.

### RN-04

Desconto acima de 7% precisa da aprovação do supervisor da região.

**Critérios de aceite**

- Dado um pedido da Serra com 8% de desconto, quando ele aguarda aprovação, então o supervisor da Serra pode aprovar e o da Capital não.

## Notas para o agente

- A ADR 0006 está como proposta. O login do supervisor também depende da PA-07.
- Em aberto: quem aprova no Litoral (PA-02). O aprovador provisório é o Cláudio, do comercial.
- Em aberto: se o supervisor pode recusar e o que acontece com o pedido recusado (PA-08). A arquitetura supôs que a recusa encerra o pedido.
- Em aberto: se o supervisor usa o Android da empresa (PA-10). Teste a página num Android e num iPhone.
- Em aberto: como gerar o número curto. Peça a decisão antes da T-33. Ele serve só para leitura; a chave do pedido continua sendo o UUID.
- Nenhum requisito pede que o app avise o vendedor da aprovação ou da recusa. Pergunte ao cliente se isso faz falta.

_Gerado pelo Lintel de roadmap.yaml._
