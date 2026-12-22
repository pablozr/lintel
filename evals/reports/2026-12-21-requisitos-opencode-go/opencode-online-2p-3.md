# Requisitos de Clínica Movimento

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Quando o paciente abrir o link de agendamento, o sistema deve carregar a página no navegador do celular sem exigir instalação de aplicativo.

**Critérios de aceite**

- Dado um celular com navegador, quando o paciente abrir o link, então a página de agendamento carrega sem pedir a instalação de aplicativo.

**Origem:** Marina, reunião 2026-01-12-1000 `01:43`

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

### RF-02

Enquanto o paciente não tiver avaliação registrada pela recepção, o sistema deve impedir que ele marque sessões pelo link.

**Critérios de aceite**

- Um paciente sem avaliação registrada que abrir o link não consegue concluir um agendamento.
- Após a recepção registrar a avaliação do paciente, ele consegue agendar sessões pelo link.

**Origem:** Marina, reunião 2026-01-12-1000 `02:16`

> Marina: "Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."

### RF-03

Quando o paciente acessar o link de agendamento, o sistema deve exibir somente os horários livres da agenda do fisioterapeuta definido pela recepção para ele.

**Critérios de aceite**

- Dado um paciente vinculado à fisioterapeuta Carla, quando ele abrir o link, então só aparecem horários livres da agenda da Carla e não há opção de escolher outro fisioterapeuta.

**Origem:** Marina, reunião 2026-01-12-1000 `02:39`

> Marina: "Porque cada fisioterapeuta tem a sua especialidade. A Carla é de pilates, o Bruno é de ortopedia. Se a pessoa com problema no joelho escolher a Carla só porque tinha horário, dá problema."

### RF-04

Quando o paciente escolher um horário livre e confirmar, o sistema deve registrar a sessão na agenda do fisioterapeuta.

**Critérios de aceite**

- Dado um horário livre exibido no link, quando o paciente confirmar a escolha, então a sessão aparece na agenda do fisioterapeuta e o horário deixa de ficar livre.

**Origem:** Marina, reunião 2026-01-12-1000 `02:39`

> Marina: "Porque cada fisioterapeuta tem a sua especialidade. A Carla é de pilates, o Bruno é de ortopedia. Se a pessoa com problema no joelho escolher a Carla só porque tinha horário, dá problema."

### RF-05

Quando o paciente cancelar uma sessão, o sistema deve liberar o horário para outros pacientes.

**Critérios de aceite**

- Após o paciente cancelar uma sessão pelo link ou responder "cancelo" ao lembrete do WhatsApp, o horário passa a aparecer como livre na agenda do fisioterapeuta.

**Origem:** Marina, reunião 2026-01-12-1000 `03:56`

> Marina: "Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar."

### RF-06

O sistema deve enviar lembrete automático pelo WhatsApp no dia anterior à sessão agendada.

**Critérios de aceite**

- Para uma sessão agendada para o dia seguinte, o paciente recebe pelo WhatsApp um lembrete no dia anterior.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-07

Quando o paciente responder ao lembrete do WhatsApp com confirmação ou cancelamento, o sistema deve registrar a resposta na sessão.

**Critérios de aceite**

- Quando o paciente responder "confirmo" ao lembrete, a sessão fica marcada como confirmada.
- Quando o paciente responder "cancelo" ao lembrete, a sessão é cancelada e o horário é liberado.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-08

Enquanto o paciente de convênio não tiver sessão autorizada disponível, o sistema deve impedir que ele marque sessão pelo link.

**Critérios de aceite**

- Um paciente de convênio com zero sessões autorizadas não consegue agendar pelo link.
- Um paciente de convênio com uma ou mais sessões autorizadas consegue agendar pelo link.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RF-09

O sistema deve mostrar ao paciente de convênio quantas sessões autorizadas ainda faltam.

**Critérios de aceite**

- Para um paciente com guia de 10 sessões e 3 sessões usadas, a tela exibe 7 sessões restantes.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RF-10

O sistema deve permitir que a recepção digite a guia do convênio e o número de sessões autorizadas.

**Critérios de aceite**

- A recepção cadastra uma guia com número e quantidade de sessões autorizadas, e o paciente passa a ter esse saldo.

**Origem:** Marina, reunião 2026-01-12-1000 `05:09`

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

### RF-11

Quando o fisioterapeuta bloquear um horário da própria agenda, o sistema deve torná-lo indisponível para agendamento pelo link.

**Critérios de aceite**

- Após o fisioterapeuta bloquear um horário da própria agenda, esse horário deixa de aparecer como livre para os pacientes no link.

