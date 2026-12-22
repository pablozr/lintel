# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

O sistema deve permitir que o paciente agende uma sessão por um link aberto no navegador do celular, sem instalar aplicativo.

**Critérios de aceite**

- Dado que o paciente recebeu o link, quando o abre no navegador do celular, então a tela de agendamento abre sem pedir instalação de aplicativo.

**Origem:** Marina, reunião 2026-01-12-1000 `01:43`

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

### RF-02

O sistema deve manter uma agenda separada para cada um dos quatro fisioterapeutas.

**Critérios de aceite**

- Um agendamento feito na agenda de um fisioterapeuta não ocupa o mesmo horário nas agendas dos outros três.

**Origem:** Marina, reunião 2026-01-12-1000 `00:39`

> Marina: "Somos quatro. Eu e mais três. Cada um tem a sua agenda."

### RF-03

O sistema deve permitir que o paciente marque sessões pelo link somente depois que a recepção registrar a avaliação.

**Critérios de aceite**

- Dado um paciente sem avaliação registrada, quando ele abre o link, então o sistema não oferece horários para marcar; com a avaliação registrada, os horários ficam disponíveis.

**Origem:** Marina, reunião 2026-01-12-1000 `02:16`

> Marina: "Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."

### RF-04

Quando a recepção registrar a avaliação, o sistema deve permitir que ela defina o fisioterapeuta do paciente.

**Critérios de aceite**

- Dado um paciente em avaliação, quando a recepção salva a avaliação com um fisioterapeuta, então esse fisioterapeuta fica vinculado ao paciente.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RF-05

O sistema deve mostrar ao paciente, no link, somente os horários livres da agenda do fisioterapeuta definido pela recepção.

**Critérios de aceite**

- Dado um paciente vinculado à Carla, quando ele abre o link, então só aparecem horários livres da agenda da Carla, e nenhum horário do Bruno ou dos demais fisioterapeutas.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RF-06

O sistema deve permitir que o paciente cancele uma sessão pelo link.

**Critérios de aceite**

- Dado uma sessão marcada, quando o paciente a cancela pelo link, então a sessão passa a constar como cancelada.

**Origem:** Marina, reunião 2026-01-12-1000 `03:56`

> Marina: "Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar."

### RF-07

Quando o paciente cancelar uma sessão, o sistema deve liberar o horário para outro paciente.

**Critérios de aceite**

- Dado que o paciente cancelou uma sessão pelo link ou respondeu "cancelo" ao lembrete no WhatsApp, quando outro paciente consulta a agenda daquele fisioterapeuta, então o horário aparece como livre.

**Origem:** Marina, reunião 2026-01-12-1000 `03:56`

> Marina: "Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar."

### RF-08

O sistema deve enviar lembrete automático pelo WhatsApp ao paciente no dia anterior à sessão.

**Critérios de aceite**

- Dado uma sessão marcada para amanhã, quando chega o dia anterior, então o paciente recebe o lembrete pelo WhatsApp.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-09

O sistema deve permitir que o paciente responda ao lembrete pelo WhatsApp confirmando ou cancelando a sessão.

**Critérios de aceite**

- Dado um lembrete recebido, quando o paciente responde "confirmo", então a sessão fica confirmada; quando responde "cancelo", então a sessão fica cancelada.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-10

O sistema deve permitir que o paciente de convênio marque uma sessão somente enquanto houver sessão autorizada na guia.

**Critérios de aceite**

- Dado um paciente de convênio sem sessões autorizadas restantes, quando ele abre o link, então o sistema não permite marcar sessão; com pelo menos uma sessão restante, o agendamento é permitido.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RF-11

O sistema deve mostrar quantas sessões autorizadas ainda faltam na guia do paciente de convênio.

**Critérios de aceite**

- Dado um paciente com guia de 10 sessões e 3 já usadas, então o sistema mostra 7 sessões restantes.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RF-12

O sistema deve permitir que a recepção digite a guia do convênio e o número de sessões autorizadas do paciente.

**Critérios de aceite**

- Quando a recepção digita uma guia com 10 sessões autorizadas, então o sistema grava a guia e passa a controlar o saldo de 10 sessões, sem integração com o sistema do convênio.

**Origem:** Marina, reunião 2026-01-12-1000 `05:09`

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

### RF-13

O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda.

**Critérios de aceite**

- Dado o fisioterapeuta acessando a própria agenda, quando ele bloqueia um horário por férias ou curso, então o horário fica marcado como bloqueado e não aparece como livre no link.

**Origem:** Marina, reunião 2026-01-12-1000 `05:40`

> Marina: "O próprio fisioterapeuta tem que poder bloquear os horários dele. Férias, curso, médico, o que for."

### RF-14

O sistema deve mostrar à recepção, em uma única tela, a agenda dos quatro fisioterapeutas para o mesmo dia.

**Critérios de aceite**

- Quando a recepção escolhe um dia, então a tela mostra as agendas dos quatro fisioterapeutas daquele dia na mesma tela.

**Origem:** Marina, reunião 2026-01-12-1000 `06:03`

> Marina: "Ah, e a Joana precisa ver a agenda dos quatro no mesmo dia, numa tela só. Hoje ela tem quatro cadernos abertos."

