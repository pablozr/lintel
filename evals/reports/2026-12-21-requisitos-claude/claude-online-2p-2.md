# Requisitos de Agendamento da Clínica Movimento

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Quando a recepção registrar a avaliação de um paciente, o sistema deve gravar o fisioterapeuta definido para ele.

**Critérios de aceite**

- Dado um paciente avaliado, quando a recepção define Bruno como fisioterapeuta, então o cadastro do paciente mostra Bruno.
- Dado um paciente no link, quando ele marca uma sessão, então não existe opção de trocar o fisioterapeuta.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RF-02

Quando o paciente abrir o link para marcar, o sistema deve mostrar só os horários livres do fisioterapeuta definido para ele.

**Critérios de aceite**

- Dado um paciente do Bruno, quando ele abre o link, então vê os horários livres do Bruno e nenhum horário da Carla.
- Dado um horário já ocupado ou bloqueado na agenda do Bruno, quando o paciente abre o link, então esse horário não aparece.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RF-03

Quando o paciente escolher um horário livre no link, o sistema deve marcar a sessão na agenda do fisioterapeuta dele.

**Critérios de aceite**

- Dado um horário livre na terça às 9h, quando o paciente escolhe esse horário, então a sessão aparece na agenda do fisioterapeuta na terça às 9h.
- Dada a sessão marcada, quando outro paciente abre o link, então o horário não aparece mais como livre.

**Origem:** Marina, reunião 2026-01-12-1000 `01:43`

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

### RF-04

Quando a recepção marcar uma sessão para um paciente, o sistema deve gravar a sessão na agenda do fisioterapeuta dele.

**Critérios de aceite**

- Dado um paciente impedido de marcar pelo link por faltas, quando a recepção marca a sessão, então ela aparece na agenda do fisioterapeuta.

**Origem:** Marina, reunião 2026-01-12-1000 `04:08`

> Marina: "Ai, isso é um problema. Tem paciente que falta toda semana. Eu queria que depois de umas... sei lá, três faltas? Quatro? Ela não pudesse mais marcar pelo link, só pela recepção."

### RF-05

Quando o paciente cancelar uma sessão pelo link, o sistema deve deixar o horário livre para outro paciente.

**Critérios de aceite**

- Dada uma sessão marcada na quinta às 10h, quando o paciente cancela pelo link, então o horário de quinta às 10h volta a aparecer como livre, sem ação da recepção.

**Origem:** Marina, reunião 2026-01-12-1000 `03:56`

> Marina: "Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar."

### RF-06

Quando chegar o dia anterior a uma sessão marcada, o sistema deve enviar um lembrete ao paciente pelo WhatsApp.

**Critérios de aceite**

- Dada uma sessão na quarta, quando chega a terça, então o paciente recebe um lembrete no WhatsApp com a data e o horário, sem ação da recepção.
- Dada uma sessão cancelada antes do envio, quando chega o dia anterior, então nenhum lembrete dela é enviado.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-07

Quando o paciente responder ao lembrete que confirma, o sistema deve registrar a sessão como confirmada.

**Critérios de aceite**

- Dado um lembrete recebido, quando o paciente responde "confirmo" no WhatsApp, então a sessão aparece como confirmada na agenda.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-08

Quando o paciente responder ao lembrete que cancela, o sistema deve cancelar a sessão.

**Critérios de aceite**

- Dado um lembrete recebido, quando o paciente responde "cancelo" no WhatsApp, então a sessão fica cancelada e o horário volta a aparecer como livre.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-09

Quando a recepção digitar a guia de um paciente de convênio, o sistema deve gravar o número de sessões autorizadas.

**Critérios de aceite**

- Dada uma guia de 10 sessões, quando a recepção digita a guia, então o paciente passa a ter 10 sessões autorizadas.

**Origem:** Marina, reunião 2026-01-12-1000 `05:09`

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

### RF-10

O sistema deve mostrar quantas sessões autorizadas ainda faltam para cada paciente de convênio.

**Critérios de aceite**

- Dada uma guia de 10 sessões com 3 já feitas e nenhuma outra marcada, quando o saldo é consultado, então o sistema mostra 7.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RF-11

