# Roadmap

Cada fase é um arquivo com o mesmo formato. O app vai gerar roadmaps de projetos neste mesmo formato (ver fase 6).

| Fase | Nome | Depende de | Estado |
|---|---|---|---|
| 0 | [Fundação e entrega](fase-0-fundacao.md) | nada | pronta |
| 1 | [Projetos e threads](fase-1-projetos.md) | 0 | pronta |
| 2 | [Provedores de IA: três adapters e skills](fase-2-agentes.md) | 1 | **em andamento** |
| 3a | [Gravação e transcrição local](fase-3a-gravacao.md) | 1 | **em andamento** |
| UI | [Interface do DESIGN.md](fase-ui-interface.md) | 1 | pronta |
| 3b | [Falantes e impressão de voz](fase-3b-falantes.md) | 3a | **em andamento** |
| 4 | [Ata, requisitos, aprovação e eval](fase-4-requisitos.md) | 2, 3b | **em andamento** |
| 5 | [Arquiteto e vista do diagrama](fase-5-arquiteto.md) | 4 | pronta |
| 6 | [Roadmap e ADRs do projeto](fase-6-roadmap-adrs.md) | 5 | pronta |
| — | [Backlog: depois do MVP](backlog.md) | — | — |

As fases 2 e 3a/3b podem andar em paralelo depois da 1, porque não tocam nos mesmos módulos (`workflow` e `meetings`).

Em 2026-12-18 as fases 2, 3a, 3b e UI tinham todas as tasks feitas, faltando só os critérios de "Pronto quando" que pedem teste manual (gravação real, contas dos provedores, notebook, colegas gravando a voz). Esses testes ficaram adiados a pedido do dono do projeto, e a fase 4 abriu em paralelo com elas. Elas continuam em andamento até os testes passarem.

Em 2026-12-23 o dono do projeto fechou a fase UI e adiou para mais tarde o que falta nas fases 2, 3a, 3b e 4: tudo ali depende de gente gravando, de crédito no Codex ou de chave de API. Enquanto isso, o trabalho segue pelo [backlog](backlog.md), a começar pela segurança.

## Como acompanhar

Cada fase tem dois checklists:
- **Entra:** as tasks. Ao terminar uma, marque `[x]`.
- **Pronto quando:** os critérios de saída. Marque `[x]` só com a evidência ao lado, na mesma linha: o comando e o resultado, ou o que foi visto rodando. Exemplo: `- [x] O CI fica verde num push. (run #12, verde em 2027-01-08)`.

O ciclo:
1. Comece pela fase marcada como **próxima** nesta tabela. Mude o estado dela para "em andamento", aqui e no arquivo da fase.
2. Faça as tasks de "Entra" e marque cada uma.
3. Com todas as tasks e todos os critérios marcados, mude a fase para "pronta" e marque a fase seguinte como **próxima**.
4. Achou algo que falta e não está em "Entra"? Se é necessário para o "Pronto quando", acrescente como task nova. Se não é, vai para o [backlog](backlog.md).

Estados possíveis: próxima, não iniciada, em andamento, pronta. Só uma fase fica em andamento por vez, exceto a 2 em paralelo com a 3a ou a 3b, e a fase UI em paralelo com qualquer uma.

## Modelo de fase

```markdown
# Fase N: Nome

Estado: não iniciada | em andamento | pronta
Depende de: fases
ADRs: números

## Objetivo
Uma ou duas frases: o que existe no fim que não existia antes.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [ ] Task fechada e verificável.

## Fica fora
O que parece parte disto, mas não é. Não fazer.

## Entregáveis
Arquivos, telas, comandos.

## Pronto quando
- [ ] Critério verificável: um comando, um teste ou algo visto rodando. Ao marcar, anote a evidência.

## Notas para o agente
Armadilhas conhecidas, ordem sugerida, links.
```
