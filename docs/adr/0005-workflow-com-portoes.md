# 0005. Workflow com portões humanos, não multiagente livre

Estado: aceita
Data: 2026-12-14

## Contexto
O processo é conhecido e linear: reunião, ata, requisitos, arquitetura, roadmap e ADRs. Cada passo precisa de revisão humana. Sistemas multiagente livres custam mais tokens, são difíceis de depurar e não melhoram tarefas com ordem fixa. Referência: Anthropic, "Building effective agents" (https://www.anthropic.com/engineering/building-effective-agents).

## Decisão
- O código define a ordem das etapas (prompt chaining). Cada etapa é um agente com uma skill, trabalhando na pasta do projeto.
- Portões humanos: a etapa seguinte só usa a versão aprovada da anterior.
- Padrões só onde pagam:
  - evaluator-optimizer: o revisor depois dos requisitos, até 2 voltas;
  - orchestrator-workers: subagentes de pesquisa no arquiteto.
- Mudança numa etapa aprovada marca as seguintes como desatualizadas.

## Alternativas consideradas
- Multiagente conversando entre si: imprevisível e caro, e o usuário perde o controle.
- Um agente só para tudo: contexto enorme e nenhum ponto de revisão.

## Consequências
- Cada etapa pode ser avaliada (ADR-0014) e trocada em separado.
- Menos "mágica": o usuário conduz o processo.

## Nota (2026-12-30)
A ADR-0049 acrescenta um portão fora das etapas: o estado atual de um repositório ligado.

## Nota (2026-12-31)
Aprovar uma etapa agora também pede a geração da seguinte, quando ela falta gerar, ficou desatualizada ou espera aprovação numa versão anterior à mudança. Uma versão que já nasce desatualizada ao ser aprovada não começa a seguinte. O portão continua humano: nada é gerado antes da aprovação, e o que a etapa seguinte gerar espera a aprovação dela.
