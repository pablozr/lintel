# Roadmap de Eval

App Android em que o vendedor registra pedidos sem internet e que os envia sozinho. Uma API confere as regras, o supervisor aprova descontos por uma página web e os pedidos liberados entram no ERP.

## Fases

- [Fase 1: Pedido sem internet que sobe sozinho](fase-1-pedido-sem-internet-que-sobe-sozinho.md). O vendedor registra um pedido sem internet, e o pedido aparece uma só vez no servidor quando a conexão volta. (não depende de outra fase; **próxima**)
- [Fase 2: Pedido dentro do ERP](fase-2-pedido-dentro-do-erp.md). O pedido enviado pelo app aparece no ERP de homologação como "pendente de faturamento", sem digitação. (depois da 1; não iniciada)
- [Fase 3: Login e carteira do vendedor](fase-3-login-e-carteira-do-vendedor.md). O vendedor entra com o próprio usuário e vê só os clientes da sua carteira, vindos do ERP, também sem internet. (depois da 1 e da 2; não iniciada)
- [Fase 4: Preço por região, desconto e pedido mínimo](fase-4-preco-por-regiao-desconto-e-pedido-minimo.md). O vendedor vende pelo preço da região do cliente e dá desconto, e só o pedido dentro da regra segue para o ERP. (depois da 3; não iniciada)
- [Fase 5: Aprovação do supervisor pelo celular](fase-5-aprovacao-do-supervisor-pelo-celular.md). O supervisor abre uma página no celular, aprova ou recusa os pedidos da sua região, e o aprovado entra no ERP. (depois da 4; não iniciada)
- [Fase 6: Bloqueio por pendência financeira](fase-6-bloqueio-por-pendencia-financeira.md). O vendedor vê que o cliente está bloqueado, sem ver a dívida, e não consegue vender para ele, nem sem internet. (depois da 4; não iniciada)
- [Fase 7: Últimos pedidos e estoque na hora da venda](fase-7-ultimos-pedidos-e-estoque-na-hora-da-venda.md). Ao fazer um pedido, o vendedor vê os três últimos pedidos do cliente e o estoque, com a data e a hora dos dados. (depois da 4; não iniciada)
- [Fase 8: Sistema no ar para os 22 vendedores](fase-8-sistema-no-ar-para-os-22-vendedores.md). Os vendedores usam o app na rota, pela internet, e os pedidos entram no ERP da empresa. (depois da 5 e da 6 e da 7; não iniciada)

## Como acompanhar

- Estados: não iniciada, próxima, em andamento e pronta.
- Comece pela fase marcada como **próxima** e mude o estado dela para "em andamento", aqui e no arquivo da fase.
- Marque cada task de "Entra" ao terminar, e cada critério de "Pronto quando" só com a evidência ao lado.
- Com tudo marcado, a fase fica "pronta" e a seguinte vira a **próxima**.
- O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.

_Gerado pelo Lintel de roadmap.yaml._
