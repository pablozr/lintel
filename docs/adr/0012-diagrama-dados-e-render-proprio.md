# 0012. Diagrama como dados (Mermaid restrito e YAML), render próprio

Estado: aceita
Data: 2026-12-14

## Contexto
O diagrama precisa ser bonito, consistente e exportável em imagem. Pedir a um LLM que desenhe (SVG ou coordenadas) gera resultados irregulares. Os LLMs escrevem Mermaid bem.

## Decisão
- O arquiteto escreve `arquitetura/diagrama.mmd` num **subconjunto** de flowchart Mermaid: nós com as classes `client`, `service`, `db`, `queue`, `external` e `chokepoint`, mais subgraphs e setas rotuladas. Escreve também `arquitetura/decisoes.yaml`, com decisões ligadas a nós.
- O app faz o parse dos dois, valida (zod), calcula o layout com elkjs e desenha com componentes SVG próprios.
- Exportação: SVG (serializado), PNG 2× (canvas) e PDF (`printToPDF`).
- Uma saída inválida volta ao agente com o erro, até 2 vezes.

## Alternativas consideradas
- Renderizar o Mermaid direto: visual genérico e pouco controle.
- O agente gerar SVG: visual inconsistente e impossível de reestilizar.
- Formato próprio em JSON: os LLMs erram mais, e o Mermaid ainda abre em outras ferramentas.

## Consequências
- Toda a estética fica no app e evolui sem mexer nas skills.
- O parser só suporta o subconjunto. O resto da sintaxe do Mermaid é erro de validação.
- A [0048](0048-vistas-derivadas-do-diagrama.md) acrescentou um nível de subgraph dentro de subgraph e as vistas derivadas.
