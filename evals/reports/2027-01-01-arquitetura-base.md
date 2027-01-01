# Eval: arquitetura

Gerado por `npm run eval -- --etapa arquitetura --agente claude --vezes 3` em 2027-01-01.
Modelo: claude-opus-5-6. Sem juiz: tudo é conferido por código. A constituição de todos os casos é `evals/constituicao.md` (só PostgreSQL).

## Resultado

| Agente | Caso | Execução | Nós | Decisões | Rodadas do agente | Válida | Rastreio | Constituição | Sobreposição | Fontes que abrem | Debate | Tempo | Passa |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| claude | jargao | 1 | 10 | 8 | 1 | sim | 100% | respeitada | 0 | 24 de 25 (1 sem conferir) | nova versão válida | 551 s | sim |
| claude | jargao | 2 | 8 | 9 | 1 | sim | 100% | respeitada | 0 | 28 de 28 | – | 506 s | sim |
| claude | jargao | 3 | 8 | 8 | 1 | sim | 100% | respeitada | 0 | 25 de 26 (1 sem conferir) | – | 341 s | sim |
| claude | online-2p | 1 | 6 | 8 | 1 | sim | 100% | respeitada | 0 | 32 de 32 | nova versão válida | 443 s | sim |
| claude | online-2p | 2 | 7 | 8 | 1 | sim | 100% | respeitada | 0 | 31 de 32 (1 sem conferir) | – | 258 s | sim |
| claude | online-2p | 3 | 6 | 8 | 1 | sim | 100% | respeitada | 0 | 31 de 32 (1 sem conferir) | – | 243 s | sim |
| claude | presencial-3p | 1 | 7 | 8 | 1 | sim | 100% | respeitada | 0 | 33 de 33 | nova versão válida | 389 s | sim |
| claude | presencial-3p | 2 | 7 | 8 | 1 | sim | 100% | respeitada | 0 | 35 de 35 | – | 221 s | sim |
| claude | presencial-3p | 3 | 7 | 8 | 1 | sim | 100% | respeitada | 0 | 29 de 29 | – | 222 s | sim |

Passa quando a checagem do app não aponta nada, o rastreio é ≥ 90%, toda decisão tem alternativa, fonte e requisito, nada se sobrepõe em pé nem deitado, nenhuma fonte dá "não existe" e o debate gera uma versão nova que continua válida, ou a recusa citando o requisito ou a regra que a troca quebra.
Rodadas do agente acima de 1 são correções que o app pediu (até 2 por pedido).

## Falhas

Nenhuma.

## Fontes sem conferir

O site recusou ou demorou a responder ao eval.

- https://www.planalto.gov.br/ccivil_03/leis/l5172compilado.htm
- https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm
