# Requisitos de Clínica Movimento — agendamento de sessões

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

O sistema deve permitir que o paciente marque sessões por um link aberto no navegador do celular, sem instalar aplicativo.

**Critérios de aceite**

- Dado um paciente com avaliação feita, quando ele abre o link no navegador do celular, então conclui o agendamento sem baixar nenhum aplicativo.

**Origem:** Marina, reunião 2026-01-12-1000 `01:43`

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

### RF-02

O sistema deve exigir avaliação registrada pela recepção antes de liberar o agendamento de sessões pelo link.

**Critérios de aceite**

- Dado um paciente sem avaliação registrada, quando ele abre o link, então o sistema não mostra horários para marcar.

**Origem:** Marina, reunião 2026-01-12-1000 `02:16`

> Marina: "Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."

### RF-03

Quando o paciente abrir o link, o sistema deve mostrar apenas os horários livres da agenda do fisioterapeuta definido pela recepção na avaliação.

**Critérios de aceite**

- Dado um paciente avaliado com a fisioterapeuta Carla, quando ele abre o link, então o sistema mostra só os horários livres da agenda da Carla.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RF-04

Se o paciente já tiver uma sessão marcada no mesmo dia, então o sistema deve recusar um novo agendamento nesse dia.

**Critérios de aceite**

- Com uma sessão marcada para terça às 8h, uma tentativa de marcar outra sessão na terça às 15h é recusada e o horário não fica reservado.

**Origem:** Marina, reunião 2026-01-12-1000 `03:14`

> Marina: "Não. Uma sessão por dia por paciente, no máximo. Fisioterapia não adianta fazer duas seguidas."

### RF-05

Quando o paciente cancelar uma sessão, pelo link ou pelo WhatsApp, o sistema deve liberar o horário para outro paciente.

**Critérios de aceite**

- Dado um horário marcado, quando o paciente cancela pelo link, então o horário volta a aparecer como livre para os outros pacientes.
- Dado um horário marcado, quando o paciente responde "cancelo" ao lembrete, então o horário volta a aparecer como livre para os outros pacientes.

**Origem:** Marina, reunião 2026-01-12-1000 `03:56`

> Marina: "Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar."

### RF-06

O sistema deve enviar lembrete da sessão por WhatsApp no dia anterior.

**Critérios de aceite**

- Para uma sessão na terça às 8h, o lembrete é enviado na segunda-feira.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-07

O sistema deve registrar no agendamento a resposta do paciente ao lembrete, confirmo ou cancelo.

**Critérios de aceite**

- Quando o paciente responde "confirmo" ao lembrete, a sessão fica marcada como confirmada.
- Quando o paciente responde "cancelo" ao lembrete, a sessão é cancelada.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-08

O sistema deve recusar o agendamento de paciente de convênio sem sessão autorizada na guia.

**Critérios de aceite**

- Dado um paciente de convênio com zero sessões autorizadas, quando ele abre o link, então o sistema não mostra horários para marcar.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RF-09

O sistema deve mostrar ao paciente de convênio quantas sessões autorizadas ainda faltam.

**Critérios de aceite**

- Com 10 sessões autorizadas e 3 já usadas, o paciente vê 7 sessões restantes.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RF-10

O sistema deve permitir que a recepção cadastre a guia do convênio manualmente, com o número de sessões autorizadas e a validade.

**Critérios de aceite**

- A recepção cadastra uma guia de 10 sessões com validade até 30/06, sem conexão com o sistema do convênio, e o paciente passa a poder marcar.

**Origem:** Marina, reunião 2026-01-12-1000 `05:09`

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

### RF-11

O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda.

**Critérios de aceite**

- Quando o fisioterapeuta bloqueia uma semana de férias, os horários dessa semana deixam de aparecer como livres no link.

**Origem:** Marina, reunião 2026-01-12-1000 `05:40`

> Marina: "O próprio fisioterapeuta tem que poder bloquear os horários dele. Férias, curso, médico, o que for."

### RF-12

O sistema deve mostrar à recepção, em uma tela, a agenda dos quatro fisioterapeutas no mesmo dia.

**Critérios de aceite**

- A recepção escolhe uma data e vê, na mesma tela, os horários dos quatro fisioterapeutas.

**Origem:** Marina, reunião 2026-01-12-1000 `06:03`

