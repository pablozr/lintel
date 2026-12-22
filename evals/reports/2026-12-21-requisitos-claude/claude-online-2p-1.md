# Requisitos de Agendamento da Clínica Movimento

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Quando a recepção definir o fisioterapeuta do paciente na avaliação, o sistema deve gravar esse fisioterapeuta no cadastro do paciente.

**Critérios de aceite**

- Dado um paciente em avaliação, quando a recepção escolhe o Bruno e salva, então o cadastro do paciente mostra o Bruno como fisioterapeuta.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RF-02

Quando o paciente abrir a marcação pelo link, o sistema deve mostrar só os horários livres do fisioterapeuta definido para ele.

**Critérios de aceite**

- Dado um paciente do Bruno, quando ele abre a marcação, então aparecem só horários livres da agenda do Bruno.
- Dado um paciente do Bruno, quando ele usa o link, então não existe opção de trocar de fisioterapeuta.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RF-03

Quando o paciente escolher um horário livre pelo link, o sistema deve marcar a sessão nesse horário.

**Critérios de aceite**

- Dado um horário livre na terça às 9h, quando o paciente escolhe esse horário, então a sessão aparece na agenda do fisioterapeuta na terça às 9h.

**Origem:** Você, reunião 2026-01-12-1000 `01:33`

> Você: "Então o que eu sugiro é um link. A pessoa clica no link, abre no navegador do celular e marca. Sem instalar nada."

### RF-04

Quando o paciente cancelar uma sessão pelo link, o sistema deve deixar o horário livre para outra pessoa.

**Critérios de aceite**

- Dada uma sessão marcada na terça às 9h, quando o paciente cancela pelo link, então o horário de terça às 9h aparece como livre sem nenhuma ação da recepção.

**Origem:** Marina, reunião 2026-01-12-1000 `03:56`

> Marina: "Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar."

### RF-05

Quando chegar o dia anterior a uma sessão marcada, o sistema deve enviar um lembrete ao paciente pelo WhatsApp.

**Critérios de aceite**

- Dada uma sessão marcada para quarta, quando chega a terça, então o paciente recebe uma mensagem no WhatsApp com a data e a hora da sessão, sem ação da recepção.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-06

Quando o paciente responder ao lembrete que confirma, o sistema deve registrar a sessão como confirmada.

**Critérios de aceite**

- Dado um lembrete enviado, quando o paciente responde "confirmo" no WhatsApp, então a sessão aparece como confirmada na agenda.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-07

Quando o paciente responder ao lembrete que cancela, o sistema deve cancelar a sessão.

**Critérios de aceite**

- Dado um lembrete enviado, quando o paciente responde "cancelo" no WhatsApp, então a sessão aparece como cancelada e o horário volta a ficar livre.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-08

Quando a recepção digitar a guia do convênio, o sistema deve gravar o número de sessões autorizadas para o paciente.

**Critérios de aceite**

- Dada uma guia de 10 sessões, quando a recepção digita e salva a guia, então o paciente fica com 10 sessões autorizadas.
- O cadastro da guia funciona sem conexão com o sistema do convênio.

**Origem:** Marina, reunião 2026-01-12-1000 `05:09`

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

### RF-09

O sistema deve mostrar quantas sessões autorizadas ainda faltam para o paciente de convênio.

**Critérios de aceite**

- Dada uma guia de 10 sessões com 4 já usadas, quando o saldo é consultado, então o sistema mostra 6 sessões.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RF-10

Quando o fisioterapeuta bloquear horários da própria agenda, o sistema deve retirar esses horários da marcação.

**Critérios de aceite**

- Dada a agenda livre da Carla na sexta, quando a Carla bloqueia a sexta inteira, então nenhum horário de sexta aparece para os pacientes dela.
- O fisioterapeuta faz o bloqueio com o próprio acesso, sem passar pela recepção.

**Origem:** Marina, reunião 2026-01-12-1000 `05:40`

> Marina: "O próprio fisioterapeuta tem que poder bloquear os horários dele. Férias, curso, médico, o que for."

### RF-11

O sistema deve mostrar à recepção a agenda dos quatro fisioterapeutas no mesmo dia, numa tela só.

**Critérios de aceite**

- Dado um dia com sessões dos quatro fisioterapeutas, quando a recepção abre a agenda desse dia, então as quatro agendas aparecem juntas, sem trocar de tela.

**Origem:** Marina, reunião 2026-01-12-1000 `06:03`

> Marina: "Ah, e a Joana precisa ver a agenda dos quatro no mesmo dia, numa tela só. Hoje ela tem quatro cadernos abertos."

### RF-12

Quando o paciente abrir o link, o sistema deve identificar o paciente antes de mostrar as sessões dele.

**Critérios de aceite**

- Dada uma pessoa não identificada, quando ela abre o link, então nenhum dado de paciente aparece.

