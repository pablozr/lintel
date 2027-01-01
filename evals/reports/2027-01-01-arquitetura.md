# Eval: arquitetura

Gerado por `npm run eval -- --etapa arquitetura --agente claude --vezes 3` em 2027-01-01.
Modelo: claude-opus-5-6. Sem juiz: tudo é conferido por código. A constituição de todos os casos é `evals/constituicao.md` (só PostgreSQL).

## Resultado

| Agente | Caso | Execução | Nós | Decisões | Rodadas do agente | Válida | Rastreio | Constituição | Sobreposição | Fontes que abrem | Debate | Tempo | Passa |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| claude | jargao | 1 | 11 | 8 | 1 | sim | 100% | respeitada | 0 | 21 de 22 (1 sem conferir) | nova versão válida | 429 s | sim |
| claude | jargao | 2 | 9 | 7 | 1 | sim | 100% | respeitada | 0 | 22 de 22 | – | 367 s | sim |
| claude | jargao | 3 | 9 | 8 | 1 | sim | 100% | respeitada | 0 | 24 de 24 | – | 325 s | sim |
| claude | online-2p | 1 | 7 | 8 | 1 | sim | 100% | respeitada | 0 | 29 de 30 (1 sem conferir) | nova versão válida | 423 s | sim |
| claude | online-2p | 2 | 7 | 8 | 1 | sim | 100% | respeitada | 0 | 30 de 31 (1 sem conferir) | – | 246 s | sim |
| claude | online-2p | 3 | 6 | 8 | 1 | sim | 100% | respeitada | 0 | 30 de 31 (1 sem conferir) | – | 266 s | sim |
| claude | presencial-3p | 1 | 7 | 8 | 1 | sim | 100% | respeitada | 0 | 26 de 26 | nova versão válida | 307 s | sim |
| claude | presencial-3p | 2 | 7 | 8 | 1 | sim | 100% | respeitada | 0 | 27 de 27 | – | 200 s | sim |
| claude | presencial-3p | 3 | 7 | 8 | 1 | sim | 100% | respeitada | 0 | 30 de 30 | – | 226 s | sim |

Passa quando a checagem do app não aponta nada, o rastreio é ≥ 90%, toda decisão tem alternativa, fonte, requisito e a ordem neutra (ADR-0052), nada se sobrepõe em pé nem deitado, nenhuma fonte dá "não existe" e o debate gera uma versão nova que continua válida, ou a recusa citando o requisito ou a regra que a troca quebra.
Rodadas do agente acima de 1 são correções que o app pediu (até 2 por pedido).

Posição da opção escolhida na tela, por decisão, sem o debate: 1 de 2: 11; 1 de 3: 20; 2 de 2: 16; 2 de 3: 16; 3 de 3: 8.

## Falhas

Nenhuma.

## Fontes sem conferir

O site recusou ou demorou a responder ao eval.

- https://www.planalto.gov.br/ccivil_03/leis/l5172compilado.htm
- https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm
