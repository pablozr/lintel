# Requisitos de Clínica Movimento

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

O sistema deve permitir que o paciente marque sessão por um link aberto no navegador do celular, sem instalar aplicativo.

**Critérios de aceite**

- Dado o link enviado ao paciente, quando ele abrir no navegador do celular, então consegue marcar uma sessão sem baixar nem instalar aplicativo.

**Origem:** Marina, reunião 2026-01-12-1000 `01:43`

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

### RF-02

O sistema deve permitir que o paciente marque sessões pelo link somente depois da avaliação feita pela recepção.

**Critérios de aceite**

- Dado um paciente sem avaliação registrada, quando ele tentar marcar uma sessão pelo link, então o sistema não permite a marcação; após a avaliação registrada pela recepção, a marcação fica disponível.

**Origem:** Marina, reunião 2026-01-12-1000 `02:16`

> Marina: "Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."

### RF-03

O sistema deve vincular o paciente ao fisioterapeuta definido pela recepção na avaliação.

**Critérios de aceite**

- Dado um paciente com fisioterapeuta definido pela recepção, quando ele abrir o link, então o sistema mostra a agenda desse fisioterapeuta e não permite trocar para outro.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RF-04

O sistema deve permitir que o paciente escolha apenas o horário, dentro da agenda do fisioterapeuta ao qual está vinculado.

**Critérios de aceite**

- Dado o paciente vinculado a um fisioterapeuta, quando ele escolher uma sessão, então o sistema oferece apenas horários livres da agenda desse fisioterapeuta.

**Origem:** Marina, reunião 2026-01-12-1000 `02:52`

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

### RF-05

O sistema deve impedir que o paciente marque mais de uma sessão no mesmo dia.

**Critérios de aceite**

- Dado um paciente com uma sessão marcada em um dia, quando ele tentar marcar outra sessão na mesma data, então o sistema não permite.

**Origem:** Marina, reunião 2026-01-12-1000 `03:14`

> Marina: "Não. Uma sessão por dia por paciente, no máximo. Fisioterapia não adianta fazer duas seguidas."

### RF-06

Quando o paciente cancelar a sessão com pelo menos 24 horas de antecedência, o sistema deve registrar o cancelamento sem cobrança.

**Critérios de aceite**

- Dado que faltam 24 horas ou mais para a sessão, quando o paciente cancelar, então o sistema registra o cancelamento sem cobrança.

**Origem:** Marina, reunião 2026-01-12-1000 `03:23`

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

### RF-07

Se o paciente cancelar com menos de 24 horas de antecedência ou não comparecer, então o sistema deve registrar a ocorrência como falta.

**Critérios de aceite**

- Dado que falta menos de 24 horas para a sessão, quando o paciente cancelar, então o sistema registra a ocorrência como falta; quando o paciente não comparecer, a sessão também é registrada como falta.

**Origem:** Marina, reunião 2026-01-12-1000 `03:23`

> Marina: "Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta."

### RF-08

Quando o paciente cancelar uma sessão pelo link, o sistema deve liberar o horário novamente para outros pacientes.

**Critérios de aceite**

- Quando o paciente cancelar pelo link, então o horário volta a aparecer como livre e pode ser marcado por outro paciente.

**Origem:** Marina, reunião 2026-01-12-1000 `03:56`

> Marina: "Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar."

### RF-09

O sistema deve enviar automaticamente um lembrete pelo WhatsApp ao paciente no dia anterior à sessão.

**Critérios de aceite**

- Dado que o paciente tem uma sessão marcada para o dia seguinte, quando chegar o dia anterior, então o sistema envia o lembrete pelo WhatsApp sem ação da recepção.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-10

Quando o paciente responder ao lembrete com "confirmo" ou "cancelo", o sistema deve registrar a resposta correspondente.

**Critérios de aceite**

- Quando o paciente responder "confirmo", então o sistema registra a presença confirmada; quando responder "cancelo", então o sistema registra o cancelamento e libera o horário.