**Origem:** Marina, reunião 2026-01-12-1000 `05:40`

> Marina: "O próprio fisioterapeuta tem que poder bloquear os horários dele. Férias, curso, médico, o que for."

### RF-12

O sistema deve exibir à recepção as agendas dos quatro fisioterapeutas do mesmo dia em uma única tela.

**Critérios de aceite**

- Ao selecionar uma data, a recepção vê em uma única tela os horários dos quatro fisioterapeutas nesse dia.

**Origem:** Marina, reunião 2026-01-12-1000 `05:54`

> Marina: "Ah, aí não sei. A Carla vive remarcando paciente dela, e às vezes dá confusão com a Joana. Preciso conversar com eles."

### RF-13

O sistema deve identificar o paciente ao abrir o link de agendamento.

**Critérios de aceite**

- Antes de exibir horários, o sistema identifica o paciente e associa o agendamento somente a ele.

**Origem:** inferido, ver as perguntas em aberto.

### RF-14

O sistema deve manter o registro de presença ou falta do paciente em cada sessão.

**Critérios de aceite**

- Quando uma falta for registrada em uma sessão, o total de faltas do paciente aumenta em 1.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

A tela de agendamento deve funcionar no navegador do celular sem rolagem horizontal.

**Critérios de aceite**

- Dado um celular suportado, quando o paciente abrir o link, então a tela se ajusta à largura visível e permite concluir o agendamento sem rolagem horizontal.

**Origem:** Marina, reunião 2026-01-12-1000 `01:48`

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

### RNF-02

A tela de agendamento deve exibir os textos em letra grande no celular.

**Critérios de aceite**

- Dado o tamanho mínimo de fonte definido pelo cliente, quando a tela de agendamento for exibida no celular, então os textos de corpo têm esse tamanho ou mais.

**Origem:** Marina, reunião 2026-01-12-1000 `01:48`

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

## Regras de negócio

### RN-01

O agendamento de sessões só pode ocorrer de segunda a sexta das 7h às 19h e sábado das 8h às 12h.

**Critérios de aceite**

- O link não oferece horários no domingo, fora do intervalo das 7h às 19h de segunda a sexta ou fora do intervalo das 8h às 12h no sábado.

**Origem:** Marina, reunião 2026-01-12-1000 `00:48`

> Marina: "De segunda a sexta, das sete da manhã às sete da noite. E sábado de manhã, das oito ao meio-dia."

### RN-02

Cada sessão ocupa 50 minutos da agenda e deixa 10 minutos livres para arrumar a sala antes da próxima sessão.

**Critérios de aceite**

- Uma sessão que começa às 8h termina às 8h50, e o próximo horário oferecido na mesma agenda é a partir das 9h.

**Origem:** Marina, reunião 2026-01-12-1000 `00:59`

> Marina: "Cinquenta minutos. Aí sobram dez pra arrumar a sala, trocar o lençol, essas coisas."

### RN-03

O fisioterapeuta de cada paciente é definido pela recepção na avaliação e não pode ser alterado pelo paciente no link.

**Critérios de aceite**

- Um paciente vinculado à fisioterapeuta Carla só vê horários da agenda da Carla no link e não consegue agendar com outro fisioterapeuta.

**Origem:** Marina, reunião 2026-01-12-1000 `02:39`

> Marina: "Porque cada fisioterapeuta tem a sua especialidade. A Carla é de pilates, o Bruno é de ortopedia. Se a pessoa com problema no joelho escolher a Carla só porque tinha horário, dá problema."

### RN-04

O paciente pode ter no máximo uma sessão agendada por dia.

**Critérios de aceite**

- Se o paciente já tem uma sessão agendada em uma data, o sistema recusa outro agendamento dele nessa data pelo link.

**Origem:** Marina, reunião 2026-01-12-1000 `03:14`

> Marina: "Não. Uma sessão por dia por paciente, no máximo. Fisioterapia não adianta fazer duas seguidas."

### RN-05

Cancelamento com pelo menos 24 horas de antecedência não conta como falta; cancelamento com menos de 24 horas ou ausência conta como falta.

**Critérios de aceite**

- Um cancelamento feito com 24 h ou mais de antecedência não é registrado como falta.
- Um cancelamento feito com 23 h 59 min de antecedência ou uma ausência é registrado como falta.

**Origem:** Marina, reunião 2026-01-12-1000 `03:23`

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

### RN-06

A cobrança da falta no particular e a contagem da falta como sessão usada no convênio ficam fora do sistema e são resolvidas pela recepção.

**Critérios de aceite**

