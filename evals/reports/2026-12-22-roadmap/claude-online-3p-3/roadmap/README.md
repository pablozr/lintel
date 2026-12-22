# Roadmap de Instituto Mesa Farta

Sistema para registrar a coleta, o peso, a validade, o descarte e a retirada de alimentos doados. O voluntário usa um app web instalável que grava sem sinal. A coordenação usa um painel com internet. Um servidor Node.js com TypeScript e um PostgreSQL atendem os dois.

## Fases

- [Fase 1: Coleta do celular ao painel, com ou sem sinal](fase-1-coleta-do-celular-ao-painel-com-ou-sem-sinal.md). O voluntário entra com o seu login no próprio celular, registra uma coleta mesmo sem sinal, e a coordenação a vê no painel, uma única vez, com o nome de quem registrou. (não depende de outra fase; **próxima**)
- [Fase 2: Peso, validade e estoque por lote](fase-2-peso-validade-e-estoque-por-lote.md). No galpão, sem sinal, o voluntário lança o peso de cada categoria e a validade do que separou. A coordenação vê o estoque por lote, com o que vence primeiro no topo. (depois da 1; não iniciada)
- [Fase 3: Aviso de vencimento e descarte](fase-3-aviso-de-vencimento-e-descarte.md). Quem abre o app ou o painel vê o que vence em até dois dias. O que se perde é registrado com peso e motivo, e a coordenação vê o total descartado. (depois da 2; não iniciada)
- [Fase 4: Entidades e retirada com baixa no estoque](fase-4-entidades-e-retirada-com-baixa-no-estoque.md). A coordenação cadastra as entidades e registra a retirada de terça ou quinta. O sistema bloqueia cadastro vencido, indica o lote que vence primeiro e dá baixa. (depois da 2 e da 3; não iniciada)
- [Fase 5: Divisão proporcional entre as entidades](fase-5-divisao-proporcional-entre-as-entidades.md). A coordenação recebe uma sugestão de divisão pelo número de pessoas atendidas, ajusta as quantidades e fecha. (depois da 4; não iniciada)
- [Fase 6: Relatório mensal do doador em PDF](fase-6-relatorio-mensal-do-doador-em-pdf.md). A coordenação escolhe o mês e o doador e baixa um PDF com o total de quilos doados. (depois da 2; não iniciada)

## Como acompanhar

- Estados: não iniciada, próxima, em andamento e pronta.
- Comece pela fase marcada como **próxima** e mude o estado dela para "em andamento", aqui e no arquivo da fase.
- Marque cada task de "Entra" ao terminar, e cada critério de "Pronto quando" só com a evidência ao lado.
- Com tudo marcado, a fase fica "pronta" e a seguinte vira a **próxima**.
- O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.

_Gerado pelo Lintel de roadmap.yaml._