**Origem:** Marina, reunião 2026-01-12-1000 `04:32`

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

### RF-11

O sistema deve permitir que o paciente de convênio marque sessão somente enquanto houver sessão autorizada na guia.

**Critérios de aceite**

- Dado um paciente de convênio com a guia sem sessões autorizadas restantes, quando ele tentar marcar pelo link, então o sistema não permite; com pelo menos uma sessão autorizada restante, a marcação é permitida.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RF-12

O sistema deve mostrar ao paciente de convênio quantas sessões ainda faltam na guia.

**Critérios de aceite**

- Para uma guia com 10 sessões autorizadas e 3 registradas como usadas, o paciente vê 7 sessões restantes.

**Origem:** Marina, reunião 2026-01-12-1000 `04:48`

> Marina: "O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam."

### RF-13

O sistema deve permitir que a recepção cadastre manualmente a guia do convênio com o número de sessões autorizadas.

**Critérios de aceite**

- Quando a recepção cadastrar uma guia com 10 sessões autorizadas, então o paciente passa a ver saldo de 10 sessões e pode marcar enquanto houver saldo.

**Origem:** Marina, reunião 2026-01-12-1000 `05:09`

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

### RF-14

O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda para férias, curso, médico ou outros compromissos.

**Critérios de aceite**

- Quando o fisioterapeuta bloquear um horário da própria agenda, então esse horário deixa de aparecer como livre para os pacientes.

**Origem:** Marina, reunião 2026-01-12-1000 `05:40`

> Marina: "O próprio fisioterapeuta tem que poder bloquear os horários dele. Férias, curso, médico, o que for."

### RF-15

O sistema deve mostrar em uma única tela a agenda dos quatro fisioterapeutas no mesmo dia para a recepção.

**Critérios de aceite**

- Quando a recepção escolher um dia, então ela vê os horários dos quatro fisioterapeutas em uma mesma tela.

**Origem:** Marina, reunião 2026-01-12-1000 `06:03`

> Marina: "Ah, e a Joana precisa ver a agenda dos quatro no mesmo dia, numa tela só. Hoje ela tem quatro cadernos abertos."

### RF-16

O sistema deve manter o agendamento da avaliação com a recepção, fora do link.

**Critérios de aceite**

- Quando a recepção marcar a avaliação de um paciente, então o agendamento é registrado pela recepção e o link não oferece opção de agendar avaliação.

**Origem:** Marina, reunião 2026-01-12-1000 `02:16`

> Marina: "Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."

## Requisitos não funcionais

### RNF-01

O sistema deve exibir o agendamento no navegador do celular com fonte ampliada para leitura sem zoom.

**Critérios de aceite**

- Dado um celular com tela de 360 px de largura, quando o paciente abrir o link, então todos os textos e horários do agendamento aparecem em fonte maior que o tamanho padrão do navegador e sem rolagem horizontal.

**Origem:** Marina, reunião 2026-01-12-1000 `01:48`

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

## Regras de negócio

### RN-01

A clínica atende de segunda a sexta das 7h às 19h e no sábado das 8h às 12h, e o sistema deve oferecer horários somente nesses períodos.

**Critérios de aceite**

- Às 19h30 de uma segunda-feira e às 12h30 de um sábado não há horários disponíveis para marcação.

**Origem:** Marina, reunião 2026-01-12-1000 `00:48`

> Marina: "De segunda a sexta, das sete da manhã às sete da noite. E sábado de manhã, das oito ao meio-dia."

### RN-02

Cada sessão dura 50 minutos e deixa 10 minutos livres antes da sessão seguinte do mesmo fisioterapeuta para arrumar a sala.

**Critérios de aceite**

- O intervalo entre o início de duas sessões consecutivas do mesmo fisioterapeuta é de 60 minutos.

**Origem:** Marina, reunião 2026-01-12-1000 `00:59`

> Marina: "Cinquenta minutos. Aí sobram dez pra arrumar a sala, trocar o lençol, essas coisas."

