# 0007. Skills em SKILL.md como fonte única

Estado: aceita
Data: 2026-12-14

## Contexto
Cada etapa precisa de instruções detalhadas e versionadas. Os três agentes leem instruções de formas diferentes (skills do Claude Code, AGENTS.md e skills do Codex, config do OpenCode).

## Decisão
- Cada etapa tem uma pasta `modules/workflow/skills/<etapa>/` com `SKILL.md` (frontmatter `name` e `description`, mais as instruções), modelos e exemplos.
- Ao rodar uma etapa, o adapter instala a skill no projeto do jeito que o seu agente lê:
  - Claude: `.claude/skills/`;
  - os outros: o equivalente nativo ou, sem suporte nativo, o conteúdo injetado nas instruções do sistema.
- As skills só mudam com o eval rodado (ADR-0014).

## Alternativas consideradas
- Prompt no código TypeScript: difícil de revisar e de reaproveitar.
- Uma versão da skill por agente: três cópias que divergem.

## Consequências
- Melhorar uma etapa geralmente é editar markdown, não código.
- Diferenças sutis entre os agentes aparecem no eval, não em produção.
