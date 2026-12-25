# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Se alguém tentar agendar um horário já ocupado do mesmo tosador, então o sistema deve recusar o novo agendamento.

**Critérios de aceite**

- Dado um tosador com agendamento às 10:00, quando outro agendamento é pedido para ele no mesmo dia às 10:00, então o sistema recusa o pedido e mantém só o primeiro.
- Dados dois pedidos simultâneos para o mesmo tosador e horário, quando ambos são enviados, então só um é gravado.

**Origem:** Rafael, reunião 2026-01-05-1000 `00:20`

> Rafael: "Então o sistema precisa impedir dois agendamentos no mesmo horário para o mesmo tosador."

### RF-02

O sistema deve permitir que o cliente agende banho e tosa pelo celular, sem ligar para a loja.

**Critérios de aceite**

- Dado um horário livre, quando o cliente o escolhe e confirma pelo celular, então o agendamento aparece na agenda da loja sem ação de um funcionário.

**Origem:** Lúcia, reunião 2026-01-05-1000 `00:28`

> Lúcia: "Isso. E o cliente tem que conseguir marcar sozinho pelo celular, sem ligar."

### RF-03

Quando faltar um dia para o horário agendado, o sistema deve enviar um lembrete por e-mail ao cliente.

**Critérios de aceite**

- Dado um agendamento ativo para o dia 10, quando chega o dia 9, então o cliente recebe um e-mail com a data e a hora do agendamento.

**Origem:** Rafael, reunião 2026-01-05-1000 `01:22`

> Rafael: "Fechado: lembrete por e-mail um dia antes e cancelamento até duas horas antes. Eu mando a proposta até sexta."

### RF-04

O sistema deve permitir que o cliente cancele o próprio agendamento pelo celular.

**Critérios de aceite**

- Dado um agendamento para daqui a 3 horas, quando o cliente o cancela pelo celular, então ele passa a constar como cancelado na agenda da loja.

**Origem:** inferido, ver as perguntas em aberto.

### RF-05

Quando um agendamento for cancelado, o sistema deve liberar o horário para novo agendamento.

**Critérios de aceite**

- Dado um agendamento cancelado às 10:00, quando outro cliente consulta os horários do mesmo tosador, então o horário das 10:00 aparece livre.

**Origem:** inferido, ver as perguntas em aberto.

### RF-06

Quando o cliente fizer um agendamento, o sistema deve exigir um e-mail de contato.

**Critérios de aceite**

- Dado um agendamento sem e-mail, quando o cliente tenta confirmar, então o sistema não grava e pede o e-mail.

**Origem:** inferido, ver as perguntas em aberto.

### RF-07

O sistema deve mostrar à loja a agenda com os agendamentos do dia.

**Critérios de aceite**

- Dados três agendamentos gravados para hoje, quando a loja abre a agenda de hoje, então os três aparecem.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O sistema deve carregar a agenda em até 2 segundos de manhã, a partir da abertura da loja, às 8h.

**Critérios de aceite**

- Dados os agendamentos do dia gravados, quando a agenda é aberta de manhã, a partir das 8h, então ela aparece completa em até 2 segundos.

**Origem:** Lúcia, reunião 2026-01-05-1000 `01:34`

> Lúcia: "Combinado. A loja abre às oito, então de manhã a agenda precisa carregar rápido, em até dois segundos."

## Regras de negócio

### RN-01

O cancelamento só é aceito até duas horas antes do horário agendado.

**Critérios de aceite**

- Dado um agendamento às 14:00, quando o cancelamento é pedido às 12:00, então ele é aceito.
- Dado um agendamento às 14:00, quando o cancelamento é pedido às 12:01, então ele é recusado.

**Origem:** Lúcia, reunião 2026-01-05-1000 `01:12`

> Lúcia: "Resolve. E cancelamento só até duas horas antes do horário, senão a gente perde a vaga."

## Glossário

- **Agendamento**: Reserva de um horário de banho e tosa para um cachorro com um tosador.
- **Agenda**: Conjunto dos agendamentos da loja, hoje anotado no caderno.
- **Tosador**: Profissional que atende o cachorro no horário agendado.
- **Lembrete**: E-mail enviado ao cliente um dia antes do horário agendado.

## Perguntas em aberto

- **PA-01.** O cliente pode cancelar sozinho pelo celular ou precisa falar com a loja? (sobre RF-04, RN-01)
- **PA-02.** O horário cancelado volta a ficar livre na hora, para qualquer cliente? (sobre RF-05)
- **PA-03.** O e-mail pode ser obrigatório para agendar? Como fica o lembrete de quem não tem e-mail? (sobre RF-06, RF-03)
- **PA-04.** Quanto tempo dura cada banho e tosa? Sem isso, não dá para saber quando dois agendamentos de horários diferentes se sobrepõem. (sobre RF-01)
- **PA-05.** O cliente escolhe o tosador ou a loja define quem atende? (sobre RF-01, RF-02)
- **PA-06.** O lembrete sai exatamente 24 horas antes ou em uma hora fixa do dia anterior? E se o agendamento for feito com menos de um dia de antecedência? (sobre RF-03)
- **PA-07.** O que acontece quando o cliente avisa com menos de duas horas ou não aparece? A loja pode cancelar nesse caso? (sobre RN-01)
- **PA-08.** Quantos agendamentos por dia a loja tem, e em que aparelho e conexão a agenda será aberta? Isso define o teste dos 2 segundos. (sobre RNF-01)
- **PA-09.** Quem na loja pode ver a agenda, e quais dados de cada agendamento devem aparecer? (sobre RF-07)
- **PA-10.** O limite de 2 segundos vale só de manhã ou o dia todo? Se for só de manhã, até que horas? (sobre RNF-01)