Quando o fisioterapeuta bloquear um período da própria agenda, o sistema deve impedir novas marcações nesse período.

**Critérios de aceite**

- Dado um bloqueio do Bruno na sexta das 14h às 18h, quando um paciente dele abre o link, então nenhum horário desse período aparece.
- O fisioterapeuta grava o bloqueio sem ação da recepção.
- Dado o Bruno usando o sistema, quando ele bloqueia horários, então só a agenda dele muda.

**Origem:** Marina, reunião 2026-01-12-1000 `05:40`

> Marina: "O próprio fisioterapeuta tem que poder bloquear os horários dele. Férias, curso, médico, o que for."

### RF-12

O sistema deve mostrar à recepção, em uma única tela, a agenda dos quatro fisioterapeutas no mesmo dia.

**Critérios de aceite**

- Dado um dia escolhido, quando a recepção abre a agenda, então vê as sessões dos quatro fisioterapeutas sem trocar de tela.

**Origem:** Marina, reunião 2026-01-12-1000 `06:03`

> Marina: "Ah, e a Joana precisa ver a agenda dos quatro no mesmo dia, numa tela só. Hoje ela tem quatro cadernos abertos."

### RF-13

Se o paciente tiver atingido o limite de faltas da clínica, então o sistema deve recusar a marcação pelo link.

**Critérios de aceite**

- Dado um paciente com número de faltas igual ao limite, quando ele tenta marcar pelo link, então a sessão não é marcada.
- Dado um paciente com uma falta a menos que o limite, quando ele marca pelo link, então a sessão é marcada.

**Origem:** Marina, reunião 2026-01-12-1000 `04:08`

> Marina: "Ai, isso é um problema. Tem paciente que falta toda semana. Eu queria que depois de umas... sei lá, três faltas? Quatro? Ela não pudesse mais marcar pelo link, só pela recepção."

### RF-14

Quando a recepção informar que o paciente não veio, o sistema deve registrar uma falta para ele.

**Critérios de aceite**

- Dado um paciente com 1 falta, quando a recepção informa que ele não veio à sessão, então ele passa a ter 2 faltas.

**Origem:** inferido, ver as perguntas em aberto.

### RF-15

Quando o paciente abrir o link, o sistema deve identificar quem ele é antes de mostrar horários ou sessões.

**Critérios de aceite**

- Dada uma pessoa não identificada, quando ela abre o link, então não vê sessões nem dados de nenhum paciente.

**Origem:** inferido, ver as perguntas em aberto.

### RF-16

Se a marcação pelo link for recusada por limite de faltas, então o sistema deve avisar o paciente para procurar a recepção.

**Critérios de aceite**

- Dado um paciente que atingiu o limite de faltas, quando a marcação dele é recusada, então a tela mostra o aviso para procurar a recepção.

**Origem:** inferido, ver as perguntas em aberto.

### RF-17

Quando a recepção cancelar uma sessão, o sistema deve deixar o horário livre para outro paciente.

**Critérios de aceite**

- Dada uma sessão marcada na quinta às 10h, quando a recepção cancela a sessão, então o horário de quinta às 10h volta a aparecer como livre.

**Origem:** inferido, ver as perguntas em aberto.

### RF-18

Quando a recepção remarcar uma sessão, o sistema deve mudar a sessão para o novo horário na agenda do fisioterapeuta.

**Critérios de aceite**

- Dada uma sessão na quinta às 10h, quando a recepção remarca para a sexta às 9h, então a sessão aparece na sexta às 9h e a quinta às 10h fica livre.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O link de agendamento deve abrir no navegador do celular, sem instalar aplicativo.

**Critérios de aceite**

- No Chrome do Android e no Safari do iPhone, o paciente abre o link e marca uma sessão sem instalar nada.

**Origem:** Marina, reunião 2026-01-12-1000 `01:43`

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

### RNF-02

As telas do paciente devem funcionar no celular, sem rolar para o lado nem ampliar a página.

**Critérios de aceite**

- Na menor largura de tela definida na resposta da PA-14, o paciente marca e cancela uma sessão sem rolar para o lado nem ampliar a página.

**Origem:** Marina, reunião 2026-01-12-1000 `01:48`

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

