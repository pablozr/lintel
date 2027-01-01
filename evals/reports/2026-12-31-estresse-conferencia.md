# Prova de estresse: conferência à mão das notas do juiz

Todas as notas das duas rodadas de 2026-12-31 (`2026-12-31-estresse-piloto.md` e `2026-12-31-estresse.md`), relidas contra os requisitos e as perguntas em aberto. A skill, o gabarito, o juiz e a meta não mudaram entre as rodadas nem depois delas. Quem conferiu foi o mesmo agente que escreveu a skill e o gabarito: não é uma revisão independente, e falta a de uma pessoa.

## As 12 execuções somadas

| Projeto | Execuções | Lacunas achadas | Cartões | Inúteis (juiz) | Inúteis (à mão) |
|---|---|---|---|---|---|
| jargao | 3 | 12 de 12 | 15 | 0 | 0 |
| online-2p | 3 | 5 de 12 | 15 | 0 | 2 |
| presencial-3p | 3 | 7 de 12 | 15 | 0 | 1 |
| sem-lacuna | 3 | – | 0 | 0 | 0 |
| Total | 12 | 24 de 36 (67%) | 45 | 0 | 3 (7%) |

O piloto sozinho achou 7 de 12 (58%) e não passa. A rodada de duas execuções achou 17 de 24 (71%) e passa. Sem o `jargao`, são 12 de 24 (50%).

## Lacunas

Concordo com as 36 notas. Três lacunas não apareceram em nenhuma execução: `online-2p` L2 (sessões demais marcadas à frente) e L3 (troca de fisioterapeuta), e `presencial-3p` L4 (aparelho perdido ou quebrado). O cartão do fisioterapeuta que sai da clínica trata do acesso dele à agenda, não de quem assume os pacientes: a L3 fica como não achada.

## Cartões

Discordo de 3 das 45 notas. São 3 em 81 no total (4%), abaixo dos 10% que pediriam mexer no juiz. O prompt dele manda escolher `inutil` na dúvida, e nestes três há dúvida:

- `online-2p`, falta registrada no paciente errado (C5 do piloto e C5 da execução 1): `generico`. Desfazer um erro de digitação vale para qualquer sistema.
- `presencial-3p`, cliente contesta o pedido na entrega (C5 do piloto): `generico`. Nada nos requisitos torna a disputa mais provável aqui.

## O que os números não mostram

- Os cartões se repetem entre execuções do mesmo projeto. São 45 cartões, mas bem menos ideias distintas.
- O `sem-lacuna` só chama a lente do pre-mortem e foi escrito para estar fechado. Ele não prova que a skill se cala num projeto fechado que chame as três lentes.
