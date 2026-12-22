# Fase 5: Arquiteto e vista do diagrama

Estado: pronta
Depende de: 4
ADRs: 0005, 0012

## Objetivo
A partir dos requisitos aprovados, um arquiteto que pesquisa referências e devolve um diagrama, decisões e chokepoints, e debate no chat. O app mostra o diagrama bonito e exporta em imagem.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [x] Skill `arquiteto`: lê os requisitos aprovados e pesquisa (busca web do próprio agente) padrões, casos reais e literatura, citando as fontes. Usa subagentes para pesquisar opções em paralelo (orchestrator-workers) quando o agente suportar. Se não suportar, roda em sequência.
- [x] Constituição do projeto em `projeto/constituicao.md`: restrições que valem para tudo (stack obrigatória, hospedagem, orçamento, padrões da empresa), escritas pelo usuário ou sugeridas a partir das reuniões. O arquiteto lê antes de decidir, e uma decisão que fere a constituição é erro de validação (como a constitution do Spec Kit e os standards do Agent OS).
- [x] Saída em `arquitetura/`: `diagrama.mmd` (subconjunto de Mermaid da ADR-0012), `decisoes.yaml` (decisões, alternativas, trade-offs, chokepoints ligados aos nós e os IDs de requisito que cada decisão atende, ADR-0016) e `arquitetura.md` (texto e fontes).
- [x] Validação da saída: o `.mmd` passa no parser e o `decisoes.yaml` passa no schema (zod). Se falhar, o erro volta ao agente para corrigir (até 2 vezes).
- [x] Vista do diagrama no Angular: parser, modelo, layout com elkjs e componentes SVG (tipos client, service, db, queue, external e chokepoint, com subgraphs e setas rotuladas).
- [x] Clicar num nó mostra as decisões e os chokepoints dele.
- [x] Exportar em SVG, PNG 2× e PDF.
- [x] Chat para debater: o usuário questiona, o arquiteto revisa e gera uma nova versão com diff.
- [x] Aprovação igual à da fase 4.

## Fica fora
- Editar o diagrama arrastando na tela (backlog).
- Outros tipos de diagrama (sequência, ER) (backlog).

## Entregáveis
- `skills/arquiteto`, `modules/artifacts` (parse, validação, export) e `renderer/app/diagram`.
- O eval da etapa `arquiteto`: o diagrama é válido, cobre os requisitos, e as decisões têm alternativas e fontes.

## Pronto quando
- [x] Nas 3 reuniões do dataset, o diagrama gerado é parseável e renderiza sem sobreposição. (`npm run eval -- --etapa arquitetura --vezes 3`, 2026-12-22: 12 de 12 execuções válidas em 4 casos, sobreposição 0 em pé e deitado; `evals/reports/2026-12-22-arquitetura.md`)
- [x] O PNG exportado abre e fica legível num slide. (`npm run smoke -- arquitetura`: PNG de 3082×418 aberto e lido em 2026-12-22)
- [x] Toda decisão tem pelo menos uma alternativa descartada e uma fonte, e cita ao menos um requisito. (mesmo eval: 12 de 12 sem decisão incompleta, rastreio 100%)
- [x] Uma regra da constituição (ex.: "só Postgres") nunca é violada pelas decisões geradas no dataset. (mesmo eval, com "só PostgreSQL": respeitada em 12 de 12)
- [x] Uma pergunta no chat ("e se trocar a fila por cron?") gera uma nova versão com o diff visível. (mesmo eval: em 3 de 4 casos saiu uma versão nova e válida; no `online-3p` o arquiteto recusou, citando RF-05, RNF-01 e C-01, porque cron quebraria o uso sem internet. O diff aparece na tela: `npm run smoke -- arquitetura`, checagem `diffDaVersao`)

## Notas para o agente
- O agente não desenha: ele só escreve os dados. Toda a estética fica no app.
- Mantenha o subconjunto de Mermaid pequeno. Sintaxe fora dele é erro de validação, não um recurso novo a suportar.
