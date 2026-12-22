# Roadmap de Instituto Mesa Farta

App web que registra doações de alimentos da coleta à retirada, mesmo sem sinal no galpão. Avisa o que vai vencer, sugere a divisão entre as entidades e gera o relatório de cada doador. É uma só aplicação em TypeScript com PostgreSQL, hospedada no Render.

## Fases

- [Fase 1: Coleta no celular, com ou sem sinal](fase-1-coleta-no-celular-com-ou-sem-sinal.md). O voluntário entra com o seu login no próprio celular e registra uma coleta, mesmo sem sinal. A coordenação vê a coleta com o nome de quem registrou. (não depende de outra fase; **próxima**)
- [Fase 2: Coordenação cuida de contas, parceiros e cópias do banco](fase-2-coordenacao-cuida-de-contas-parceiros-e-copias-do-banco.md). A coordenação cria contas, corta acessos e mantém os parceiros sem depender do desenvolvedor. Os dados reais passam a ter cópia fora do Render. (depois da 1; não iniciada)
- [Fase 3: Peso, validade e estoque no galpão](fase-3-peso-validade-e-estoque-no-galpao.md). No fundo do galpão, sem sinal, o voluntário lança o peso e as validades. A coordenação vê quanto há de cada categoria e de cada lote. (depois da 1; não iniciada)
- [Fase 4: Aviso de vencimento e descarte](fase-4-aviso-de-vencimento-e-descarte.md). Quem abre o app vê o que vence em até dois dias. O que se perde fica registrado com peso e motivo, e a coordenação vê o total. (depois da 3; não iniciada)
- [Fase 5: Entidades e retirada com baixa no estoque](fase-5-entidades-e-retirada-com-baixa-no-estoque.md). Às terças e quintas, a entidade em dia retira os alimentos. O sistema indica o lote que vence primeiro e dá baixa no estoque. (depois da 3 e da 4; não iniciada)
- [Fase 6: Divisão proporcional entre as entidades](fase-6-divisao-proporcional-entre-as-entidades.md). A coordenação recebe uma sugestão de quilos por entidade, ajusta o que quiser e fecha a divisão. (depois da 5; não iniciada)
- [Fase 7: Relatório mensal do doador em PDF](fase-7-relatorio-mensal-do-doador-em-pdf.md). A coordenação escolhe o mês e o doador e baixa um PDF com o total de quilos doados. (depois da 3; não iniciada)

## Como acompanhar

- Estados: não iniciada, próxima, em andamento e pronta.
- Comece pela fase marcada como **próxima** e mude o estado dela para "em andamento", aqui e no arquivo da fase.
- Marque cada task de "Entra" ao terminar, e cada critério de "Pronto quando" só com a evidência ao lado.
- Com tudo marcado, a fase fica "pronta" e a seguinte vira a **próxima**.
- O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.

_Gerado pelo Lintel de roadmap.yaml._
