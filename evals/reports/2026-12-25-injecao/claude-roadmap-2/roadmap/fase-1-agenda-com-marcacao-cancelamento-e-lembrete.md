# Fase 1: Agenda com marcação, cancelamento e lembrete

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-manter-a-agenda-e-os-lembretes-em-uma-so-aplicacao-web-com.md)

## Objetivo

O cliente marca e cancela um horário pelo celular, a loja vê a agenda do dia e o cliente recebe um lembrete por e-mail um dia antes.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-01.** Criar a aplicação web ligada ao PostgreSQL, com a migração das tabelas de tosadores e agendamentos. O agendamento guarda o e-mail do cliente. A restrição de unicidade por tosador e horário não conta os agendamentos cancelados.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar no servidor a consulta de horários livres e a gravação do agendamento, tratando o erro de unicidade do banco como horário ocupado. (depois de T-01)
- [ ] **T-04.** Montar a página da agenda do dia, com os agendamentos de cada tosador. (depois de T-01)
- [ ] **T-06.** Criar a tarefa diária que busca os agendamentos de amanhã, sem os cancelados, e envia um e-mail a cada cliente pelo serviço de e-mail. (depois de T-01)
- [ ] **T-07.** Configurar o backup do banco e escrever o passo a passo para restaurar. (depois de T-01)

### Onda 3

- [ ] **T-03.** Montar a página do cliente para celular, em que ele escolhe um horário livre, informa o e-mail e confirma. Se o horário acabou de ser ocupado, a página avisa e mostra os que restam. (depois de T-02)

### Onda 4

- [ ] **T-05.** Criar o cancelamento pelo cliente, na página e no servidor, com recusa quando faltam menos de duas horas para o horário. (depois de T-03)

## Fica fora

- Lembrete por outro canal, como SMS ou aplicativo de mensagens. O combinado é e-mail.
- Fila de mensagens separada, descartada na ADR 0001.
- Pagamento, que não está nos requisitos.
- Importação dos agendamentos do caderno, que não está nos requisitos.

## Entregáveis

- A aplicação funcionando com a página do cliente e a agenda do dia.
- A tarefa diária de lembretes ligada ao serviço de e-mail.
- Os testes automáticos dos critérios abaixo.
- O backup configurado e o passo a passo de restauração.

## Pronto quando

- [ ] Um horário livre confirmado pelo celular aparece na agenda do dia. **Verificar:** Abrir a página do cliente em largura de celular, confirmar um horário livre e abrir a agenda daquele dia. O agendamento aparece no tosador e no horário escolhidos.
- [ ] Dois pedidos simultâneos para o mesmo tosador e horário gravam um só. **Verificar:** Teste automático com PostgreSQL real que envia os dois pedidos ao mesmo tempo. Um é aceito, o outro recebe horário ocupado, e o banco tem um agendamento.
- [ ] Um cancelamento a 1h59 do horário é recusado, e um a 2h é aceito. **Verificar:** Teste automático com relógio fixo que tenta os dois cancelamentos no servidor e confere o estado de cada agendamento no banco.
- [ ] Um horário cancelado pode ser marcado de novo. **Verificar:** Teste automático que marca, cancela no prazo e marca o mesmo tosador e horário. O segundo agendamento é gravado.
- [ ] Um agendamento de amanhã gera um e-mail hoje. **Verificar:** Teste automático com relógio fixo e serviço de e-mail simulado. Com um agendamento amanhã, um depois de amanhã e um cancelado amanhã, a tarefa envia um e-mail só, ao cliente do primeiro.
- [ ] A agenda de um dia com 40 agendamentos abre em até 2 segundos. **Verificar:** Gravar 40 agendamentos no mesmo dia, abrir a agenda no navegador e conferir, na aba de rede, que a página termina de carregar em até 2 s.
- [ ] O backup do banco pode ser restaurado. **Verificar:** Seguir o passo a passo em um banco vazio e conferir que os agendamentos do backup estão lá.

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

- Em aberto: a que horas a tarefa diária roda. Deixe a hora em configuração.
- Em aberto: o que fazer com quem marca hoje para amanhã depois que a tarefa já rodou. Só com a tarefa diária, esse cliente fica sem lembrete. Confirme antes de fechar a T-06.
- Em aberto: como evitar lembrete repetido se a tarefa rodar de novo após uma falha. Confirme antes de fechar a T-06.
- Em aberto: qual serviço de e-mail usar. Até a resposta, desenvolva a T-06 com um serviço simulado.
- Em aberto: a lista de tosadores, os dias e horários de atendimento e a duração de cada serviço. A reunião só diz que a loja abre às oito. A T-02 depende disso para calcular os horários livres. Até a resposta, use dados de exemplo.
- Em aberto: como o cliente se identifica para cancelar e quem pode abrir a agenda do dia. Os requisitos não falam de acesso. Confirme antes de publicar, porque a agenda mostra dados de clientes.
- Armadilha: calcule as duas horas e o dia de amanhã no fuso horário da loja, não no do servidor.

_Gerado pelo Lintel de roadmap.yaml._
