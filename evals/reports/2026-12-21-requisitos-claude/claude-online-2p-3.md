# Requisitos de Agendamento da Clínica Movimento

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Quando o paciente abrir o link de agendamento, o sistema deve abrir a marcação de sessões no navegador, sem pedir a instalação de aplicativo.

**Critérios de aceite**

- Dado um celular sem nenhum aplicativo da clínica, quando o paciente toca no link, então a marcação abre no navegador.

**Origem:** Marina, reunião 2026-01-12-1000 `01:43`

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

### RF-02

O sistema deve permitir que a recepção registre o fisioterapeuta definido para o paciente na avaliação.

**Critérios de aceite**

- Dado um paciente avaliado, quando a recepção registra Bruno como fisioterapeuta dele, então o cadastro do paciente mostra Bruno.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RF-03

Quando o paciente for marcar uma sessão pelo link, o sistema deve mostrar somente os horários livres do fisioterapeuta definido para ele.

**Critérios de aceite**

- Dado um paciente definido para Bruno, quando ele abre a marcação, então vê os horários livres de Bruno e nenhum horário de outro fisioterapeuta.
- Dado um paciente definido para Bruno, quando ele abre a marcação, então não há opção de trocar de fisioterapeuta.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RF-04

Quando o paciente escolher um horário livre pelo link, o sistema deve marcar a sessão na agenda do fisioterapeuta dele.

**Critérios de aceite**

- Dado um horário livre de Bruno às 10h, quando um paciente de Bruno escolhe esse horário, então a sessão aparece na agenda de Bruno às 10h.
- Dado um horário já marcado, quando outro paciente abre a marcação, então esse horário não aparece como livre.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RF-05

Quando o paciente cancelar uma sessão pelo link, o sistema deve deixar o horário livre para outra pessoa.

**Critérios de aceite**

- Dada uma sessão marcada, quando o paciente a cancela pelo link, então o horário aparece como livre para outro paciente do mesmo fisioterapeuta, sem ação da recepção.

**Origem:** Marina, reunião 2026-01-12-1000 `03:56`

> Marina: "Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar."

### RF-06

Quando chegar o dia anterior a uma sessão marcada, o sistema deve enviar um lembrete ao paciente pelo WhatsApp.

**Critérios de aceite**

- Dada uma sessão marcada para quinta-feira, quando chega a quarta-feira, então o paciente recebe um lembrete no WhatsApp sem ação da recepção.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-07

Quando o paciente responder ao lembrete que confirma, o sistema deve registrar a sessão como confirmada.

**Critérios de aceite**

- Dado um lembrete enviado, quando o paciente responde "confirmo" no WhatsApp, então a sessão aparece como confirmada na agenda.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-08

Quando o paciente responder ao lembrete que cancela, o sistema deve cancelar a sessão.

**Critérios de aceite**

- Dado um lembrete enviado, quando o paciente responde "cancelo" no WhatsApp, então a sessão aparece como cancelada na agenda.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-09

O sistema deve permitir que a recepção digite a guia do convênio com o número de sessões autorizadas.

**Critérios de aceite**

- Dada uma guia de 10 sessões, quando a recepção digita a guia no cadastro do paciente, então o paciente passa a ter 10 sessões autorizadas.
- O registro da guia funciona sem conexão com o sistema de nenhum convênio.

**Origem:** Marina, reunião 2026-01-12-1000 `05:09`

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

### RF-10

O sistema deve mostrar quantas sessões autorizadas ainda faltam para o paciente de convênio.

**Critérios de aceite**

- Dada uma guia de 10 sessões com 4 já usadas e nenhuma marcada, quando o saldo é consultado, então o sistema mostra 6.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RF-11

O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda.

**Critérios de aceite**

- Dado um horário livre de Carla, quando Carla bloqueia esse horário, então ele deixa de aparecer para os pacientes no link.
- Carla consegue bloquear um período de vários dias, como o das férias.

**Origem:** Marina, reunião 2026-01-12-1000 `05:40`

> Marina: "O próprio fisioterapeuta tem que poder bloquear os horários dele. Férias, curso, médico, o que for."

### RF-12

O sistema deve mostrar à recepção as agendas dos quatro fisioterapeutas no mesmo dia, em uma única tela.

**Critérios de aceite**

- Dado um dia com sessões dos quatro fisioterapeutas, quando a recepção abre esse dia, então as quatro agendas aparecem juntas, sem trocar de tela.

**Origem:** Marina, reunião 2026-01-12-1000 `06:03`

> Marina: "Ah, e a Joana precisa ver a agenda dos quatro no mesmo dia, numa tela só. Hoje ela tem quatro cadernos abertos."

### RF-13

Quando o paciente abrir o link, o sistema deve identificar o paciente antes de mostrar horários ou sessões.

**Critérios de aceite**

- Dada uma pessoa não identificada, quando ela abre o link, então nenhum dado de paciente aparece.

**Origem:** inferido, ver as perguntas em aberto.

