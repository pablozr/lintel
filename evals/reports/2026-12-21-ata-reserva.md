# Eval: ata

Gerado por `npm run eval -- --etapa ata --agente claude --vezes 3 --reserva` em 2026-12-21.
Modelo: o padrão do CLI de cada agente. O juiz é outro agente, numa pasta sem a transcrição nem a conversa da geração.

## Resultado

Cada célula traz a média e o pior das execuções.

| Agente | Juiz | Caso | Execuções | Cobertura | Invenção | Passa |
|---|---|---|---|---|---|---|
| claude | codex | r1 | 3 | 84% · 73% | 0 · 0 | **não** |
| claude | codex | r2 | 3 | 98% · 93% | 0 · 0 | sim |

Limites (`docs/evals/README.md`): cobertura ≥ 90%, invenção = 0 em toda execução.
Passa quando a média atinge os limites, nenhuma execução inventou nada e nenhuma deu erro.

## Lacrado

Casos de reserva: o relatório não traz o que faltou nem as notas do juiz (`docs/evals/README.md`, "Sem overfitting"). 4 execuções com falha, 0 com erro.