### RN-03

O pagamento é feito na recepção, no cartão ou no Pix, e não pelo link.

**Critérios de aceite**

- O link do paciente não oferece pagamento; a recepção registra o pagamento no cartão ou no Pix.

**Origem:** Marina, reunião 2026-01-12-1000 `06:19`

> Marina: "Pensei nisso, mas não. O pagamento continua na recepção, no cartão ou no Pix, como é hoje. Não quero mexer nisso agora."

### RN-04

A cobrança da falta no particular e a contagem de sessão usada no convênio ficam fora do sistema, sob responsabilidade da recepção.

**Critérios de aceite**

- Quando o sistema registrar uma falta, então ele não gera cobrança nem desconta sessão da guia do convênio.

**Origem:** Marina, reunião 2026-01-12-1000 `03:41`

> Marina: "No particular, é. No convênio, conta como sessão usada. Mas isso a recepção resolve, não precisa ficar no sistema agora."

### RN-05

O sistema não se integra aos sistemas dos convênios.

**Critérios de aceite**

- O cadastro da guia é feito manualmente pela recepção, sem troca automática de dados com sistema de convênio.

**Origem:** Marina, reunião 2026-01-12-1000 `05:09`

> Marina: "Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje."

### RN-06

O sistema não inclui prontuário, que continua no outro sistema da clínica.

**Critérios de aceite**

- O sistema não possui tela nem campo de prontuário.

**Origem:** Marina, reunião 2026-01-12-1000 `06:31`

> Marina: "Prontuário a gente já tem outro sistema, não precisa."

### RN-07

Após atingir o limite de faltas definido pela clínica, o paciente não pode mais marcar pelo link e passa a marcar somente pela recepção.

**Critérios de aceite**

- Dado um paciente que atingiu o limite de faltas, quando ele tentar marcar pelo link, então o sistema não conclui a marcação e orienta o paciente a falar com a recepção.

**Origem:** Marina, reunião 2026-01-12-1000 `04:08`

> Marina: "Ai, isso é um problema. Tem paciente que falta toda semana. Eu queria que depois de umas... sei lá, três faltas? Quatro? Ela não pudesse mais marcar pelo link, só pela recepção."

## Glossário

- **Avaliação**: Primeira consulta, feita pela recepção, em que se define o fisioterapeuta do paciente.
- **Fisioterapeuta**: Profissional com agenda própria e especialidade, definido pela recepção na avaliação.
- **Sessão**: Atendimento de fisioterapia com duração de 50 minutos e 10 minutos livres antes do próximo.
- **Falta**: Sessão cancelada com menos de 24 horas de antecedência ou não comparecida pelo paciente.
- **Guia**: Autorização do convênio com o número de sessões, cadastrada manualmente pela recepção.
- **Convênio**: Plano de saúde que autoriza sessões por meio de uma guia.
- **Lembrete**: Mensagem automática enviada pelo WhatsApp no dia anterior à sessão.

## Perguntas em aberto

- **PA-01.** Quantas faltas bloqueiam o paciente de marcar pelo link, três ou quatro? (sobre RN-07)
- **PA-02.** Quando a guia do convênio vencer, o paciente pode marcar sessão como particular pelo link? (sobre RF-11)
- **PA-03.** Os fisioterapeutas podem remarcar pacientes na própria agenda ou a remarcação é somente da recepção? (sobre RF-14)
- **PA-04.** Quais convênios a clínica atende e quais regras cada convênio tem? (sobre RF-11, RN-05)
- **PA-05.** Qual tamanho mínimo de fonte o paciente deve ver no agendamento para atender ao pedido de letras grandes? (sobre RNF-01)
- **PA-06.** Como o saldo de sessões da guia deve ser atualizado: desconto automático a cada sessão realizada, lançamento manual pela recepção ou outro processo? As faltas no convênio entram nesse saldo? (sobre RF-12, RN-04)