### RF-14

Quando o paciente não comparecer à sessão, o sistema deve permitir que a equipe da clínica registre a ausência.

**Critérios de aceite**

- Dada uma sessão cujo horário já passou, quando a equipe registra que o paciente não veio, então o total de faltas dele aumenta em 1.

**Origem:** inferido, ver as perguntas em aberto.

### RF-15

O sistema deve permitir que o paciente cancele pelo link uma sessão marcada.

**Critérios de aceite**

- Dado um paciente com sessão marcada, quando ele a cancela pelo link, então a sessão aparece como cancelada na agenda.

**Origem:** Marina, reunião 2026-01-12-1000 `03:56`

> Marina: "Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar."

### RF-16

O sistema deve permitir que a recepção marque sessões para o paciente.

**Critérios de aceite**

- Dado um horário livre do fisioterapeuta do paciente, quando a recepção marca a sessão para ele, então ela aparece na agenda desse fisioterapeuta.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

As telas do link devem funcionar em celular com 360 px de largura (valor proposto, a confirmar com o cliente).

**Critérios de aceite**

- Em uma tela de 360 px de largura, o paciente marca e cancela uma sessão sem rolar para os lados e sem ampliar a página.

**Origem:** Marina, reunião 2026-01-12-1000 `01:48`

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

### RNF-02

Os textos das telas do link devem ter letra de pelo menos 18 px (valor proposto, a confirmar com o cliente).

**Critérios de aceite**

- Nenhum texto das telas do link aparece com menos de 18 px no celular.

**Origem:** Marina, reunião 2026-01-12-1000 `01:48`

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

## Regras de negócio

### RN-01

A avaliação é marcada pela recepção, e o paciente só marca sessões pelo link depois dela.

**Critérios de aceite**

- O link não oferece a marcação de avaliação.
- Dado um paciente que ainda não fez a avaliação, quando ele tenta marcar uma sessão pelo link, então o sistema recusa a marcação.

**Origem:** Marina, reunião 2026-01-12-1000 `02:16`

> Marina: "Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."

### RN-02

Cada paciente pode ter no máximo uma sessão por dia.

**Critérios de aceite**

- Dado um paciente com sessão marcada na terça-feira às 9h, quando ele tenta marcar outra na mesma terça-feira, então o sistema recusa a marcação.

**Origem:** Marina, reunião 2026-01-12-1000 `03:14`

> Marina: "Não. Uma sessão por dia por paciente, no máximo. Fisioterapia não adianta fazer duas seguidas."

### RN-03

As sessões acontecem no horário da clínica, de segunda a sexta das 7h às 19h e sábado das 8h às 12h.

**Critérios de aceite**

- Nenhum horário oferecido começa antes da abertura ou termina depois do fechamento do dia.
- Nenhum horário é oferecido no domingo.

**Origem:** Marina, reunião 2026-01-12-1000 `00:48`

> Marina: "De segunda a sexta, das sete da manhã às sete da noite. E sábado de manhã, das oito ao meio-dia."

### RN-04

Cada sessão dura 50 minutos e é seguida de 10 minutos para arrumar a sala.

**Critérios de aceite**

- Dada uma sessão às 9h, o próximo horário do mesmo fisioterapeuta começa às 10h ou depois.

**Origem:** Marina, reunião 2026-01-12-1000 `00:59`

> Marina: "Cinquenta minutos. Aí sobram dez pra arrumar a sala, trocar o lençol, essas coisas."

### RN-05

Cancelamento com menos de 24 horas de antecedência, ou não comparecimento, conta como falta.

**Critérios de aceite**

- Dada uma sessão na quinta-feira às 10h, quando o paciente cancela na quarta-feira às 9h, então não é registrada falta.
- Dada uma sessão na quinta-feira às 10h, quando o paciente cancela na quarta-feira às 11h, então é registrada uma falta.
- Dada uma sessão a que o paciente não veio, então é registrada uma falta.

**Origem:** Marina, reunião 2026-01-12-1000 `03:23`

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

### RN-06

A cobrança da falta é resolvida pela recepção, fora do sistema.

**Critérios de aceite**

- Quando uma falta é registrada, o sistema não gera cobrança.

**Origem:** Marina, reunião 2026-01-12-1000 `03:41`

> Marina: "No particular, é. No convênio, conta como sessão usada. Mas isso a recepção resolve, não precisa ficar no sistema agora."

### RN-07

O paciente que atingir o limite de faltas, ainda a definir, só pode marcar sessões pela recepção.

**Critérios de aceite**

- Dado um paciente que atingiu o limite de faltas, quando ele tenta marcar pelo link, então o sistema recusa a marcação.
- Dado o mesmo paciente, quando a recepção marca a sessão para ele, então a sessão é marcada.

**Origem:** Marina, reunião 2026-01-12-1000 `04:08`

> Marina: "Ai, isso é um problema. Tem paciente que falta toda semana. Eu queria que depois de umas... sei lá, três faltas? Quatro? Ela não pudesse mais marcar pelo link, só pela recepção."

