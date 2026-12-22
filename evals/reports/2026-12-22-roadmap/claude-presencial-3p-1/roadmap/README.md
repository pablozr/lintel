# Roadmap de Eval

App Android para 22 vendedores registrarem pedidos sem internet. Um servidor com PostgreSQL recebe os pedidos, confere as regras, recolhe a aprovação do supervisor e grava os pedidos liberados no ERP da empresa.

## Fases

- [Fase 1: Pedido sem internet que sobe sozinho](fase-1-pedido-sem-internet-que-sobe-sozinho.md). O vendedor registra um pedido sem internet, com dados de exemplo, e o pedido chega sozinho ao PostgreSQL quando a rede volta. (não depende de outra fase; **próxima**)
- [Fase 2: Pedido gravado no ERP](fase-2-pedido-gravado-no-erp.md). O pedido enviado pelo app aparece no ERP de homologação como "pendente de faturamento", sem digitação e sem repetição. (depois da 1; não iniciada)
- [Fase 3: Login e carteira real do vendedor](fase-3-login-e-carteira-real-do-vendedor.md). O vendedor entra com o próprio usuário e vê, mesmo sem internet, só os clientes da carteira dele, vindos do ERP. (depois da 2; não iniciada)
- [Fase 4: Preço, estoque e histórico na hora do pedido](fase-4-preco-estoque-e-historico-na-hora-do-pedido.md). O vendedor monta o pedido com o preço da região do cliente, vendo o estoque e os três últimos pedidos, e o app exige o mínimo de R$ 300. (depois da 3; não iniciada)
- [Fase 5: Desconto com aprovação do supervisor](fase-5-desconto-com-aprovacao-do-supervisor.md). O vendedor dá desconto no pedido, e o que passa de 7% espera o supervisor da região aprovar ou recusar pelo celular. (depois da 4; não iniciada)
- [Fase 6: Bloqueio por pendência financeira](fase-6-bloqueio-por-pendencia-financeira.md). O vendedor vê que o cliente está bloqueado, sem ver o valor, e não consegue fazer pedido para ele, mesmo sem internet. (depois da 5; não iniciada)
- [Fase 7: Sistema na nuvem para os 22 vendedores](fase-7-sistema-na-nuvem-para-os-22-vendedores.md). O sistema roda na nuvem, recebe os pedidos dos 22 vendedores ao mesmo tempo e pode ser recuperado depois de uma falha. (depois da 6; não iniciada)

## Como acompanhar

- Estados: não iniciada, próxima, em andamento e pronta.
- Comece pela fase marcada como **próxima** e mude o estado dela para "em andamento", aqui e no arquivo da fase.
- Marque cada task de "Entra" ao terminar, e cada critério de "Pronto quando" só com a evidência ao lado.
- Com tudo marcado, a fase fica "pronta" e a seguinte vira a **próxima**.
- O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.

_Gerado pelo Lintel de roadmap.yaml._
