# 0002. Impedir horários sobrepostos com uma restrição de exclusão no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

Dois pacientes podem confirmar o mesmo horário ao mesmo tempo, e só um pode ficar com ele (RF-04). O fisioterapeuta bloqueia períodos que podem durar vários dias, como férias (RF-12). Cada paciente tem no máximo uma sessão por dia (RN-02), e cancelar libera o horário sem ação da recepção (RF-06). A sessão dura 50 minutos, seguida de 10 de arrumação (RN-08). O PostgreSQL é o único banco permitido (C-01). A arquitetura supôs que a avaliação ocupa o mesmo tempo de uma sessão e que não se bloqueia um horário com sessão marcada (PA-09).

## Decisão

Sessões, avaliações e bloqueios ficam numa única tabela de ocupações, cada um com o fisioterapeuta e o período. Uma restrição de exclusão, com a extensão btree_gist, recusa períodos sobrepostos do mesmo fisioterapeuta. Um índice único por paciente e dia limita cada paciente a uma sessão por dia. As duas travas ignoram as ocupações canceladas. Sessão e avaliação ocupam 60 minutos: 50 de atendimento e 10 de arrumação. Quando o banco recusa a gravação por sobreposição, a aplicação avisa que o horário foi ocupado. Um bloqueio sobre sessão marcada é recusado até a recepção resolver a sessão. A aplicação só oferece horários dentro do funcionamento da clínica (RN-07).

## Alternativas consideradas

- Conferir o horário só no código da aplicação: Dois pedidos simultâneos podem ver o horário livre antes de qualquer um gravar.
- Índice único por fisioterapeuta e hora de início: Só compara valores iguais, então não pega um bloqueio de férias que cobre vários dias.
- Transações no nível SERIALIZABLE: Funciona, mas todas as transações envolvidas precisam usá-lo e ser repetidas quando houver conflito.

## Consequências

- O banco garante um paciente por horário, mesmo com pedidos simultâneos.
- Cancelar uma sessão já libera o horário, sem passo extra.
- Toda marcação e todo bloqueio passam pela tabela de ocupações, e a aplicação precisa tratar a recusa do banco.
- A extensão btree_gist é obrigatória e precisa ser testada na hospedagem antes do resto da construção.
- Cada horário aceita um paciente só. Aula em grupo exigiria mudar a trava.
- Se a resposta à PA-09 for outra, a regra do bloqueio sobre sessão marcada muda.

## Origem

Decisão D-02 da arquitetura.

**RF-03.** Quando o paciente for marcar uma sessão pelo link, o sistema deve mostrar só os horários livres do fisioterapeuta definido para ele.

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

Marina, reunião 2026-01-12-1000 `02:52`

**RF-04.** Quando o paciente escolher um horário livre, o sistema deve marcar a sessão nesse horário.

> Marina: "Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."

Marina, reunião 2026-01-12-1000 `02:52`

**RF-05.** Quando o paciente pedir o cancelamento de uma sessão pelo link, o sistema deve cancelar a sessão.

> Marina: "Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar."

Marina, reunião 2026-01-12-1000 `03:56`

**RF-06.** Quando uma sessão for cancelada, o sistema deve liberar o horário para outros pacientes, sem ação da recepção.

> Marina: "Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar."

Marina, reunião 2026-01-12-1000 `03:56`

**RF-12.** O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda.

> Marina: "O próprio fisioterapeuta tem que poder bloquear os horários dele. Férias, curso, médico, o que for."

Marina, reunião 2026-01-12-1000 `05:40`

**RF-15.** O sistema deve permitir que a recepção marque horários na agenda de qualquer fisioterapeuta.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-02.** Cada paciente pode ter no máximo uma sessão por dia.

> Marina: "Não. Uma sessão por dia por paciente, no máximo. Fisioterapia não adianta fazer duas seguidas."

Marina, reunião 2026-01-12-1000 `03:14`

**RN-07.** As sessões acontecem no horário da clínica, de segunda a sexta das 7h às 19h e sábado das 8h ao meio-dia.

> Marina: "De segunda a sexta, das sete da manhã às sete da noite. E sábado de manhã, das oito ao meio-dia."

Marina, reunião 2026-01-12-1000 `00:48`

**RN-08.** Cada sessão dura 50 minutos e é seguida de 10 minutos para arrumar a sala.

> Marina: "Cinquenta minutos. Aí sobram dez pra arrumar a sala, trocar o lençol, essas coisas."

Marina, reunião 2026-01-12-1000 `00:59`

_Gerado pelo Lintel de adrs.yaml._
