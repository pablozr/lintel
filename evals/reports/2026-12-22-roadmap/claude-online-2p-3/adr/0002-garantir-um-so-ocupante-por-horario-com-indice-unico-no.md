# 0002. Garantir um só ocupante por horário com índice único no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

Dois pacientes podem confirmar o mesmo horário ao mesmo tempo, e só um pode ficar com ele (RF-04). Cada paciente tem no máximo uma sessão por dia (RN-02). Cancelar libera o horário sem ação da recepção (RF-06). A sessão dura 50 minutos, seguidos de 10 para arrumar a sala (RN-08), o que forma blocos de uma hora. Há duas suposições até a clínica responder. A avaliação também ocupa uma hora (PA-11). O bloqueio de um horário já marcado não apaga a sessão (PA-09).

## Decisão

Sessão, avaliação e bloqueio são linhas da mesma tabela de agenda, uma por hora cheia. Um índice único parcial impede duas linhas ativas no mesmo fisioterapeuta e horário. Outro impede duas sessões ativas do mesmo paciente no mesmo dia. Linha cancelada fica fora dos dois índices. Quando o banco recusa a gravação por horário ocupado, a tela avisa o paciente e mostra os horários que restam. O link só oferece horários do fisioterapeuta do paciente, dentro do funcionamento da clínica (RN-07), de segunda a sexta das 7h às 19h e sábado das 8h às 12h. Se o fisioterapeuta bloquear um horário já marcado, a sessão fica e o sistema avisa a recepção.

## Alternativas consideradas

- Conferir na aplicação se o horário está livre e depois gravar: Entre a conferência e a gravação, outro paciente pode ocupar o horário.
- Restrição de sobreposição de períodos do PostgreSQL (EXCLUDE): Serve para durações variadas. Com blocos fixos de uma hora, o índice único dá a mesma garantia com menos peças.
- Transações no nível SERIALIZABLE: Obriga a repetir transações recusadas, mesmo quando não havia conflito real.

## Consequências

- O banco impede horário duplicado mesmo com pedidos simultâneos.
- Cancelar já libera o horário, sem outro passo.
- Toda ocupação de agenda precisa ser gravada nessa tabela, inclusive avaliação e bloqueio.
- Se a clínica passar a ter sessões de outra duração, a tabela e o índice precisam mudar.
- Um período de férias vira muitas linhas de bloqueio, uma por hora.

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