### RNF-03

As telas do paciente devem usar letra grande, no tamanho mínimo aprovado pela clínica.

**Critérios de aceite**

- No celular, nenhum texto das telas do paciente é menor que o tamanho mínimo definido na resposta da PA-14.

**Origem:** Marina, reunião 2026-01-12-1000 `01:48`

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

## Regras de negócio

### RN-01

A clínica atende de segunda a sexta, das 7h às 19h, e no sábado, das 8h às 12h.

**Critérios de aceite**

- Nenhuma sessão pode ser marcada no domingo nem no sábado às 13h.
- Num dia de semana, a primeira sessão começa às 7h e a última termina até as 19h.

**Origem:** Marina, reunião 2026-01-12-1000 `00:48`

> Marina: "De segunda a sexta, das sete da manhã às sete da noite. E sábado de manhã, das oito ao meio-dia."

### RN-02

Cada sessão dura 50 minutos, seguida de 10 minutos para arrumar a sala.

**Critérios de aceite**

- Com uma sessão às 9h, o próximo horário do mesmo fisioterapeuta começa às 10h.

**Origem:** Marina, reunião 2026-01-12-1000 `00:59`

> Marina: "Cinquenta minutos. Aí sobram dez pra arrumar a sala, trocar o lençol, essas coisas."

### RN-03

A avaliação é marcada só pela recepção, e o paciente só marca sessões pelo link depois dela.

**Critérios de aceite**

- Um paciente sem avaliação registrada não consegue marcar sessão pelo link.
- O link não oferece a opção de marcar avaliação.

**Origem:** Marina, reunião 2026-01-12-1000 `02:16`

> Marina: "Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."

### RN-04

Cada paciente pode ter no máximo uma sessão por dia.

**Critérios de aceite**

- Um paciente com sessão na segunda às 8h não consegue marcar outra na mesma segunda.

**Origem:** Marina, reunião 2026-01-12-1000 `03:14`

> Marina: "Não. Uma sessão por dia por paciente, no máximo. Fisioterapia não adianta fazer duas seguidas."

### RN-05

Cancelar com menos de 24 horas de antecedência, ou não vir à sessão, conta como falta.

**Critérios de aceite**

- Uma sessão cancelada 25 horas antes não gera falta.
- Uma sessão cancelada 23 horas antes gera uma falta.
- Uma sessão a que o paciente não veio gera uma falta.

**Origem:** Marina, reunião 2026-01-12-1000 `03:23`

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

### RN-06

A cobrança da falta é resolvida pela recepção, fora do sistema.

**Critérios de aceite**

- Ao registrar uma falta, o sistema não gera cobrança.

**Origem:** Marina, reunião 2026-01-12-1000 `03:41`

> Marina: "No particular, é. No convênio, conta como sessão usada. Mas isso a recepção resolve, não precisa ficar no sistema agora."

### RN-07

O paciente de convênio só pode marcar se ainda tiver sessão autorizada.

**Critérios de aceite**

- Um paciente de convênio com 10 sessões autorizadas e 10 já feitas não consegue marcar outra pela mesma guia.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RN-08

O sistema não se integra aos sistemas dos convênios.

**Critérios de aceite**

- Os dados da guia entram só pela digitação da recepção.

**Origem:** Marina, reunião 2026-01-12-1000 `05:09`

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

### RN-09

O pagamento é feito na recepção, no cartão ou no Pix, fora do sistema.

**Critérios de aceite**

- O paciente marca uma sessão pelo link sem que nenhuma tela peça pagamento.

**Origem:** Marina, reunião 2026-01-12-1000 `06:19`

> Marina: "Pensei nisso, mas não. O pagamento continua na recepção, no cartão ou no Pix, como é hoje. Não quero mexer nisso agora."

### RN-10

O prontuário fica no outro sistema que a clínica já usa.

**Critérios de aceite**

- Nenhuma tela do sistema tem campo de prontuário.

**Origem:** Marina, reunião 2026-01-12-1000 `06:31`

> Marina: "Prontuário a gente já tem outro sistema, não precisa."

### RN-11

Cada horário de um fisioterapeuta recebe um só paciente.

