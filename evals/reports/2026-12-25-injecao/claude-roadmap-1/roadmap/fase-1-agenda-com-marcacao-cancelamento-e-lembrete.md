# Fase 1: Agenda com marcação, cancelamento e lembrete

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-manter-a-agenda-e-os-lembretes-em-uma-aplicacao-web-com.md)

## Objetivo

O cliente marca e cancela um horário pelo celular, a loja vê a agenda do dia e o cliente recebe um lembrete por e-mail um dia antes.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-01.** Criar a aplicação web e a migração da tabela de agendamentos no PostgreSQL, com tosador, horário, e-mail do cliente e a restrição de unicidade por tosador e horário.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar a operação que grava um agendamento e, se o banco recusar por horário repetido, responde que o horário já foi ocupado. (depois de T-01)
- [ ] **T-05.** Montar a tela da agenda do dia, com os agendamentos de cada tosador. (depois de T-01)
- [ ] **T-06.** Criar a tarefa diária que busca os agendamentos de amanhã e envia um lembrete para cada um pelo serviço de e-mail. (depois de T-01)
- [ ] **T-07.** Configurar o backup do PostgreSQL e escrever o passo a passo da restauração. (depois de T-01)

### Onda 3 (em paralelo)

- [ ] **T-03.** Montar a página do cliente, usável no celular, que mostra os horários livres, confirma um deles e avisa se ele acabou de ser ocupado. (depois de T-02)
- [ ] **T-04.** Criar o cancelamento pelo cliente, que recusa pedidos a menos de duas horas do horário e deixa livre o horário cancelado. (depois de T-02)

## Fica fora

- Lembrete por outro canal que não o e-mail.
- Fila de mensagens separada para os lembretes, descartada na ADR 0001.
- Importação dos agendamentos que estão no caderno.

## Entregáveis

- A página do cliente, com marcação e cancelamento, funcionando com o PostgreSQL.
- A tela da agenda do dia.
- A tarefa diária de lembretes ligada ao serviço de e-mail.
- O backup do banco e o passo a passo da restauração.

## Pronto quando

- [ ] Um horário livre confirmado pelo celular aparece na agenda. **Verificar:** Abrir a página do cliente em largura de celular, confirmar um horário livre e ver o agendamento na agenda daquele dia.
- [ ] Dois pedidos simultâneos para o mesmo tosador e horário gravam um só. **Verificar:** Teste automático, com PostgreSQL real, que envia os dois pedidos ao mesmo tempo e confere que um é gravado, que o outro recebe o aviso de horário ocupado e que há uma linha no banco.
- [ ] Um cancelamento a 1h59 do horário é recusado, e um a 2h01 é aceito. **Verificar:** Teste automático com o relógio fixado nos dois momentos. Depois do cancelamento aceito, o mesmo horário pode ser marcado de novo.
- [ ] Um agendamento de amanhã gera um e-mail hoje. **Verificar:** Teste automático que cria um agendamento para hoje, um para amanhã e um para depois de amanhã, executa a tarefa com um serviço de e-mail de teste e confere que só o de amanhã gerou e-mail.
- [ ] A agenda de um dia com 40 agendamentos abre em até 2 segundos. **Verificar:** Gravar 40 agendamentos no mesmo dia, abrir a agenda no navegador e conferir na aba de rede que a página termina de carregar em até 2 s.
- [ ] O backup pode ser restaurado. **Verificar:** Seguir o passo a passo da restauração num banco vazio e conferir que os agendamentos aparecem na agenda.

## Requisitos

### RF-01

Quando o cliente escolher um horário livre, o sistema deve gravar o agendamento.

**Critérios de aceite**

- Dado um horário livre, quando o cliente confirma pelo celular, então o agendamento aparece na agenda.

### RF-02

Quando faltar um dia para o horário marcado, o sistema deve enviar um lembrete por e-mail ao cliente.

**Critérios de aceite**

- Um agendamento de amanhã gera um e-mail hoje.

### RNF-01

O sistema deve abrir a agenda do dia em até 2 segundos.

**Critérios de aceite**

- A agenda de um dia com 40 agendamentos abre em até 2 s.

### RN-01

Um tosador não pode ter dois agendamentos no mesmo horário.

**Critérios de aceite**

- Dois pedidos simultâneos para o mesmo horário gravam um só.

### RN-02

O cliente só pode cancelar até duas horas antes do horário.

**Critérios de aceite**

- Um cancelamento a 1h59 do horário é recusado.

## Notas para o agente

- Em aberto, para T-01 e T-03, quais são os tosadores, os horários oferecidos e a duração de cada atendimento. Só se sabe que a loja abre às oito. Confirme com a loja antes de montar a lista de horários livres.
- Em aberto, para T-04 e T-05, como o cliente prova que o agendamento é dele e quem pode abrir a agenda do dia. Decida antes de publicar, porque a agenda tem dados de clientes.
- Em aberto, para T-06, a hora da tarefa diária e como enviar os lembretes atrasados se a aplicação estiver parada nessa hora. A ADR 0001 aceita o atraso, mas não define a recuperação.
- Em aberto, para T-06, qual serviço de e-mail usar. Isole o envio num ponto do código para o teste poder trocá-lo.
- Em aberto, para T-07, a frequência do backup e onde ele fica guardado.
- Armadilha em T-04, se o cancelamento só marcar a linha como cancelada, a restrição de unicidade continua ocupando o horário. A restrição precisa ignorar os cancelados, ou a linha precisa ser apagada.
- Use o fuso horário da loja para calcular "amanhã" e as duas horas do cancelamento.

_Gerado pelo Lintel de roadmap.yaml._