**Origem:** inferido, ver as perguntas em aberto.

### RF-13

Quando a recepção escolher um paciente e um horário livre, o sistema deve marcar a sessão para esse paciente.

**Critérios de aceite**

- Dado um paciente que ligou para a clínica, quando a recepção marca quinta às 10h, então a sessão aparece na agenda e o horário deixa de ser oferecido no link.

**Origem:** inferido, ver as perguntas em aberto.

### RF-14

Quando a recepção informar que o paciente não veio, o sistema deve registrar uma falta para o paciente.

**Critérios de aceite**

- Dado um paciente com 1 falta, quando a recepção informa que ele não veio à sessão, então o paciente fica com 2 faltas.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O link deve abrir no navegador do celular, sem instalar aplicativo.

**Critérios de aceite**

- Num celular Android e num iPhone, o paciente abre o link e marca uma sessão sem instalar nada.

**Origem:** Marina, reunião 2026-01-12-1000 `01:43`

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

### RNF-02

As telas do paciente devem funcionar no celular.

**Critérios de aceite**

- Numa tela de 360 px de largura (medida proposta, a confirmar na PA-14), o paciente marca e cancela uma sessão sem rolar para o lado nem dar zoom.

**Origem:** Marina, reunião 2026-01-12-1000 `01:48`

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

### RNF-03

As telas do paciente devem ter letra grande.

**Critérios de aceite**

- Nenhum texto das telas do paciente tem menos de 18 px (medida proposta, a confirmar na PA-14).

**Origem:** Marina, reunião 2026-01-12-1000 `01:48`

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

## Regras de negócio

### RN-01

A avaliação é marcada só pela recepção, e o paciente só marca sessões pelo link depois dela.

**Critérios de aceite**

- Dado um paciente sem avaliação feita, quando ele tenta marcar uma sessão pelo link, então o sistema recusa e orienta a falar com a recepção.
- O link não oferece a marcação de avaliação.

**Origem:** Marina, reunião 2026-01-12-1000 `02:16`

> Marina: "Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."

### RN-02

Cada paciente pode ter no máximo uma sessão por dia.

**Critérios de aceite**

- Dado um paciente com sessão na terça às 9h, quando ele tenta marcar outra na mesma terça, então o sistema recusa.

**Origem:** Marina, reunião 2026-01-12-1000 `03:14`

> Marina: "Não. Uma sessão por dia por paciente, no máximo. Fisioterapia não adianta fazer duas seguidas."

### RN-03

As sessões acontecem de segunda a sexta, das 7h às 19h, e no sábado, das 8h às 12h.

**Critérios de aceite**

- Nenhum horário oferecido começa antes ou termina depois do funcionamento do dia.
- Nenhum horário é oferecido no domingo.

**Origem:** Marina, reunião 2026-01-12-1000 `00:48`

> Marina: "De segunda a sexta, das sete da manhã às sete da noite. E sábado de manhã, das oito ao meio-dia."

### RN-04

Cada sessão dura 50 minutos, seguidos de 10 minutos para arrumar a sala.

**Critérios de aceite**

- Dada uma sessão às 8h, então ela termina às 8h50 e a próxima do mesmo fisioterapeuta começa às 9h ou depois.

**Origem:** Marina, reunião 2026-01-12-1000 `00:59`

> Marina: "Cinquenta minutos. Aí sobram dez pra arrumar a sala, trocar o lençol, essas coisas."

### RN-05

Cancelar com menos de 24 horas de antecedência, ou não vir à sessão, conta como falta.

**Critérios de aceite**

- Dada uma sessão na quarta às 10h, quando o paciente cancela na terça às 9h59, então não conta falta.
- Dada uma sessão na quarta às 10h, quando o paciente cancela na terça às 10h01, então conta uma falta.
- Dada uma sessão marcada, quando o paciente não vem, então conta uma falta.

**Origem:** Marina, reunião 2026-01-12-1000 `03:23`

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

### RN-06

O paciente que atingir o limite de faltas não marca mais pelo link, só pela recepção.

**Critérios de aceite**

- Dado um paciente que atingiu o limite de faltas, quando ele tenta marcar pelo link, então o sistema recusa e orienta a falar com a recepção.

**Origem:** Marina, reunião 2026-01-12-1000 `04:08`

> Marina: "Ai, isso é um problema. Tem paciente que falta toda semana. Eu queria que depois de umas... sei lá, três faltas? Quatro? Ela não pudesse mais marcar pelo link, só pela recepção."

### RN-07

O paciente de convênio só pode marcar se ainda tiver sessão autorizada.

**Critérios de aceite**

- Dado um paciente de convênio com 0 sessões autorizadas restantes, quando ele tenta marcar, então o sistema recusa.
- Dado um paciente de convênio com 1 sessão autorizada restante, quando ele tenta marcar, então o sistema aceita.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RN-08