> Marina: "Ah, e a Joana precisa ver a agenda dos quatro no mesmo dia, numa tela só. Hoje ela tem quatro cadernos abertos."

## Requisitos não funcionais

### RNF-01

O sistema deve funcionar no navegador do celular, com letra grande o suficiente para o paciente ler sem aumentar o zoom.

**Critérios de aceite**

- O paciente lê os nomes dos fisioterapeutas e dos horários e conclui o agendamento sem aumentar o zoom da página.

**Origem:** Marina, reunião 2026-01-12-1000 `01:48`

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

## Regras de negócio

### RN-01

A agenda de cada fisioterapeuta deve funcionar de segunda a sexta das 7h às 19h e no sábado das 8h ao meio-dia.

**Critérios de aceite**

- Numa segunda-feira o link oferece horários entre 7h e 19h; num sábado, entre 8h e 12h; num domingo, nenhum horário.

**Origem:** Marina, reunião 2026-01-12-1000 `00:48`

> Marina: "De segunda a sexta, das sete da manhã às sete da noite. E sábado de manhã, das oito ao meio-dia."

### RN-02

Cada sessão deve durar 50 minutos, com 10 minutos de intervalo antes do horário seguinte.

**Critérios de aceite**

- Uma sessão que começa às 8h termina às 8h50 e o próximo horário livre começa às 9h.

**Origem:** Marina, reunião 2026-01-12-1000 `00:59`

> Marina: "Cinquenta minutos. Aí sobram dez pra arrumar a sala, trocar o lençol, essas coisas."

### RN-03

Cancelamento com 24 horas ou mais de antecedência não conta falta; cancelamento com menos de 24 horas ou ausência do paciente conta falta.

**Critérios de aceite**

- Um cancelamento feito 30 horas antes da sessão não gera falta; um cancelamento feito 2 horas antes gera falta.

**Origem:** Marina, reunião 2026-01-12-1000 `03:23`

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

### RN-04

Depois do limite de faltas definido pela clínica, o paciente só pode marcar pela recepção.

**Critérios de aceite**

- Com o limite configurado em 3 faltas, um paciente com 3 faltas não consegue marcar pelo link.

**Origem:** Marina, reunião 2026-01-12-1000 `04:08`

> Marina: "Ai, isso é um problema. Tem paciente que falta toda semana. Eu queria que depois de umas... sei lá, três faltas? Quatro? Ela não pudesse mais marcar pelo link, só pela recepção."

### RN-05

O pagamento da sessão não passa pelo sistema e continua na recepção, no cartão ou no Pix.

**Critérios de aceite**

- O link de agendamento não tem etapa de pagamento nem cobrança.

**Origem:** Marina, reunião 2026-01-12-1000 `06:19`

> Marina: "Pensei nisso, mas não. O pagamento continua na recepção, no cartão ou no Pix, como é hoje. Não quero mexer nisso agora."

### RN-06

O prontuário do paciente não faz parte do sistema e continua no sistema que a clínica já usa.

**Critérios de aceite**

- O sistema não exibe nem armazena ficha de prontuário.

**Origem:** Marina, reunião 2026-01-12-1000 `06:31`

> Marina: "Prontuário a gente já tem outro sistema, não precisa."

## Glossário

- **Sessão**: Atendimento de fisioterapia de 50 minutos com o fisioterapeuta definido na avaliação.
- **Avaliação**: Primeira consulta, marcada pela recepção, que define o fisioterapeuta do paciente.
- **Guia**: Autorização do convênio com o número de sessões liberadas e a validade.
- **Falta**: Sessão não realizada por cancelamento com menos de 24 horas de antecedência ou por ausência do paciente.
- **Bloqueio**: Período em que o fisioterapeuta não atende, como férias, curso ou consulta médica.

## Perguntas em aberto

- **PA-01.** A partir de quantas faltas o paciente deixa de marcar pelo link e passa a marcar só pela recepção? (sobre RN-04)
- **PA-02.** Quando a guia do convênio vence, o paciente pode marcar a sessão como particular? (sobre RF-08)
- **PA-03.** O fisioterapeuta pode remarcar sessões da própria agenda ou a remarcação fica só com a recepção? (sobre RF-11)
- **PA-04.** Quais convênios a clínica atende e quais regras valem para cada um? (sobre RF-08, RF-09)
- **PA-05.** Qual tamanho de letra a clínica considera "letra grande" nas telas do link? (sobre RNF-01)
