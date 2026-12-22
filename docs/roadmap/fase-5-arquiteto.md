# Fase 5: Arquiteto e vista do diagrama

Estado: em andamento
Depende de: 4
ADRs: 0005, 0012

## Objetivo
A partir dos requisitos aprovados, um arquiteto que pesquisa referências e devolve um diagrama, decisões e chokepoints, e debate no chat. O app mostra o diagrama bonito e exporta em imagem.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [ ] Skill `arquiteto`: lê os requisitos aprovados e pesquisa (busca web do próprio agente) padrões, casos reais e literatura, citando as fontes. Usa subagentes para pesquisar opções em paralelo (orchestrator-workers) quando o agente suportar. Se não suportar, roda em sequência.
- [ ] Constituição do projeto em `projeto/constituicao.md`: restrições que valem para tudo (stack obrigatória, hospedagem, orçamento, padrões da empresa), escritas pelo usuário ou sugeridas a partir das reuniões. O arquiteto lê antes de decidir, e uma decisão que fere a constituição é erro de validação (como a constitution do Spec Kit e os standards do Agent OS).
- [ ] Saída em `arquitetura/`: `diagrama.mmd` (subconjunto de Mermaid da ADR-0012), `decisoes.yaml` (decisões, alternativas, trade-offs, chokepoints ligados aos nós e os IDs de requisito que cada decisão atende, ADR-0016) e `arquitetura.md` (texto e fontes).
- [ ] Validação da saída: o `.mmd` passa no parser e o `decisoes.yaml` passa no schema (zod). Se falhar, o erro volta ao agente para corrigir (até 2 vezes).
- [ ] Vista do diagrama no Angular: parser, modelo, layout com elkjs e componentes SVG (tipos client, service, db, queue, external e chokepoint, com subgraphs e setas rotuladas).
- [ ] Clicar num nó mostra as decisões e os chokepoints dele.
- [ ] Exportar em SVG, PNG 2× e PDF.
- [ ] Chat para debater: o usuário questiona, o arquiteto revisa e gera uma nova versão com diff.
- [ ] Aprovação igual à da fase 4.

## Fica fora
- Editar o diagrama arrastando na tela (backlog).
- Outros tipos de diagrama (sequência, ER) (backlog).

## Entregáveis
- `skills/arquiteto`, `modules/artifacts` (parse, validação, export) e `renderer/app/diagram`.
- O eval da etapa `arquiteto`: o diagrama é válido, cobre os requisitos, e as decisões têm alternativas e fontes.

## Pronto quando
- [ ] Nas 3 reuniões do dataset, o diagrama gerado é parseável e renderiza sem sobreposição.
- [ ] O PNG exportado abre e fica legível num slide.
- [ ] Toda decisão tem pelo menos uma alternativa descartada e uma fonte, e cita ao menos um requisito.
- [ ] Uma regra da constituição (ex.: "só Postgres") nunca é violada pelas decisões geradas no dataset.
- [ ] Uma pergunta no chat ("e se trocar a fila por cron?") gera uma nova versão com o diff visível.

## Notas para o agente
- O agente não desenha: ele só escreve os dados. Toda a estética fica no app.
- Mantenha o subconjunto de Mermaid pequeno. Sintaxe fora dele é erro de validação, não um recurso novo a suportar.
