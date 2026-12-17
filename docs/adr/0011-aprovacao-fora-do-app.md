# 0011. Aprovação fora do app: PDF e marcação manual

Estado: aceita
Data: 2026-12-14

## Contexto
Quem valida os requisitos é uma pessoa do setor, que não usa o app. Não há servidor nem contas (ADR-0001).

## Decisão
- O app exporta um PDF formal (`printToPDF`).
- O usuário envia o PDF pelo canal que quiser, recebe o ok e clica em "Marcar como aprovado", informando quem aprovou.
- O app grava a data e cria a tag git `<etapa>-aprovado-vN`.

## Alternativas consideradas
- Um link de aprovação para a pessoa do setor: exige servidor e contas.
- Assinatura digital: custo e complexidade sem demanda.

## Consequências
- A aprovação é declarada, não comprovada. Serve para um processo interno de confiança.
- Para provar o que foi aprovado, o PDF exportado guarda o hash do commit no rodapé.