A cobrança da falta fica com a recepção, fora do sistema.

**Critérios de aceite**

- Quando uma falta é registrada, o sistema não gera cobrança.

**Origem:** Marina, reunião 2026-01-12-1000 `03:41`

> Marina: "No particular, é. No convênio, conta como sessão usada. Mas isso a recepção resolve, não precisa ficar no sistema agora."

### RN-09

O pagamento é feito na recepção, no cartão ou no Pix, fora do link.

**Critérios de aceite**

- O paciente marca uma sessão pelo link sem passar por nenhuma tela de pagamento.

**Origem:** Marina, reunião 2026-01-12-1000 `06:19`

> Marina: "Pensei nisso, mas não. O pagamento continua na recepção, no cartão ou no Pix, como é hoje. Não quero mexer nisso agora."

### RN-10

O prontuário fica no outro sistema que a clínica já usa.

**Critérios de aceite**

- Nenhuma tela do sistema tem campo de prontuário.

**Origem:** Marina, reunião 2026-01-12-1000 `06:31`

> Marina: "Prontuário a gente já tem outro sistema, não precisa."

### RN-11

Cada horário de um fisioterapeuta recebe um paciente só.

**Critérios de aceite**

- Dados dois pacientes que escolhem o mesmo horário do mesmo fisioterapeuta, então só o primeiro consegue marcar e o segundo é avisado de que o horário foi ocupado.

**Origem:** inferido, ver as perguntas em aberto.

## Glossário

- **Avaliação**: Primeira consulta do paciente, marcada pela recepção. Nela a clínica vê o caso e a recepção define o fisioterapeuta.
- **Sessão**: Atendimento de 50 minutos com o fisioterapeuta, marcado depois da avaliação.
- **Recepção**: Quem atende os pacientes e cuida das agendas na clínica. Hoje é a Joana.
- **Link**: Endereço que o paciente abre no navegador do celular para marcar e cancelar sessões.
- **Falta**: Sessão a que o paciente não veio ou que cancelou com menos de 24 horas de antecedência.
- **Convênio**: Plano que autoriza e cobre um número de sessões do paciente.
- **Guia**: Documento do convênio que traz o número de sessões autorizadas.
- **Particular**: Atendimento pago pelo próprio paciente, sem convênio.
- **Bloqueio**: Horário que o fisioterapeuta retira da própria agenda, por férias, curso, médico ou outro motivo.

## Perguntas em aberto

- **PA-01.** Quantas faltas impedem o paciente de marcar pelo link, três ou quatro? Elas são contadas em que período, e quem libera o paciente depois? (sobre RN-06)
- **PA-02.** Quando a guia vence, o paciente pode marcar como particular ou espera a nova guia? Quem decide em cada caso? (sobre RN-07)
- **PA-03.** O fisioterapeuta pode remarcar os pacientes dele ou só a recepção remarca? (sobre RF-10, RF-13)
- **PA-04.** Quais convênios a clínica atende e quais são as regras de cada um? (sobre RF-08, RN-07)
- **PA-05.** O lembrete sai no dia anterior, quando podem faltar menos de 24 horas para a sessão. Quem responde "cancelo" nesse caso leva falta? A que horas o lembrete deve sair? (sobre RF-05, RF-07, RN-05)
- **PA-06.** Se o paciente não responder ao lembrete, a sessão continua marcada? (sobre RF-05, RF-06)
- **PA-07.** A sessão da guia é descontada quando o paciente marca ou quando ele é atendido? Se a falta conta como sessão usada no convênio, o sistema desconta sozinho ou a recepção ajusta? (sobre RF-09, RN-07, RN-08)
- **PA-08.** Quem deve ver quantas sessões faltam, o paciente no link, a recepção ou os dois? (sobre RF-09)
- **PA-09.** Se o fisioterapeuta bloquear um horário que já tem paciente marcado, o que acontece com essa sessão e quem avisa o paciente? (sobre RF-10)
- **PA-10.** Como o paciente se identifica no link? Cada um recebe um link próprio ou informa o telefone e um código? (sobre RF-12)
- **PA-11.** A recepção também vai marcar sessões neste sistema, para quem liga ou não usa o link? As avaliações entram na mesma agenda? (sobre RF-13, RN-01)
- **PA-12.** Quem informa no sistema que o paciente não veio, a recepção ou o fisioterapeuta? (sobre RF-14, RN-05)
- **PA-13.** Cada horário é de um paciente só, ou há atendimento em grupo, como no pilates? (sobre RN-11)
- **PA-14.** Letra de no mínimo 18 px e tela de 360 px de largura são medidas propostas por nós. Vocês aprovam depois de ver o protótipo no celular? (sobre RNF-02, RNF-03)
- **PA-15.** O paciente pode remarcar a sessão pelo link ou precisa cancelar e marcar de novo? (sobre RF-03, RF-04)
