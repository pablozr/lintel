# 0003. Calcular saldo da guia e faltas a partir das sessões gravadas

Estado: aceita  
Data: 2026-12-22

## Contexto

O paciente de convênio só marca se ainda tiver sessão autorizada na guia (RN-06), e o sistema mostra o saldo (RF-11). Cancelar com menos de 24 horas ou não comparecer conta como falta (RN-03, RN-04). Quem atinge o limite de faltas só marca pela recepção (RN-05). A cobrança da falta fica fora do sistema (RN-09). A clínica ainda vai responder o limite de faltas (PA-01), o período da contagem (PA-02), a guia vencida (PA-03), as regras de cada convênio (PA-04), o momento do desconto na guia (PA-05), a falta no convênio (PA-06), quem registra o não comparecimento (PA-12) e quem vê o saldo (PA-15). Essas respostas mudam regras e telas, mas não a escolha de calcular pelo histórico.

## Decisão

O saldo da guia e o total de faltas são contados a partir das sessões gravadas, sem contador guardado à parte. Ao marcar, a aplicação trava a linha do paciente no PostgreSQL, confere faltas e guia e grava a sessão na mesma transação. O limite de faltas é uma configuração e bloqueia só a marcação pelo link. Até as respostas da clínica, valem estas suposições. A sessão marcada reserva uma da guia, mas a tela mostra as restantes sem descontá-la, com as marcadas ao lado. As faltas contam desde a última liberação feita pela recepção. A recepção registra o não comparecimento e ajusta à mão a falta no convênio. Com a guia vencida ou esgotada, o paciente procura a recepção. O saldo aparece para a recepção e para o paciente.

## Alternativas consideradas

- Guardar o saldo e as faltas como contadores: O número pode divergir das sessões quando houver cancelamento ou correção.
- Colocar as regras em gatilhos do banco: Há perguntas em aberto sobre essas regras, e mudar e testar na aplicação é mais simples.

## Consequências

- Cancelar ou corrigir uma sessão já corrige o saldo e o total de faltas.
- A trava impede que o paciente gaste a última sessão da guia duas vezes.
- Toda marcação, pelo link ou pela recepção, precisa passar por essa mesma transação.
- Quem gravar direto no banco escapa dessas regras, porque elas ficam na aplicação.
- O ajuste manual da guia depende de a recepção lembrar.
- O limite de faltas precisa ser preenchido antes de abrir o link aos pacientes (PA-01).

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

_Gerado pelo Lintel de adrs.yaml._
