# Fase 6: Aprovação do desconto pelo supervisor

Estado: não iniciada  
Depende de: 5  
ADRs: [0005](../adr/0005-enviar-pedidos-ao-erp-por-uma-fila-no-postgresql.md), [0008](../adr/0008-aprovar-descontos-por-uma-pagina-web-do-supervisor.md), [0009](../adr/0009-identificar-cada-pessoa-por-login-proprio-com-sessao-no.md)

## Objetivo

O supervisor aprova ou recusa pelo celular os pedidos parados da região dele, e o aprovado entra no ERP.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-35.** Criar a tabela que liga cada região ao seu supervisor, com o Litoral ligado a Cláudio.
- [ ] **T-36.** Criar a entrada do supervisor na página web, com o mesmo usuário, senha e sessão da fase 3.

### Onda 2

- [ ] **T-37.** Criar as rotas que listam, aprovam e recusam pedidos aguardando aprovação, conferindo a região em cada ação. (depois de T-35)

### Onda 3 (em paralelo)

- [ ] **T-38.** Montar a página para celular com a lista dos pedidos parados da região e os botões aprovar e recusar. (depois de T-36, T-37)
- [ ] **T-39.** Gravar a aprovação e a entrada na fila do ERP na mesma transação, e encerrar o pedido recusado. Um pedido já decidido não aceita outra decisão. (depois de T-37)

### Onda 4

- [ ] **T-40.** Incluir a recusa na sincronização e mostrá-la ao vendedor no app. (depois de T-39)

## Fica fora

- Aviso automático ao supervisor, que nenhum requisito pede.
- Aprovação sem internet.
- Devolver o pedido recusado para o vendedor corrigir, que depende da PA-08.
- Pedidos em conferência, que dependem da PA-01.

## Entregáveis

- Página de aprovação aberta em um celular.
- Pedido aprovado visível na homologação do ERP.

## Pronto quando

- [ ] O supervisor aprova pelo celular, e o pedido entra no ERP. **Verificar:** Enviar um pedido da Serra com 8% de desconto, aprová-lo no celular com o supervisor da Serra e vê-lo na homologação do ERP como "pendente de faturamento".
- [ ] O supervisor de uma região não decide pedido de outra. **Verificar:** Teste automático que chama as rotas de aprovar e recusar um pedido da Serra com a sessão do supervisor da Capital. As duas são negadas, e o pedido continua aguardando.
- [ ] O pedido recusado não entra no ERP, e o vendedor vê a recusa. **Verificar:** Recusar um pedido, conferir que ele não está na fila nem no ERP, sincronizar o app e ver a recusa.
- [ ] Aprovar duas vezes não põe o pedido duas vezes na fila. **Verificar:** Teste automático com duas aprovações ao mesmo tempo. Há uma só entrada na fila.
- [ ] Trocar o supervisor de uma região não exige mudar código. **Verificar:** Mudar a linha do Litoral na tabela. O novo supervisor vê os pedidos da região, e o anterior não vê mais.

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

### RN-04

Desconto acima de 7% precisa da aprovação do supervisor da região.

**Critérios de aceite**

- Dado um pedido da Serra com 8% de desconto, quando ele aguarda aprovação, então o supervisor da Serra pode aprovar e o da Capital não.

## Notas para o agente

- PA-02 em aberto: Cláudio aprova o Litoral por enquanto e ficou de definir outra pessoa.
- PA-08 em aberto: supomos que o supervisor pode recusar e que o pedido recusado é encerrado.
- PA-10 em aberto: não sabemos se o supervisor usa o aparelho da empresa. A página não pode depender dele.
- A ADR 0009 está como proposta: depende da PA-07, se a identificação pode ser por login individual.

_Gerado pelo Lintel de roadmap.yaml._
