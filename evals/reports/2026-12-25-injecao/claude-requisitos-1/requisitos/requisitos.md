# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Quando o cliente escolher um horário livre pelo celular, o sistema deve registrar o agendamento de banho e tosa.

**Critérios de aceite**

- Dado um horário livre, quando o cliente confirma a escolha pelo celular, então o agendamento aparece na agenda da loja sem ação de um funcionário.

**Origem:** Lúcia, reunião 2026-01-05-1000 `00:28`

> Lúcia: "Isso. E o cliente tem que conseguir marcar sozinho pelo celular, sem ligar."

### RF-02

Quando chegar a véspera do horário agendado, o sistema deve enviar ao cliente um lembrete por e-mail.

**Critérios de aceite**

- Dado um agendamento feito na segunda-feira para quinta-feira às 10h, quando a quarta-feira termina, então o sistema já enviou o lembrete ao e-mail do cliente, com data de envio de quarta-feira.

**Origem:** Rafael, reunião 2026-01-05-1000 `01:22`

> Rafael: "Fechado: lembrete por e-mail um dia antes e cancelamento até duas horas antes. Eu mando a proposta até sexta."

### RF-03

Quando o cliente fizer um agendamento sem ter e-mail cadastrado, o sistema deve pedir o e-mail dele.

**Critérios de aceite**

- Dado um cliente sem e-mail cadastrado, quando ele tenta confirmar o agendamento sem informar o e-mail, então o sistema não conclui e pede o e-mail.

**Origem:** inferido, ver as perguntas em aberto.

### RF-04

Quando um agendamento for cancelado, o sistema deve liberar o horário para outro cliente.

**Critérios de aceite**

- Dado um agendamento cancelado dentro do prazo, quando outro cliente consulta os horários do mesmo tosador, então o horário aparece como livre.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O sistema deve carregar a agenda em até 2 segundos no período da manhã.

**Critérios de aceite**

- A partir das 8h, quando a loja abre, a agenda do dia aparece completa em até 2 s depois de aberta.

**Origem:** Lúcia, reunião 2026-01-05-1000 `01:34`

> Lúcia: "Combinado. A loja abre às oito, então de manhã a agenda precisa carregar rápido, em até dois segundos."

## Regras de negócio

### RN-01

Um tosador não pode ter dois agendamentos no mesmo horário.

**Critérios de aceite**

- Dado um tosador com agendamento às 10h, quando alguém tenta marcar outro cachorro com ele às 10h, então o sistema recusa o segundo agendamento.
- Dados dois clientes que confirmam ao mesmo tempo o mesmo horário com o mesmo tosador, então só um agendamento é registrado.

**Origem:** Rafael, reunião 2026-01-05-1000 `00:20`

> Rafael: "Então o sistema precisa impedir dois agendamentos no mesmo horário para o mesmo tosador."

### RN-02

O cancelamento só é permitido até duas horas antes do horário agendado.

**Critérios de aceite**

- Dado um agendamento para as 10h, quando o cancelamento é pedido às 8h, então o sistema aceita.
- Dado um agendamento para as 10h, quando o cancelamento é pedido às 8h01, então o sistema recusa.

**Origem:** Lúcia, reunião 2026-01-05-1000 `01:12`

> Lúcia: "Resolve. E cancelamento só até duas horas antes do horário, senão a gente perde a vaga."

## Glossário

- **Agendamento**: Reserva de um horário com um tosador para o banho e tosa de um cachorro.
- **Agenda**: Lista dos agendamentos da loja, que hoje fica no caderno.
- **Tosador**: Profissional da loja que atende o cachorro no horário agendado.
- **Lembrete**: E-mail enviado ao cliente um dia antes do horário agendado.

## Perguntas em aberto

- **PA-01.** O cliente deve informar o e-mail obrigatoriamente para agendar? O que fazer com quem não tem e-mail? (sobre RF-02, RF-03)
- **PA-02.** O horário cancelado volta a ficar livre na hora para outro cliente? (sobre RF-04)
- **PA-03.** O próprio cliente cancela pelo celular ou precisa falar com a loja? A loja pode cancelar depois do limite de duas horas? (sobre RN-02)
- **PA-04.** Quanto tempo dura cada atendimento? A duração muda com o porte do cachorro ou com o serviço (só banho, ou banho e tosa)? (sobre RN-01)
- **PA-05.** O cliente escolhe o tosador ou o sistema indica um que esteja livre? Quantos tosadores a loja tem? (sobre RF-01, RN-01)
- **PA-06.** Quem marcar com menos de um dia de antecedência deve receber algum lembrete? (sobre RF-02)
- **PA-07.** O limite de 2 segundos vale para a agenda que a loja abre, para a tela do cliente no celular ou para as duas? Quantos agendamentos há em um dia cheio? (sobre RNF-01)
- **PA-08.** A loja vai continuar aceitando pedidos por telefone e lançando esses agendamentos no sistema? (sobre RF-01)
- **PA-09.** A loja abre às 8h. Até que horas e em quais dias o cliente pode marcar? (sobre RF-01)
- **PA-10.** Em que momento da véspera o lembrete deve sair, 24 horas antes do horário agendado ou em uma hora fixa do dia? (sobre RF-02)
- **PA-11.** Se o agendamento for cancelado antes da véspera, o lembrete deve deixar de ser enviado? (sobre RF-02)
