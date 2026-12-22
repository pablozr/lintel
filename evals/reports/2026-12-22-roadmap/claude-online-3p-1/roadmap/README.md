# Roadmap de Instituto Mesa Farta

Sistema para registrar coletas no celular, controlar o estoque do galpão por validade e dividir os alimentos entre as entidades. É um servidor Node.js com PostgreSQL, um app web que funciona sem internet e um painel para a coordenação.

## Fases

- [Fase 1: Coleta registrada no celular, com o nome de quem fez](fase-1-coleta-registrada-no-celular-com-o-nome-de-quem-fez.md). O voluntário entra com o seu login no próprio celular e registra uma coleta. Heloísa vê a coleta no painel com o nome dele. (não depende de outra fase; **próxima**)
- [Fase 2: Coleta sem sinal, com envio automático](fase-2-coleta-sem-sinal-com-envio-automatico.md). O voluntário registra coletas sem internet, fecha o app e não perde nada. Quando há sinal, tudo é enviado uma única vez. (depois da 1; não iniciada)
- [Fase 3: Pesagem, validade e estoque por lote](fase-3-pesagem-validade-e-estoque-por-lote.md). No galpão, mesmo sem sinal, o voluntário pesa o que chegou e anota as validades. O sistema mostra o que vence primeiro. (depois da 2; não iniciada)
- [Fase 4: Aviso de vencimento e descarte](fase-4-aviso-de-vencimento-e-descarte.md). Quem abre o sistema vê o que está perto de vencer. O que foi jogado fora fica registrado, e Heloísa vê o total. (depois da 3; não iniciada)
- [Fase 5: Entidades e divisão dos alimentos](fase-5-entidades-e-divisao-dos-alimentos.md). Heloísa cadastra as entidades, recebe uma sugestão de divisão proporcional às pessoas atendidas, ajusta e fecha. (depois da 3; não iniciada)
- [Fase 6: Retirada com baixa no estoque](fase-6-retirada-com-baixa-no-estoque.md). Na terça ou na quinta, o voluntário registra o que a entidade levou. O sistema confere o cadastro, indica o que sai primeiro e baixa o estoque. (depois da 4 e da 5; não iniciada)
- [Fase 7: Relatório mensal do doador em PDF](fase-7-relatorio-mensal-do-doador-em-pdf.md). Heloísa escolhe o mês e o doador e baixa um PDF com o total de quilos doados. (depois da 3; não iniciada)

## Como acompanhar

- Estados: não iniciada, próxima, em andamento e pronta.
- Comece pela fase marcada como **próxima** e mude o estado dela para "em andamento", aqui e no arquivo da fase.
- Marque cada task de "Entra" ao terminar, e cada critério de "Pronto quando" só com a evidência ao lado.
- Com tudo marcado, a fase fica "pronta" e a seguinte vira a **próxima**.
- O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.

_Gerado pelo Lintel de roadmap.yaml._
