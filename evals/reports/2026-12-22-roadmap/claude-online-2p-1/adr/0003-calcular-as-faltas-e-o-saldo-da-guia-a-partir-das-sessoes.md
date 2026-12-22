# 0003. Calcular as faltas e o saldo da guia a partir das sessões gravadas

Estado: aceita  
Data: 2026-12-22

## Contexto

O paciente só marca pelo link depois da avaliação (RN-01) e enquanto não atingir o limite de faltas (RN-05). O de convênio também precisa ter sessão autorizada na guia (RN-06). Não comparecer ou cancelar com menos de 24 horas conta como falta (RN-03, RN-04). O sistema não se conecta aos convênios, e a recepção digita a guia (RN-11, RF-10). O cálculo a partir das sessões já foi escolhido. Algumas regras são suposições até a clínica responder: o limite de faltas (PA-01), o período de contagem (PA-02), a guia vencida (PA-03), o momento do desconto (PA-05) e a falta no convênio (PA-06).

## Decisão

O sistema não guarda contador de faltas nem de saldo: calcula os dois lendo as sessões gravadas. Ao marcar, uma única transação trava a linha do paciente, confere avaliação, faltas e saldo, e grava a sessão. O saldo mostrado é o número de sessões autorizadas menos as realizadas. Para liberar nova marcação, as sessões já marcadas também contam como usadas. Uma sessão que passou sem registro de falta conta como realizada. A falta no convênio não desconta do saldo sozinha: a recepção ajusta a guia à mão. As faltas são contadas desde a última vez que a recepção zerou a contagem. O limite de faltas é um valor que a clínica preenche antes de abrir o link. Quem atingiu o limite ou está com a guia vencida é recusado no link e orientado a procurar a recepção.

## Alternativas consideradas

- Guardar o saldo e as faltas em contadores: Cada marcação, cancelamento e correção teria de atualizar o número, e um esquecimento deixaria o total errado.
- Consultar o saldo no sistema do convênio: A RN-11 exclui integração com os sistemas dos convênios.

## Consequências

- Cancelar ou corrigir uma sessão já corrige as faltas e o saldo.
- Dois pedidos simultâneos não gastam a mesma última sessão autorizada.
- Dois pedidos do mesmo paciente são atendidos um após o outro.
- A recepção precisa registrar quem não veio. Sem isso, a sessão conta como realizada.
- O link não pode ser aberto aos pacientes enquanto a clínica não preencher o limite de faltas.
- Registrar uma falta não gera cobrança, que continua fora do sistema (RN-09).
- Uma resposta diferente às perguntas do contexto muda a regra do cálculo, mas não exige corrigir contadores.

## Origem

Decisão D-03 da arquitetura.

**RF-02.** Quando a recepção registrar a avaliação, o sistema deve gravar o fisioterapeuta que ela definiu para o paciente.

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

Marina, reunião 2026-01-12-1000 `02:52`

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

**RN-09.** A cobrança da falta é resolvida pela recepção, fora do sistema.

> Marina: "No particular, é. No convênio, conta como sessão usada. Mas isso a recepção resolve, não precisa ficar no sistema agora."

Marina, reunião 2026-01-12-1000 `03:41`

**RN-11.** O sistema não se integra aos sistemas dos convênios.

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

Marina, reunião 2026-01-12-1000 `05:09`

_Gerado pelo Lintel de adrs.yaml._