### RN-08

O paciente de convênio só pode marcar se ainda tiver sessão autorizada.

**Critérios de aceite**

- Dado um paciente de convênio com 1 sessão autorizada restante, quando ele escolhe um horário livre, então a sessão é marcada.
- Dado um paciente de convênio sem sessão autorizada restante, quando ele tenta marcar pelo convênio, então o sistema recusa a marcação.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RN-09

O pagamento é feito na recepção, no cartão ou no Pix, e não pelo link.

**Critérios de aceite**

- Nenhuma tela do link pede pagamento ou dados de cartão.

**Origem:** Marina, reunião 2026-01-12-1000 `06:19`

> Marina: "Pensei nisso, mas não. O pagamento continua na recepção, no cartão ou no Pix, como é hoje. Não quero mexer nisso agora."

### RN-10

O prontuário fica no outro sistema que a clínica já usa.

**Critérios de aceite**

- Nenhuma tela do sistema de agendamento tem campo de prontuário.

**Origem:** Marina, reunião 2026-01-12-1000 `06:31`

> Marina: "Prontuário a gente já tem outro sistema, não precisa."

## Glossário

- **Avaliação**: Primeira consulta do paciente, marcada pela recepção, em que a clínica vê o caso e a recepção define o fisioterapeuta.
- **Sessão**: Atendimento de fisioterapia de 50 minutos, marcado depois da avaliação.
- **Falta**: Sessão a que o paciente não veio ou que ele cancelou com menos de 24 horas de antecedência.
- **Guia**: Autorização do convênio que informa o número de sessões do paciente.
- **Sessão autorizada**: Sessão que o convênio liberou na guia do paciente.
- **Particular**: Atendimento pago pelo próprio paciente, sem convênio.
- **Recepção**: Quem atende os pacientes e cuida das agendas na clínica. Hoje é a Joana.
- **Bloqueio**: Período em que o fisioterapeuta não atende, como férias, curso ou consulta médica.
- **Link**: Endereço que o paciente abre no navegador do celular para marcar e cancelar sessões.

## Perguntas em aberto

- **PA-01.** Quantas faltas impedem o paciente de marcar pelo link, três ou quatro? Elas são contadas em qual período, e o que libera o paciente de novo? Marina ficou de ver o número com a Joana. (sobre RN-07)
- **PA-02.** Se a guia vencer, o paciente pode marcar como particular ou precisa esperar a nova guia? (sobre RN-08, RF-09)
- **PA-03.** O fisioterapeuta pode remarcar os pacientes dele ou só a recepção pode? Marina ficou de conversar com a equipe. (sobre RF-11)
- **PA-04.** Quais convênios a clínica atende e quais são as regras de cada um? Marina ficou de enviar a lista. (sobre RF-09, RF-10, RN-08)
- **PA-05.** O lembrete sai no dia anterior, quando podem faltar menos de 24 horas para a sessão. Quem responder "cancelo" nesse caso leva falta? (sobre RF-08, RN-05)
- **PA-06.** A que horas o lembrete deve ser enviado? Para a sessão de segunda-feira, ele pode sair no domingo? (sobre RF-06)
- **PA-07.** O horário cancelado pela resposta no WhatsApp também volta a ficar livre na hora, como no cancelamento pelo link? (sobre RF-05, RF-08)
- **PA-08.** Quando uma sessão sai do saldo do convênio, ao ser marcada ou ao ser realizada? A falta deve ser descontada pelo sistema ou pela recepção? (sobre RF-10, RN-06, RN-08)
- **PA-09.** Quem deve ver quantas sessões do convênio faltam, o paciente no link, a recepção ou os dois? (sobre RF-10)
- **PA-10.** Como o paciente se identifica no link, já que muitos têm dificuldade com o celular? Pode ser um link individual enviado pelo WhatsApp? (sobre RF-13)
- **PA-11.** Quem registra que o paciente não veio, a recepção ou o fisioterapeuta? (sobre RF-14, RN-05)
- **PA-12.** Se o fisioterapeuta bloquear um período que já tem sessões marcadas, o que acontece com elas e quem avisa os pacientes? (sobre RF-11)
- **PA-13.** O paciente pode remarcar pelo link ou precisa cancelar e marcar de novo? (sobre RF-04, RF-05)
- **PA-14.** Marina pediu que funcione bem no celular e com letra grande, sem dar números. Tela de 360 px de largura e letra de 18 px atendem? São valores propostos, para conferir no protótipo. (sobre RNF-01, RNF-02)
- **PA-15.** A avaliação marcada pela recepção deve entrar na agenda do sistema, para o horário dela não aparecer como livre no link? Se sim, quanto tempo ela dura? (sobre RN-01, RF-03)
- **PA-16.** A recepção vai marcar sessões dentro do sistema? Se sim, para qualquer paciente ou só para quem atingiu o limite de faltas? (sobre RF-16, RN-07)
