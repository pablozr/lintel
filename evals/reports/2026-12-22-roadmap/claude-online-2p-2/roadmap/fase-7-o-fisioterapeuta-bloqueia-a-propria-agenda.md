# Fase 7: O fisioterapeuta bloqueia a própria agenda

Estado: não iniciada  
Depende de: 2  
ADRs: [0002](../adr/0002-impedir-no-postgresql-dois-usos-do-mesmo-horario.md), [0007](../adr/0007-dar-uma-conta-individual-a-cada-pessoa-da-equipe.md)

## Objetivo

O fisioterapeuta bloqueia férias, cursos e outros horários da própria agenda, e o link deixa de oferecê-los.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-44.** Criar a tela em que o fisioterapeuta vê a própria agenda e os bloqueios dele.
- [ ] **T-45.** Gravar na tabela de ocupação um bloqueio de algumas horas ou de vários dias, só na agenda de quem está logado.

### Onda 2 (em paralelo)

- [ ] **T-46.** Recusar o bloqueio que cobre horário já marcado e listar as sessões e avaliações a resolver antes. (depois de T-45)
- [ ] **T-47.** Permitir que o fisioterapeuta desfaça um bloqueio dele e libere os horários. (depois de T-44, T-45)
- [ ] **T-48.** Mostrar os bloqueios na agenda do dia da recepção. (depois de T-45)

## Fica fora

- Remarcar ou cancelar sessão pelo fisioterapeuta, que espera a resposta da PA-07.
- Mover sozinho as sessões que estão no período bloqueado. A recepção resolve cada uma pela agenda.

## Entregáveis

- Tela de bloqueio do fisioterapeuta, com efeito no link e na agenda da recepção.

## Pronto quando

- [ ] Nenhum horário dos dias bloqueados é oferecido aos pacientes. **Verificar:** Teste automático que bloqueia uma semana e confere a lista do link. Ao desfazer o bloqueio, os horários voltam.
- [ ] O bloqueio de Carla muda só a agenda de Carla. **Verificar:** Teste automático que entra como Carla, bloqueia um horário e confere a agenda de Bruno igual. Um pedido alterado para a agenda de Bruno é recusado.
- [ ] Um bloqueio sobre sessão marcada é recusado, com a lista do que resolver. **Verificar:** Na tela, bloquear um dia com duas sessões marcadas. O bloqueio não é gravado, e as duas aparecem na lista.
- [ ] Uma marcação e um bloqueio simultâneos no mesmo horário não ficam os dois gravados. **Verificar:** Teste automático com duas conexões ao PostgreSQL. Só um dos dois é gravado.

## Requisitos

### RF-12

O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda.

**Critérios de aceite**

- Dado um fisioterapeuta com férias marcadas, quando ele bloqueia esses dias, então nenhum horário deles é oferecido aos pacientes.
- Dado que Carla está usando o sistema, quando ela bloqueia horários, então só a agenda de Carla muda.

## Notas para o agente

- A PA-09 pergunta o que acontece com as sessões já marcadas. Até a resposta, o bloqueio é recusado.
- A PA-07 pode dar ao fisioterapeuta a permissão de remarcar os pacientes dele.
- Antes de abrir a todos os pacientes, confira a lista de pendências. São o limite de faltas preenchido, as três ADRs propostas respondidas, os modelos da Meta aprovados e a restauração testada.

_Gerado pelo Lintel de roadmap.yaml._
