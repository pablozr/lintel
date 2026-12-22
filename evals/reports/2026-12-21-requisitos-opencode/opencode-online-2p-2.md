# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

O sistema deve abrir o agendamento pelo link no navegador do celular, sem instalar aplicativo.

**Critérios de aceite**

- Ao abrir o link no navegador de um celular, o sistema exibe a tela de agendamento sem pedir instalação de aplicativo.

**Origem:** Marina, reunião 2026-01-12-1000 `01:43`

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

### RF-02

Quando o paciente escolher um horário livre na agenda do fisioterapeuta definido pela recepção, o sistema deve registrar a sessão.

**Critérios de aceite**

- A sessão escolhida é gravada na agenda do fisioterapeuta definido e o horário deixa de aparecer como livre.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RF-03

Quando o paciente cancelar uma sessão pelo link, o sistema deve liberar o horário para outro paciente.

**Critérios de aceite**

- Após o cancelamento pelo link, o horário aparece como livre na agenda e pode ser marcado por outro paciente.

**Origem:** Marina, reunião 2026-01-12-1000 `03:56`

> Marina: "Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar."

### RF-04

O sistema deve enviar ao paciente um lembrete pelo WhatsApp no dia anterior à sessão.

**Critérios de aceite**

- Para uma sessão marcada para o dia seguinte, o paciente recebe um lembrete pelo WhatsApp no dia anterior.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-05

Quando o paciente responder ao lembrete pelo WhatsApp com "confirmo" ou "cancelo", o sistema deve registrar a resposta.

**Critérios de aceite**

- Ao responder "confirmo", a sessão permanece confirmada.
- Ao responder "cancelo", o sistema registra o cancelamento da sessão.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-06

O sistema deve mostrar quantas sessões autorizadas ainda restam para o paciente de convênio.

**Critérios de aceite**

- Para uma guia com 10 sessões autorizadas e 3 sessões usadas, o sistema mostra 7 sessões restantes.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RF-07

O sistema deve permitir que a recepção digite a guia do convênio com o número de sessões autorizadas.

**Critérios de aceite**

- A recepção cadastra uma guia com número de sessões e o sistema associa a guia ao paciente, sem integração com o sistema do convênio.

**Origem:** Marina, reunião 2026-01-12-1000 `05:09`

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

### RF-08

O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda.

**Critérios de aceite**

- Um horário bloqueado pelo fisioterapeuta não aparece como livre para agendamento pelo link.

**Origem:** Marina, reunião 2026-01-12-1000 `05:40`

> Marina: "O próprio fisioterapeuta tem que poder bloquear os horários dele. Férias, curso, médico, o que for."

### RF-09

O sistema deve exibir numa única tela as agendas dos quatro fisioterapeutas para a recepção.

**Critérios de aceite**

- A recepção abre uma tela e vê as agendas dos quatro fisioterapeutas no mesmo dia.

**Origem:** Marina, reunião 2026-01-12-1000 `06:03`

> Marina: "Ah, e a Joana precisa ver a agenda dos quatro no mesmo dia, numa tela só. Hoje ela tem quatro cadernos abertos."

## Requisitos não funcionais

### RNF-01

O sistema deve exibir as telas do link em celulares com 360 px de largura, sem rolagem horizontal.

**Critérios de aceite**

- Com 360 px de largura, todas as telas do link cabem na área visível sem rolagem horizontal.

**Origem:** inferido, ver as perguntas em aberto.

### RNF-02

O sistema deve exibir os textos das telas do link com tamanho de letra de pelo menos 18 px.

**Critérios de aceite**

- Todas as telas do link exibem textos com tamanho de fonte maior ou igual a 18 px.

**Origem:** inferido, ver as perguntas em aberto.

## Regras de negócio

### RN-01

A avaliação é feita pela recepção, e o paciente só marca sessões depois que ela for registrada.

**Critérios de aceite**

- O link não oferece agendamento de avaliação; depois que a recepção registra a avaliação, o paciente consegue marcar sessões.

**Origem:** Marina, reunião 2026-01-12-1000 `02:16`

> Marina: "Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."

### RN-02

A recepção define o fisioterapeuta do paciente na avaliação.

**Critérios de aceite**

- Após a avaliação, o paciente fica vinculado ao fisioterapeuta escolhido pela recepção.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RN-03

O paciente só pode marcar horário na agenda do fisioterapeuta definido pela recepção.

**Critérios de aceite**

- O link mostra ao paciente apenas horários livres do fisioterapeuta definido para ele.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RN-04

O paciente pode ter no máximo uma sessão por dia.

**Critérios de aceite**

- Ao tentar marcar uma segunda sessão no mesmo dia, o sistema recusa o agendamento.

**Origem:** Marina, reunião 2026-01-12-1000 `03:14`

> Marina: "Não. Uma sessão por dia por paciente, no máximo. Fisioterapia não adianta fazer duas seguidas."

### RN-05

Cancelamento com pelo menos 24 horas de antecedência não gera falta; cancelamento com menos de 24 horas ou ausência conta como falta.

**Critérios de aceite**

- Um cancelamento com 24 horas ou mais de antecedência não é contado como falta.
- Um cancelamento com menos de 24 horas ou uma ausência é contado como falta.

**Origem:** Marina, reunião 2026-01-12-1000 `03:23`

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

### RN-06

A cobrança da falta fica com a recepção e não é feita pelo sistema.

**Critérios de aceite**

- O sistema registra a falta, mas não calcula valor nem processa cobrança.

