# Fase 6: Fisioterapeuta bloqueia a própria agenda

Estado: não iniciada  
Depende de: 1, 3  
ADRs: [0002](../adr/0002-garantir-um-so-ocupante-por-horario-com-indice-unico-no.md), [0007](../adr/0007-dar-a-cada-pessoa-da-equipe-uma-conta-individual-com-papel.md)

## Objetivo

O fisioterapeuta bloqueia férias, cursos e outros horários, e eles deixam de ser oferecidos aos pacientes.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-37.** Montar a tela em que o fisioterapeuta vê a própria agenda.
- [ ] **T-38.** Criar o bloqueio de um horário ou de um período, com uma linha de agenda por hora e só na agenda de quem está usando.

### Onda 2

- [ ] **T-39.** Manter as sessões já marcadas no período bloqueado, informar o fisioterapeuta e avisar a recepção na agenda. (depois de T-38)

## Fica fora

- Remarcação de paciente pelo fisioterapeuta, que depende da resposta à PA-07.
- Cancelamento automático das sessões que caem no período bloqueado.

## Entregáveis

- Tela da agenda do fisioterapeuta, com o bloqueio.
- Aviso à recepção sobre as sessões que ficaram no período.

## Pronto quando

- [ ] Dias bloqueados não são oferecidos aos pacientes. **Verificar:** Passo a passo na tela: entrar como Carla, bloquear dois dias, abrir o link de um paciente dela e conferir que esses dias não têm horário.
- [ ] O bloqueio só muda a agenda de quem o fez. **Verificar:** Teste automático que, com a conta de Carla, tenta bloquear a agenda de Bruno e espera recusa do servidor.
- [ ] Uma sessão já marcada no período continua ativa, e a recepção é avisada. **Verificar:** Teste automático que bloqueia um dia com uma sessão às 9h e confere a sessão ativa, as outras horas bloqueadas e o aviso na agenda da recepção.

## Requisitos

### RF-12

O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda.

**Critérios de aceite**

- Dado um fisioterapeuta com férias marcadas, quando ele bloqueia esses dias, então nenhum horário deles é oferecido aos pacientes.
- Dado que Carla está usando o sistema, quando ela bloqueia horários, então só a agenda de Carla muda.

## Notas para o agente

- A PA-09 pergunta o que acontece com as sessões já marcadas. A suposição é que elas ficam e a recepção resolve.
- O bloqueio não cabe no horário de uma sessão ativa. Se ela for cancelada depois, o horário volta a ser oferecido no meio do período bloqueado. A arquitetura não decidiu como evitar isso. Pergunte antes da T-39.
- Nenhum requisito fala em desfazer um bloqueio. Pergunte se a clínica precisa disso.

_Gerado pelo Lintel de roadmap.yaml._
