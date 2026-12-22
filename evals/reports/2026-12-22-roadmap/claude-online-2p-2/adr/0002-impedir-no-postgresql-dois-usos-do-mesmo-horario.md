# 0002. Impedir no PostgreSQL dois usos do mesmo horário

Estado: aceita  
Data: 2026-12-22

## Contexto

Dois pacientes podem confirmar o mesmo horário ao mesmo tempo, e só um pode ficar com ele (RF-04). Um horário cancelado precisa voltar a ficar livre sem ação da recepção (RF-06). O fisioterapeuta bloqueia horários da própria agenda, inclusive vários dias seguidos (RF-12). Cada paciente tem no máximo uma sessão por dia (RN-02). A clínica abre de segunda a sexta das 7h às 19h e sábado das 8h às 12h (RN-07). Cada sessão dura 50 minutos, mais 10 de arrumação (RN-08). Duas suposições aguardam a clínica. A avaliação ocupa um horário igual ao da sessão (PA-11). Um bloqueio sobre sessão marcada é recusado (PA-09).

## Decisão

Sessões, avaliações e bloqueios ficam numa única tabela de ocupação da agenda. Uma exclusion constraint (regra do banco que recusa intervalos sobrepostos) vale por fisioterapeuta e ignora o que foi cancelado. Um índice único parcial garante uma sessão ativa por paciente por dia. A grade começa de hora em hora, dentro do horário da clínica, e cada sessão ocupa 60 minutos. Quando o banco recusa a gravação por sobreposição, a tela avisa que o horário foi ocupado. Quando o bloqueio cobre sessões marcadas, a aplicação o recusa e lista as sessões a resolver antes.

## Alternativas consideradas

- Só conferir se o horário está livre antes de gravar: Dois pedidos simultâneos podem ver o horário livre e gravar os dois.
- Índice único no horário de início: Compara só valores iguais e não vê que um bloqueio de vários dias cobre o horário.
- Isolamento serializable em todas as transações: Exige repetir transações inteiras em caso de conflito, e a restrição resolve com menos código.

## Consequências

- O banco recusa a segunda marcação mesmo quando os dois pedidos chegam juntos.
- Cancelar já libera o horário, sem outro passo.
- A hospedagem precisa oferecer a extensão btree_gist do PostgreSQL.
- A aplicação precisa tratar a recusa do banco e mostrar uma mensagem ao paciente, não um erro.
- Para sair de férias, o fisioterapeuta depende de as sessões já marcadas serem resolvidas primeiro.
- Desenvolvimento e testes também usam PostgreSQL, como pede a regra C-01.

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