**Origem:** Marina, reunião 2026-01-12-1000 `03:41`

> Marina: "No particular, é. No convênio, conta como sessão usada. Mas isso a recepção resolve, não precisa ficar no sistema agora."

### RN-07

O paciente de convênio só pode marcar sessão se ainda houver sessão autorizada na guia.

**Critérios de aceite**

- Um paciente de convênio com zero sessões autorizadas restantes não consegue marcar sessão pelo link.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RN-08

Depois de atingir o limite de faltas, o paciente só pode marcar sessões pela recepção, não pelo link.

**Critérios de aceite**

- Um paciente que atingiu o limite de faltas não conclui o agendamento pelo link.

**Origem:** Marina, reunião 2026-01-12-1000 `04:08`

> Marina: "Ai, isso é um problema. Tem paciente que falta toda semana. Eu queria que depois de umas... sei lá, três faltas? Quatro? Ela não pudesse mais marcar pelo link, só pela recepção."

### RN-09

O pagamento das sessões continua na recepção, no cartão ou no Pix, e não é feito pelo link.

**Critérios de aceite**

- O link não oferece pagamento; a recepção registra o pagamento no cartão ou no Pix.

**Origem:** Marina, reunião 2026-01-12-1000 `06:19`

> Marina: "Pensei nisso, mas não. O pagamento continua na recepção, no cartão ou no Pix, como é hoje. Não quero mexer nisso agora."

### RN-10

O prontuário do paciente continua no sistema que a clínica já usa e não fica no novo sistema.

**Critérios de aceite**

- O novo sistema não armazena prontuário nem ficha clínica do paciente.

**Origem:** Marina, reunião 2026-01-12-1000 `06:31`

> Marina: "Prontuário a gente já tem outro sistema, não precisa."

### RN-11

O atendimento funciona de segunda a sexta das 7h às 19h e no sábado das 8h ao meio-dia.

**Critérios de aceite**

- O sistema oferece horários somente de segunda a sexta entre 7h e 19h e no sábado entre 8h e 12h.

**Origem:** Marina, reunião 2026-01-12-1000 `00:48`

> Marina: "De segunda a sexta, das sete da manhã às sete da noite. E sábado de manhã, das oito ao meio-dia."

### RN-12

Cada sessão dura 50 minutos, com 10 minutos de intervalo para arrumar a sala.

**Critérios de aceite**

- Os horários de início das sessões são espaçados em 60 minutos.

**Origem:** Marina, reunião 2026-01-12-1000 `00:59`

> Marina: "Cinquenta minutos. Aí sobram dez pra arrumar a sala, trocar o lençol, essas coisas."

### RN-13

Cada fisioterapeuta tem a própria agenda.

**Critérios de aceite**

- Um horário ocupado na agenda de um fisioterapeuta não impede o mesmo horário na agenda de outro.

**Origem:** Marina, reunião 2026-01-12-1000 `00:39`

> Marina: "Somos quatro. Eu e mais três. Cada um tem a sua agenda."

### RN-14

No convênio, a falta conta como sessão usada, e a recepção resolve esse abatimento.

**Critérios de aceite**

- Uma falta de paciente de convênio é tratada pela recepção como sessão usada, sem cobrança calculada pelo sistema.

**Origem:** Marina, reunião 2026-01-12-1000 `03:41`

> Marina: "No particular, é. No convênio, conta como sessão usada. Mas isso a recepção resolve, não precisa ficar no sistema agora."

## Glossário

- **Sessão**: Atendimento de fisioterapia com duração de 50 minutos, com mais 10 minutos para arrumar a sala.
- **Avaliação**: Primeira consulta feita pela recepção, em que se define o fisioterapeuta do paciente; não é marcada pelo link.
- **Guia**: Autorização do convênio com um número de sessões, digitada pela recepção no sistema.
- **Falta**: Cancelamento com menos de 24 horas de antecedência ou ausência do paciente à sessão.
- **Bloqueio de agenda**: Horário marcado pelo fisioterapeuta como indisponível por férias, curso, médico ou outro motivo.
- **Link**: Endereço que abre o agendamento no navegador do celular sem instalar aplicativo.

## Perguntas em aberto

- **PA-01.** Qual é o número de faltas que bloqueia o agendamento pelo link? (sobre RN-08)
- **PA-02.** O paciente com guia vencida pode marcar sessão como particular pelo link? (sobre RN-07)
- **PA-03.** O fisioterapeuta pode remarcar pacientes na própria agenda ou a remarcação fica somente com a recepção? (sobre RF-08)
- **PA-04.** A partir de qual largura mínima de tela de celular o link deve funcionar sem rolagem horizontal? (sobre RNF-01)
- **PA-05.** Qual é o tamanho mínimo de letra que o link deve usar? (sobre RNF-02)
- **PA-06.** Quais convênios a clínica atende e quais regras cada convênio usa para autorizar sessões? (sobre RN-07, RF-07)
- **PA-07.** Como o sistema deve registrar as faltas, inclusive a ausência do paciente, para contar o limite que bloqueia o agendamento pelo link? (sobre RN-08, RN-05)
- **PA-08.** O que desconta uma sessão autorizada da guia (sessão marcada, sessão realizada ou lançamento da recepção) e como as faltas de convênio entram nesse saldo? (sobre RF-06, RN-07, RN-14)
- **PA-09.** Quando o paciente responde "cancelo" ao lembrete pelo WhatsApp, o horário deve voltar a ficar livre para outro paciente? (sobre RF-05)
