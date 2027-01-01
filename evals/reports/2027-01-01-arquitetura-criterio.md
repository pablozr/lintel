# Decisão em ordem neutra: critério escrito antes da rodada

Escrito em 2027-01-01, antes de mudar a skill `arquiteto` e de gerar qualquer saída com ela. Não muda depois de ver resultado (ADR-0014).

## As rodadas

- Duas, com os mesmos requisitos (`evals/reports/2026-12-22-arquitetura/requisitos`), o mesmo modelo e o mesmo dia: a linha de base, com a skill da `main` em 3834a4b, e a versão nova.
- Casos `jargao`, `online-2p` e `presencial-3p`, três execuções cada.
- Nenhuma rodada completa é repetida para buscar número melhor. Se uma rodada cair por motivo de fora (limite de uso, rede), ela também aparece no relatório.

## A versão nova não pode piorar (AC6)

Piora se acontecer qualquer uma destas, seja qual for a causa:

- menos execuções que passam do que na linha de base;
- rastreio médio, ou o pior rastreio, abaixo da linha de base;
- mais execuções com problema na checagem do app ou com a constituição violada.

Rodadas de correção, tempo, nós e número de decisões entram no relatório, mas não decidem.

## "Mudaria se" cita o projeto (AC7)

Leio o `mudaria_se` de **todas** as decisões das 9 execuções novas, sem as versões do debate, com os requisitos e a transcrição do caso ao lado. A frase é **específica** só se as três respostas forem sim:

1. **Âncora:** ela cita um requisito, um número, um prazo ou uma restrição que está nos requisitos, na constituição ou na transcrição do caso? Só o ID, colado numa frase que serviria a qualquer projeto, não conta.
2. **Condição:** dá para saber se aconteceu? "Se o volume crescer" ou "se a equipe preferir" não dá; "se passar de uma filial para três" dá.
3. **Troca:** se acontecer, uma das alternativas da própria decisão passa a ser a escolha razoável?

Teste final: se a frase puder ser colada, sem mudar nada, na decisão de outro projeto com a mesma tecnologia, é genérica. Na dúvida, é genérica. Decisão sem `mudaria_se` conta como genérica.

**Parada:** se metade ou mais das decisões lidas for genérica, o trabalho para aqui. O PR fica como rascunho, com o resultado, e nem a skill nem este critério são ajustados para passar.

A nota de cada frase vai no relatório, com a frase, para outra pessoa conferir. Quem lê é o mesmo agente que mudou a skill: não é uma leitura independente.

## Ordem das opções (AC4)

Conto em que posição a escolhida aparece na tela em todas as decisões. É só para mostrar se a ordem entrega a escolha; não decide nada.