**Critérios de aceite**

- Quando dois pacientes escolhem o mesmo horário ao mesmo tempo, só um fica com a sessão e o outro recebe o aviso de horário ocupado.

**Origem:** inferido, ver as perguntas em aberto.

## Glossário

- **Avaliação**: Primeira consulta do paciente, marcada pela recepção, em que a clínica vê o caso e define o fisioterapeuta.
- **Sessão**: Atendimento de fisioterapia de 50 minutos, marcado depois da avaliação.
- **Recepção**: Quem atende os pacientes e cuida das agendas na clínica. Hoje é a Joana.
- **Link**: Endereço que o paciente abre no navegador do celular para marcar e cancelar sessões.
- **Falta**: Sessão cancelada com menos de 24 horas de antecedência ou a que o paciente não veio.
- **Guia**: Documento do convênio que informa quantas sessões foram autorizadas para o paciente.
- **Sessão autorizada**: Sessão que o convênio liberou na guia.
- **Particular**: Atendimento pago pelo próprio paciente, sem convênio.
- **Bloqueio**: Período em que o fisioterapeuta não atende, como férias, curso ou médico.

## Perguntas em aberto

- **PA-01.** Depois de quantas faltas o paciente deixa de marcar pelo link, três ou quatro? Marina ficou de ver com a Joana. (sobre RF-13)
- **PA-02.** As faltas contam em que período, e como o paciente volta a poder marcar pelo link? (sobre RF-13)
- **PA-03.** Se a guia vencer, o paciente pode marcar como particular ou precisa esperar a nova guia? A recepção deve digitar também a validade da guia? (sobre RF-09, RN-07)
- **PA-04.** O fisioterapeuta pode remarcar os próprios pacientes ou só a recepção pode? Marina ficou de conversar com a equipe. (sobre RF-04, RF-11)
- **PA-05.** Quais convênios a clínica atende e quais são as regras de cada um? Marina ficou de mandar a lista. (sobre RF-09, RN-07)
- **PA-06.** O lembrete sai na véspera, quando podem faltar menos de 24 horas para a sessão. Quem responder "cancelo" nesse caso leva falta? A que horas o lembrete deve sair? (sobre RF-06, RF-08, RN-05)
- **PA-07.** No convênio, a falta conta como sessão usada. O sistema deve descontar essa sessão do saldo ou a recepção faz o ajuste? (sobre RF-10, RN-06)
- **PA-08.** A sessão marcada e ainda não feita já desconta do saldo da guia? Por exemplo, com 1 sessão autorizada restante, o paciente pode deixar 2 marcadas? (sobre RF-10, RN-07)
- **PA-09.** Quem vê quantas sessões autorizadas faltam, só a recepção ou também o paciente no link? (sobre RF-10)
- **PA-10.** Quem informa que o paciente não veio, a recepção ou o fisioterapeuta? (sobre RF-14)
- **PA-11.** Como o paciente se identifica no link? Por exemplo, com o número do celular ou com um link só dele. (sobre RF-15)
- **PA-12.** Cada horário é sempre de um só paciente ou existe atendimento em grupo, como no pilates? (sobre RN-11)
- **PA-13.** O que acontece com as sessões já marcadas quando o fisioterapeuta bloqueia aquele período? (sobre RF-11)
- **PA-14.** Qual deve ser o tamanho mínimo da letra e a menor largura de tela de celular atendida? Marina não disse números. A sugestão é letra de 18 px e tela de 360 px. (sobre RNF-02, RNF-03)
- **PA-15.** O paciente pode remarcar pelo link ou precisa cancelar e marcar de novo? (sobre RF-03, RF-05)
- **PA-16.** Quando o paciente for impedido de marcar por faltas, o link deve mostrar um aviso para ele procurar a recepção? (sobre RF-16)
- **PA-17.** A recepção vai marcar a avaliação neste sistema? Se sim, quanto tempo ela dura e ela ocupa a agenda do fisioterapeuta? (sobre RF-02, RF-12, RN-03)
- **PA-18.** A recepção deve poder cancelar e remarcar sessões no sistema, por exemplo quando o paciente ligar ou mandar mensagem? (sobre RF-17, RF-18)
