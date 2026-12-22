# Fase 2: Agenda e cadastro da recepção

Estado: não iniciada  
Depende de: 1  
ADRs: [0001](../adr/0001-construir-uma-aplicacao-web-unica-com-paginas-montadas-no.md), [0002](../adr/0002-impedir-horarios-sobrepostos-com-uma-restricao-de-exclusao.md), [0003](../adr/0003-calcular-as-faltas-e-o-saldo-da-guia-a-partir-das-sessoes.md), [0004](../adr/0004-identificar-o-paciente-por-um-link-pessoal.md), [0005](../adr/0005-dar-a-cada-pessoa-da-equipe-uma-conta-e-um-perfil.md)

## Objetivo

A recepção entra com a própria conta, marca e registra a avaliação, envia o link ao paciente e vê as quatro agendas do dia numa tela só.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-09.** Criar as contas da equipe com os perfis de recepção e de fisioterapeuta, senha de pelo menos 15 caracteres guardada com Argon2id, e a tela de entrada.

### Onda 2 (em paralelo)

- [ ] **T-10.** Montar a tela em que a recepção cadastra o paciente. (depois de T-09)
- [ ] **T-15.** Montar a tela com a agenda dos quatro fisioterapeutas no dia escolhido. (depois de T-09)

### Onda 3 (em paralelo)

- [ ] **T-11.** Permitir que a recepção marque a avaliação de um paciente na agenda de qualquer fisioterapeuta, ocupando 60 minutos. (depois de T-10)
- [ ] **T-14.** Permitir que a recepção gere, copie e cancele o link pessoal do paciente. (depois de T-10)

### Onda 4

- [ ] **T-12.** Permitir que a recepção registre a avaliação e defina o fisioterapeuta do paciente. (depois de T-11)

### Onda 5 (em paralelo)

- [ ] **T-13.** Recusar no link a marcação de quem não tem avaliação registrada e orientar a procurar a recepção. (depois de T-12)
- [ ] **T-16.** Permitir que a recepção marque uma sessão para quem ligou, em qualquer agenda. (depois de T-12, T-15)

## Fica fora

- Cancelar, remarcar e registrar faltas, que são a fase 3.
- Guia e saldo do convênio, que são a fase 5.
- Agenda e bloqueio do fisioterapeuta, que são a fase 6.
- Segundo fator no login, que nenhum requisito pede.
- Prontuário, que fica no outro sistema da clínica.

## Entregáveis

- Telas de entrada, cadastro, avaliação, link pessoal e agenda do dia.

## Pronto quando

- [ ] O fisioterapeuta definido na avaliação aparece no cadastro do paciente. **Verificar:** Registrar a avaliação de um paciente com Bruno, salvar e reabrir o cadastro. Bruno aparece como o fisioterapeuta dele.
- [ ] Quem não tem avaliação registrada não marca pelo link. **Verificar:** Teste automático que envia a marcação de um paciente sem avaliação e recebe a recusa com a orientação. Depois do registro, a mesma marcação é aceita.
- [ ] A recepção vê as quatro agendas sem trocar de tela. **Verificar:** Marcar uma sessão para cada fisioterapeuta no mesmo dia, uma delas pelo link, e abrir a agenda desse dia. As quatro aparecem.
- [ ] Um horário marcado pela recepção deixa de ser oferecido no link. **Verificar:** Teste automático que marca 09:00 pela recepção e confere que 09:00 não está na lista do link.
- [ ] Um link cancelado não dá mais acesso. **Verificar:** Teste automático que cancela o link e repete o acesso com o código e com o cookie obtido antes. Os dois são recusados.
- [ ] O perfil de fisioterapeuta não usa as funções da recepção. **Verificar:** Teste automático que envia cadastro, avaliação e marcação com uma conta de fisioterapeuta. O servidor recusa todos.

## Requisitos

### RF-02

Quando a recepção registrar a avaliação, o sistema deve gravar o fisioterapeuta que ela definiu para o paciente.

**Critérios de aceite**

- Dado um paciente em avaliação, quando a recepção escolhe Bruno e salva, então Bruno aparece como o fisioterapeuta desse paciente.

### RF-04

Quando o paciente escolher um horário livre, o sistema deve marcar a sessão nesse horário.

**Critérios de aceite**

- Dado um horário livre, quando o paciente o escolhe, então a sessão aparece na agenda do fisioterapeuta e o horário deixa de ser oferecido a outros pacientes.
- Dados dois pacientes que escolhem o mesmo horário ao mesmo tempo, quando os dois confirmam, então só um fica com a sessão e o outro é avisado de que o horário foi ocupado.

### RF-13

O sistema deve mostrar à recepção a agenda dos quatro fisioterapeutas no mesmo dia, em uma única tela.

**Critérios de aceite**

- Dado um dia escolhido, quando a recepção abre a agenda, então vê os horários dos quatro fisioterapeutas sem trocar de tela.

### RF-14

Quando o paciente abrir o link, o sistema deve identificar quem ele é antes de mostrar ou alterar as sessões dele.

**Critérios de aceite**

- Dada uma pessoa não identificada, quando ela abre o link, então não vê nem altera sessão de nenhum paciente.

### RF-15

O sistema deve permitir que a recepção marque horários na agenda de qualquer fisioterapeuta.

**Critérios de aceite**

- Dado um paciente que ligou para a clínica, quando a recepção marca um horário livre para ele, então o horário aparece ocupado na agenda e deixa de ser oferecido no link.

### RN-01

A avaliação é marcada só pela recepção, e o paciente só marca sessões pelo link depois dela.

**Critérios de aceite**

- Dado um paciente sem avaliação registrada, quando ele tenta marcar uma sessão pelo link, então o sistema recusa e orienta a procurar a recepção.
- O link não oferece a opção de marcar avaliação.

### RN-12

O prontuário do paciente fica no outro sistema que a clínica já usa.

**Critérios de aceite**

- Nenhuma tela do sistema tem campo de prontuário.

## Notas para o agente

- A arquitetura supôs que a recepção marca avaliações e sessões de quem liga (PA-11). Confirme com a clínica.
- As ADRs não dizem quem cria a primeira conta nem como se recupera uma senha. Pergunte antes da T-09.
- O link gerado por comando na fase 1 passa a ser gerado pela tela da recepção. A ADR 0004 continua como proposta (PA-10).
- A agenda só mostra marcações novas quando a página é recarregada. Isso é esperado, pela ADR 0001.

_Gerado pelo Lintel de roadmap.yaml._