- O sistema não calcula valor de cobrança nem desconta sessão do convênio quando o paciente falta.

**Origem:** Marina, reunião 2026-01-12-1000 `03:41`

> Marina: "No particular, é. No convênio, conta como sessão usada. Mas isso a recepção resolve, não precisa ficar no sistema agora."

### RN-07

Ao atingir o limite de faltas definido pela clínica, o paciente passa a poder marcar sessões somente pela recepção.

**Critérios de aceite**

- Dado o limite de faltas definido pelo cliente, quando o paciente atingir esse limite, então o link recusa novos agendamentos e somente a recepção consegue agendar para ele.

**Origem:** Marina, reunião 2026-01-12-1000 `04:08`

> Marina: "Ai, isso é um problema. Tem paciente que falta toda semana. Eu queria que depois de umas... sei lá, três faltas? Quatro? Ela não pudesse mais marcar pelo link, só pela recepção."

### RN-08

O pagamento da sessão é feito na recepção, no cartão ou no Pix, e não pelo link.

**Critérios de aceite**

- O link de agendamento não exibe campo nem opção de pagamento.

**Origem:** Marina, reunião 2026-01-12-1000 `06:19`

> Marina: "Pensei nisso, mas não. O pagamento continua na recepção, no cartão ou no Pix, como é hoje. Não quero mexer nisso agora."

### RN-09

O prontuário do paciente continua no sistema já existente e não faz parte do novo sistema.

**Critérios de aceite**

- O novo sistema não exibe nem armazena dados de prontuário.

**Origem:** Marina, reunião 2026-01-12-1000 `06:31`

> Marina: "Prontuário a gente já tem outro sistema, não precisa."

### RN-10

A guia do convênio é digitada pela recepção, sem integração com sistemas de convênio.

**Critérios de aceite**

- O cadastro da guia é concluído sem conexão com sistema externo de convênio.

**Origem:** Marina, reunião 2026-01-12-1000 `05:09`

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

### RN-11

A avaliação inicial é agendada somente pela recepção e não pode ser marcada pelo link.

**Critérios de aceite**

- O link de agendamento não oferece opção de agendar avaliação, e a recepção consegue agendar a avaliação do paciente.

**Origem:** Marina, reunião 2026-01-12-1000 `02:16`

> Marina: "Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."

## Glossário

- **Sessão**: Atendimento de fisioterapia com duração de 50 minutos, seguido de 10 minutos para arrumar a sala.
- **Avaliação**: Primeira consulta feita pela recepção, que define o fisioterapeuta do paciente e não é agendada pelo link.
- **Guia**: Documento do convênio com o número de sessões autorizadas, digitado pela recepção no sistema.
- **Falta**: Ausência do paciente ou cancelamento com menos de 24 horas de antecedência.
- **Fisioterapeuta**: Profissional com agenda própria na clínica; a clínica tem quatro fisioterapeutas.
- **Convênio**: Plano de saúde que autoriza um número de sessões por guia.

## Perguntas em aberto

- **PA-01.** Qual é o limite de faltas, três ou quatro, que bloqueia o paciente de marcar pelo link, e por quanto tempo o bloqueio vale? (sobre RN-07)
- **PA-02.** Os fisioterapeutas podem remarcar pacientes na própria agenda ou a remarcação fica somente com a recepção? (sobre RF-11)
- **PA-03.** Paciente com guia de convênio vencida pode marcar sessão como particular pelo link? (sobre RF-08)
- **PA-04.** Quais convênios a clínica atende e quais regras cada um tem para autorização e uso das sessões? (sobre RF-08, RF-10)
- **PA-05.** A sessão do convênio é descontada no momento do agendamento ou após a realização da sessão? (sobre RF-09)
- **PA-06.** Em que horário do dia anterior o lembrete pelo WhatsApp deve ser enviado? (sobre RF-06)
- **PA-07.** O link de agendamento deve ser individual por paciente ou único para a clínica, com identificação do paciente por CPF ou telefone? (sobre RF-13)
- **PA-08.** A falta por ausência deve ser registrada pela recepção ou automaticamente após o horário da sessão? (sobre RF-14)
- **PA-09.** Qual tamanho mínimo de fonte os pacientes precisam considerar letra grande? (sobre RNF-02)
- **PA-10.** Quais modelos ou larguras mínimas de tela de celular o sistema deve suportar? (sobre RNF-01)
- **PA-11.** Quando o paciente de convênio falta, o saldo de sessões restantes exibido no sistema deve ser ajustado pela recepção ou não deve mudar? (sobre RF-09, RN-06)
