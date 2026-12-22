# Fase 2: Cancelamento e agenda dos quatro em uma tela

Estado: não iniciada  
Depende de: 1  
ADRs: [0001](../adr/0001-montar-todas-as-telas-em-uma-unica-aplicacao-django.md), [0002](../adr/0002-impedir-no-postgresql-dois-usos-do-mesmo-horario.md), [0003](../adr/0003-calcular-saldo-da-guia-e-faltas-a-partir-das-sessoes.md), [0007](../adr/0007-dar-uma-conta-individual-a-cada-pessoa-da-equipe.md)

## Objetivo

O paciente cancela pelo link e o horário volta a ficar livre. A recepção vê e marca as quatro agendas em uma única tela.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-10.** Criar a função única de cancelamento, que grava a hora do pedido, libera o horário e registra falta quando faltam menos de 24 horas para a sessão.
- [ ] **T-12.** Criar a tela da agenda do dia com os quatro fisioterapeutas lado a lado e a situação de cada horário.

### Onda 2 (em paralelo)

- [ ] **T-11.** Acrescentar o cancelamento às telas do link, com o aviso de que com menos de 24 horas conta como falta. (depois de T-10)
- [ ] **T-13.** Permitir que a recepção marque sessão na agenda, pela função única de marcação, para quem ligou ou não usa o link. (depois de T-12)
- [ ] **T-14.** Permitir que a recepção marque avaliação na agenda de qualquer fisioterapeuta, ocupando um horário igual ao da sessão. (depois de T-12)
- [ ] **T-15.** Permitir que a recepção cancele uma sessão pela agenda, para remarcar o paciente em outro horário. (depois de T-10, T-12)
- [ ] **T-16.** Criar a versão para impressão da agenda do dia, para a recepção usar se o sistema parar. (depois de T-12)

## Fica fora

- O total de faltas e o bloqueio da marcação pelo link, que são a fase 5. Aqui o cancelamento tardio só fica registrado como falta.
- O cancelamento pela resposta no WhatsApp, que é a fase 4 e completa a RN-03.
- O bloqueio de horários pelo fisioterapeuta, que é a fase 7.
- Um botão de remarcar no link. O paciente cancela e marca de novo.
- A atualização automática da agenda. A recepção recarrega a página.

## Entregáveis

- Cancelamento pelo link e agenda da recepção funcionando sobre os mesmos dados.
- Agenda do dia em versão para impressão.

## Pronto quando

- [ ] A sessão cancelada aparece como cancelada na agenda, e o horário volta a ser oferecido sem ação da recepção. **Verificar:** Teste automático que cancela uma sessão das 9h e confere o horário livre para outro paciente do mesmo fisioterapeuta.
- [ ] A regra das 24 horas vale no minuto exato. **Verificar:** Teste automático com relógio fixo. O cancelamento 23 h 59 min antes é falta, e o de 24 horas antes não é.
- [ ] A recepção vê os quatro fisioterapeutas do dia sem trocar de tela. **Verificar:** Entrar como recepção, escolher um dia com sessões dos quatro e conferir que todas aparecem na mesma tela, inclusive uma marcada pelo link.
- [ ] Um horário marcado pela recepção deixa de ser oferecido no link. **Verificar:** Teste automático que marca uma sessão e uma avaliação pela recepção e confere que os dois horários somem da lista do paciente.
- [ ] Só a recepção marca e cancela na agenda dos outros. **Verificar:** Teste automático que tenta as duas ações com uma conta só de fisioterapeuta. As duas são recusadas.
- [ ] O paciente cancela pelo celular sem zoom e sem rolar para os lados. **Verificar:** No navegador com 360 px de largura, cancelar uma sessão do começo ao fim e conferir que nenhum texto tem menos de 18 px.

## Requisitos

### RF-04

Quando o paciente escolher um horário livre, o sistema deve marcar a sessão nesse horário.

**Critérios de aceite**

- Dado um horário livre, quando o paciente o escolhe, então a sessão aparece na agenda do fisioterapeuta e o horário deixa de ser oferecido a outros pacientes.
- Dados dois pacientes que escolhem o mesmo horário ao mesmo tempo, quando os dois confirmam, então só um fica com a sessão e o outro é avisado de que o horário foi ocupado.

### RF-05

Quando o paciente pedir o cancelamento de uma sessão pelo link, o sistema deve cancelar a sessão.

**Critérios de aceite**

- Dada uma sessão marcada, quando o paciente a cancela pelo link, então ela aparece como cancelada na agenda.

### RF-06

Quando uma sessão for cancelada, o sistema deve liberar o horário para outros pacientes, sem ação da recepção.

**Critérios de aceite**

- Dada uma sessão marcada às 09:00, quando o paciente a cancela, então 09:00 volta a aparecer como livre para outro paciente do mesmo fisioterapeuta.

### RF-13

O sistema deve mostrar à recepção a agenda dos quatro fisioterapeutas no mesmo dia, em uma única tela.

**Critérios de aceite**

- Dado um dia escolhido, quando a recepção abre a agenda, então vê os horários dos quatro fisioterapeutas sem trocar de tela.

### RF-15

O sistema deve permitir que a recepção marque horários na agenda de qualquer fisioterapeuta.

**Critérios de aceite**

- Dado um paciente que ligou para a clínica, quando a recepção marca um horário livre para ele, então o horário aparece ocupado na agenda e deixa de ser oferecido no link.

### RN-03

Cancelamento com menos de 24 horas de antecedência conta como falta.

**Critérios de aceite**

- Um cancelamento feito 23 h 59 min antes da sessão é registrado como falta.
- Um cancelamento feito 24 horas ou mais antes da sessão não é registrado como falta.

### RNF-01

As telas do link devem funcionar no celular.

**Critérios de aceite**

- No navegador de um celular, o paciente marca e cancela uma sessão do começo ao fim, sem precisar de computador.

### RNF-02

As telas do link devem usar letra grande.

**Critérios de aceite**

- Nenhum texto das telas do link é menor que o tamanho mínimo aprovado pela clínica na PA-14.

### RNF-03

As telas do link devem caber em celular com tela de 360 px de largura.

**Critérios de aceite**

- Em uma tela de 360 px de largura, o paciente marca e cancela uma sessão sem rolar para os lados e sem dar zoom.

### RNF-04

O texto das telas do link deve ter no mínimo 18 px.

**Critérios de aceite**

- Nenhum texto das telas do link tem menos de 18 px.

## Notas para o agente

- A PA-13 pergunta se o paciente pode remarcar pelo link. Até a resposta, ele cancela e marca de novo.
- A PA-07 pergunta se o fisioterapeuta pode remarcar. Até a resposta, só a recepção remarca. Deixe isso como uma permissão fácil de mudar.
- A PA-11 pergunta se a recepção vai marcar no sistema as avaliações e as sessões de quem liga. A resposta pode dispensar T-14.
- Os requisitos não dizem se conta como falta a sessão que a própria clínica cancela com menos de 24 horas. Pergunte à clínica antes de T-15. Até a resposta, a RN-03 vale para todo cancelamento.
- A fase 4 chama a mesma função de cancelamento, com a hora em que o paciente respondeu. Receba a hora como parâmetro.

_Gerado pelo Lintel de roadmap.yaml._
