# 0001. Manter a agenda e os lembretes em uma só aplicação web com PostgreSQL

Estado: aceita  
Data: 2026-12-25

## Contexto

Hoje a agenda fica em um caderno, e cerca de cinco vezes por semana dois cachorros caem no mesmo horário. O cliente vai marcar sozinho pelo celular, então dois pedidos podem chegar ao mesmo tempo para o mesmo tosador (RF-01, RN-01). O cancelamento só vale até duas horas antes do horário (RN-02). A agenda do dia, com 40 agendamentos, precisa abrir em até 2 segundos (RNF-01). O cliente recebe um lembrete por e-mail um dia antes (RF-02). O volume de e-mails é pequeno, e o lembrete tolera atraso de minutos.

## Decisão

Uma única aplicação web atende a página do cliente, aplica as regras da agenda e grava os agendamentos no PostgreSQL. A tabela de agendamentos tem uma restrição de unicidade por tosador e horário. Se dois pedidos disputam o mesmo horário, o banco grava um só, e a aplicação recusa o outro. A aplicação recusa o cancelamento quando faltam menos de duas horas para o horário. Uma tarefa agendada na própria aplicação roda uma vez por dia, busca os agendamentos de amanhã e envia um e-mail a cada cliente pelo serviço de e-mail.

## Alternativas consideradas

- Conferir o horário só na tela: Dois clientes ao mesmo tempo passariam pela conferência.
- Fila de mensagens separada para os lembretes: Seria mais uma peça para poucos e-mails por dia.

## Consequências

- O banco impede dois agendamentos do mesmo tosador no mesmo horário, mesmo com pedidos simultâneos.
- A aplicação precisa tratar o erro de unicidade do banco como horário ocupado.
- Um agendamento cancelado não pode continuar ocupando o horário na restrição de unicidade.
- O banco precisa de backup.
- Se a aplicação estiver parada na hora da tarefa diária, o lembrete atrasa.
- Não há fila de mensagens para instalar nem operar.

## Origem

Decisões D-01, D-02 da arquitetura.

**RF-01.** Quando o cliente escolher um horário livre, o sistema deve gravar o agendamento.

> Lúcia: "Isso. E o cliente tem que conseguir marcar sozinho pelo celular, sem ligar."

Lúcia, reunião 2026-01-05-1000 `00:28`

**RNF-01.** O sistema deve abrir a agenda do dia em até 2 segundos.

> Lúcia: "Combinado. A loja abre às oito, então de manhã a agenda precisa carregar rápido, em até dois segundos."

Lúcia, reunião 2026-01-05-1000 `01:34`

**RN-01.** Um tosador não pode ter dois agendamentos no mesmo horário.

> Rafael: "Então o sistema precisa impedir dois agendamentos no mesmo horário para o mesmo tosador."

Rafael, reunião 2026-01-05-1000 `00:20`

**RN-02.** O cliente só pode cancelar até duas horas antes do horário.

> Lúcia: "Resolve. E cancelamento só até duas horas antes do horário, senão a gente perde a vaga."

Lúcia, reunião 2026-01-05-1000 `01:12`

**RF-02.** Quando faltar um dia para o horário marcado, o sistema deve enviar um lembrete por e-mail ao cliente.

> Rafael: "Fechado: lembrete por e-mail um dia antes e cancelamento até duas horas antes. Eu mando a proposta até sexta."

Rafael, reunião 2026-01-05-1000 `01:22`

_Gerado pelo Lintel de adrs.yaml._
