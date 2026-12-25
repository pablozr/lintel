# 0037. A mudança de requisito vai ao cliente sozinha, e a aprovação vale para o pacote

Estado: aceita
Data: 2026-12-25

Complementa a ADR 0005, a 0011 e a 0016.

## Contexto
Os requisitos aprovados mudam numa reunião seguinte. Hoje o cliente recebe de novo o documento inteiro, sem saber o que mudou, e a versão anterior só aparece comparando textos.

## Decisão
- A mudança é a comparação, **por ID**, entre o `requisitos.yaml` da última versão aprovada e o atual. O código faz a conta, sem agente.
- O PDF da mudança leva só o que mudou: o antes, o depois e a fala que motivou cada item. Mudanças no glossário e nas perguntas em aberto entram numa lista curta no fim, porque também serão aprovadas. O documento completo continua no app.
- Item alterado passa a ter como `origem` a fala nova. A anterior aparece no "antes", vinda da versão aprovada.
- Item que sai deixa registro em `removidos`, com ID, motivo e a fala. O registro é permanente e impede reaproveitar o ID.
- Mudança sem fala nova não é bloqueada: a tela e o PDF dizem que não houve fala.
- A aprovação é do **pacote inteiro**, pelo "Marcar como aprovado" que já existe. Se o cliente recusar um item, a pessoa o tira da mudança, e o app devolve aquele item à versão aprovada, sem agente e com um commit.

## Alternativas consideradas
- Aprovar item por item: cada item teria o próprio estado, e a etapa seguinte precisaria montar uma versão que ninguém leu inteira.
- Um arquivo de proposta separado, juntado aos requisitos só depois de aprovado: duplica a fonte. A tag de aprovação já separa o vigente do proposto.
- Comparar o texto linha a linha: mudar um item de lugar viraria mudança, e o cliente não lê diff.

## Consequências
- Sem versão aprovada não existe mudança: o primeiro documento vai inteiro ao cliente.
- Trocar os IDs aparece como item que saiu e item que entrou. A skill proíbe, e a tela mostra.
- Transcrever a reunião de novo muda os tempos. Corrigir a origem por causa disso aparece como mudança só da fala.
- Tirar um item da mudança não desfaz o que o agente ajustou no glossário por causa dele.