## Requisitos não funcionais

### RNF-01

O sistema deve exibir o link de agendamento adaptado à tela do celular.

**Critérios de aceite**

- Dado o link aberto no navegador de um celular, quando o paciente percorre a tela de agendamento, então o conteúdo se ajusta à largura da tela sem rolagem horizontal.

**Origem:** Marina, reunião 2026-01-12-1000 `01:48`

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

### RNF-02

O sistema deve exibir o texto do link de agendamento em letra grande.

**Critérios de aceite**

- Com o zoom do navegador em 100% no celular, o paciente lê o texto das telas do link sem precisar ampliar.

**Origem:** Marina, reunião 2026-01-12-1000 `01:48`

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

## Regras de negócio

### RN-01

A clínica atende de segunda a sexta, das 7h às 19h, e sábado das 8h às 12h.

**Critérios de aceite**

- O link não oferece horários aos domingos, antes das 7h ou depois das 19h de segunda a sexta, nem depois das 12h no sábado.

**Origem:** Marina, reunião 2026-01-12-1000 `00:48`

> Marina: "De segunda a sexta, das sete da manhã às sete da noite. E sábado de manhã, das oito ao meio-dia."

### RN-02

Cada sessão dura 50 minutos, com 10 minutos de intervalo para arrumar a sala antes da próxima sessão.

**Critérios de aceite**

- Uma sessão que começa às 7h termina às 7h50, e o próximo horário livre na mesma agenda começa às 8h.

**Origem:** Marina, reunião 2026-01-12-1000 `00:59`

> Marina: "Cinquenta minutos. Aí sobram dez pra arrumar a sala, trocar o lençol, essas coisas."

### RN-03

O paciente pode marcar no máximo uma sessão por dia.

**Critérios de aceite**

- Depois de marcar uma sessão para um dia, o paciente não consegue marcar uma segunda sessão no mesmo dia pelo link.

**Origem:** Marina, reunião 2026-01-12-1000 `03:14`

> Marina: "Não. Uma sessão por dia por paciente, no máximo. Fisioterapia não adianta fazer duas seguidas."

### RN-04

O cancelamento com 24 horas ou mais de antecedência não gera cobrança; com menos de 24 horas ou em caso de ausência, conta como falta.

**Critérios de aceite**

- Um cancelamento feito com 24 horas ou mais de antecedência não conta como falta; um cancelamento com menos de 24 horas ou uma ausência conta como falta.

**Origem:** Marina, reunião 2026-01-12-1000 `03:23`

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

### RN-05

O pagamento continua sendo feito na recepção, no cartão ou no Pix, e não pelo link.

**Critérios de aceite**

- O link de agendamento não cobra nem recebe pagamento; o pagamento é feito na recepção, no cartão ou no Pix.

**Origem:** Marina, reunião 2026-01-12-1000 `06:19`

> Marina: "Pensei nisso, mas não. O pagamento continua na recepção, no cartão ou no Pix, como é hoje. Não quero mexer nisso agora."

### RN-06

O sistema não mantém prontuário, porque a clínica já usa outro sistema para isso.

**Critérios de aceite**

- O sistema não oferece tela nem campo de prontuário.

**Origem:** Marina, reunião 2026-01-12-1000 `06:31`

> Marina: "Prontuário a gente já tem outro sistema, não precisa."

## Glossário

- **Avaliação**: Primeira consulta feita pela recepção, em que se define o fisioterapeuta do paciente; só depois o paciente pode marcar sessões pelo link.
- **Guia**: Autorização do convênio com o número de sessões permitidas, digitada pela recepção no sistema.
- **Sessão**: Atendimento de fisioterapia de 50 minutos, com 10 minutos de intervalo para arrumar a sala.
- **Falta**: Cancelamento com menos de 24 horas de antecedência ou ausência do paciente à sessão.
- **Link**: Endereço aberto no navegador do celular pelo qual o paciente marca ou cancela sessões, sem instalar aplicativo.

## Perguntas em aberto

- **PA-01.** Quantas faltas fazem o paciente deixar de marcar pelo link e passar a marcar somente pela recepção? (sobre RN-04)
- **PA-02.** Quando a guia do convênio vence e o paciente quer continuar, ele pode marcar sessões como particular? (sobre RF-10, RF-12)
- **PA-03.** O fisioterapeuta pode remarcar pacientes ou alterar outros itens da agenda, ou isso fica somente com a recepção? (sobre RF-13)
- **PA-04.** Como o paciente é identificado ao abrir o link para o sistema mostrar a agenda do fisioterapeuta definido pela recepção? (sobre RF-05)
- **PA-05.** Quais convênios a clínica atende e quais regras específicas cada um tem? (sobre RF-10, RF-12)
- **PA-06.** Para quem e em qual tela o saldo de sessões autorizadas da guia deve ser mostrado: ao paciente no link, à recepção ou a ambos? (sobre RF-11)
- **PA-07.** Ao cancelar com menos de 24 horas de antecedência, o sistema deve registrar a falta automaticamente ou esse registro fica com a recepção? (sobre RN-04)
- **PA-08.** Qual largura mínima de tela de celular e qual tamanho mínimo de letra o link de agendamento deve atender? (sobre RNF-01, RNF-02)
