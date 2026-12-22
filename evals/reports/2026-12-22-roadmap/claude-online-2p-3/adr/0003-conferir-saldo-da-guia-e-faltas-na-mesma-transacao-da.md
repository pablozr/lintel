# 0003. Conferir saldo da guia e faltas na mesma transação da marcação

Estado: aceita  
Data: 2026-12-22

## Contexto

O paciente de convênio só marca se tiver sessão autorizada na guia (RN-06). Quem atinge o limite de faltas só marca pela recepção (RN-05). Cancelamento com menos de 24 horas conta como falta (RN-03), e não comparecer também (RN-04). Dois pedidos simultâneos não podem gastar a mesma última sessão. As regras a seguir são suposições até a clínica responder. O limite de faltas é uma configuração (PA-01). A contagem recomeça quando a recepção libera o paciente (PA-02). Guia vencida impede marcar pelo link (PA-03). Todos os convênios seguem a mesma regra (PA-04). A sessão sai do saldo ao ser marcada e volta se cancelada no prazo (PA-05). A falta consome saldo, e a recepção pode ajustar (PA-06). O paciente e a recepção veem o saldo (PA-15). As respostas podem mudar essas regras, não a conferência na transação.

## Decisão

Toda marcação, do link ou da recepção, passa pela mesma transação. Ela trava a linha do paciente e a da guia, confere avaliação, limite de faltas e saldo, e só então grava. O limite de faltas impede a marcação pelo link, não pela recepção. O saldo é calculado a partir das sessões ligadas à guia, sem contador gravado. A falta é uma marca na sessão, separada da situação de cancelada. Assim, um cancelamento tardio conta como falta e ainda libera o horário. Quando o link recusa por avaliação, faltas ou guia, a tela orienta a procurar a recepção. As suposições do contexto valem até a clínica responder.

## Alternativas consideradas

- Guardar o saldo num contador que sobe e desce: Um erro em cancelamento ou falta deixa o contador diferente das sessões reais, sem mostrar onde errou.
- Conferir o saldo antes, fora da transação: Dois pedidos ao mesmo tempo leem o mesmo saldo e passam os dois.

## Consequências

- Dois pedidos simultâneos não gastam a mesma última sessão autorizada.
- O saldo mostrado sempre corresponde às sessões registradas.
- Pedidos simultâneos do mesmo paciente esperam um pelo outro.
- Nenhuma tela pode gravar sessão fora dessa transação.
- O limite de faltas precisa ser preenchido antes do uso.
- Se as regras variarem por convênio, esta conferência precisa ser ampliada.

## Origem

Decisão D-03 da arquitetura.

**RF-10.** O sistema deve permitir que a recepção digite a guia do convênio com o número de sessões autorizadas.

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

Marina, reunião 2026-01-12-1000 `05:09`

**RF-11.** O sistema deve mostrar o saldo de sessões autorizadas de cada paciente de convênio.

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

Marina, reunião 2026-01-12-1000 `04:48`

**RF-16.** O sistema deve permitir que a recepção registre que o paciente não compareceu à sessão.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-01.** A avaliação é marcada só pela recepção, e o paciente só marca sessões pelo link depois dela.

> Marina: "Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."

Marina, reunião 2026-01-12-1000 `02:16`

**RN-03.** Cancelamento com menos de 24 horas de antecedência conta como falta.

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

Marina, reunião 2026-01-12-1000 `03:23`

**RN-04.** Não comparecer à sessão conta como falta.

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

Marina, reunião 2026-01-12-1000 `03:23`

**RN-05.** O paciente que atingir o limite de faltas só pode marcar sessão pela recepção.

> Marina: "Ai, isso é um problema. Tem paciente que falta toda semana. Eu queria que depois de umas... sei lá, três faltas? Quatro? Ela não pudesse mais marcar pelo link, só pela recepção."

Marina, reunião 2026-01-12-1000 `04:08`

**RN-06.** O paciente de convênio só pode marcar sessão se ainda tiver sessão autorizada na guia.

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

Marina, reunião 2026-01-12-1000 `04:48`

_Gerado pelo Lintel de adrs.yaml._
