# Roadmap de Eval

App Android para 22 vendedores registrarem pedidos sem internet, com envio automático, aprovação de desconto pelo supervisor e entrada no ERP. O servidor é um processo só, com PostgreSQL.

## Fases

- [Fase 1: Pedido sem internet que sobe sozinho](fase-1-pedido-sem-internet-que-sobe-sozinho.md). O vendedor registra um pedido sem internet, fecha o app, e o pedido aparece no PostgreSQL quando a conexão volta. Usa clientes e produtos de exemplo. (não depende de outra fase; **próxima**)
- [Fase 2: Pedido dentro do ERP sem digitação](fase-2-pedido-dentro-do-erp-sem-digitacao.md). O pedido que sobe do aparelho aparece na homologação do ERP como "pendente de faturamento", sem ninguém digitar. (depois da 1; não iniciada)
- [Fase 3: Login e carteira real do vendedor](fase-3-login-e-carteira-real-do-vendedor.md). O vendedor entra com o próprio usuário e vê, mesmo sem internet, só os clientes da carteira dele, lidos do ERP. (depois da 1; não iniciada)
- [Fase 4: Preço, estoque e últimos pedidos sem internet](fase-4-preco-estoque-e-ultimos-pedidos-sem-internet.md). Sem internet, o vendedor monta o pedido com o preço da região do cliente e vê os três últimos pedidos e o estoque com data e hora. (depois da 3; não iniciada)
- [Fase 5: Desconto, mínimo e bloqueio no pedido](fase-5-desconto-minimo-e-bloqueio-no-pedido.md). O vendedor dá desconto e é avisado na hora sobre mínimo e bloqueio, e só o pedido dentro da regra segue para o ERP. (depois da 2 e da 4; não iniciada)
- [Fase 6: Aprovação do desconto pelo supervisor](fase-6-aprovacao-do-desconto-pelo-supervisor.md). O supervisor aprova ou recusa pelo celular os pedidos parados da região dele, e o aprovado entra no ERP. (depois da 5; não iniciada)
- [Fase 7: Sistema em uso pelos 22 vendedores](fase-7-sistema-em-uso-pelos-22-vendedores.md). Os 22 vendedores usam o app com o servidor e o ERP de produção, com backup que se sabe restaurar. (depois da 6; não iniciada)

## Como acompanhar

- Estados: não iniciada, próxima, em andamento e pronta.
- Comece pela fase marcada como **próxima** e mude o estado dela para "em andamento", aqui e no arquivo da fase.
- Marque cada task de "Entra" ao terminar, e cada critério de "Pronto quando" só com a evidência ao lado.
- Com tudo marcado, a fase fica "pronta" e a seguinte vira a **próxima**.
- O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.

_Gerado pelo Lintel de roadmap.yaml._
