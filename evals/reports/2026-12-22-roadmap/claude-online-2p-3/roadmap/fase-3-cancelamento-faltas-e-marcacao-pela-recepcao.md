# Fase 3: Cancelamento, faltas e marcação pela recepção

Estado: não iniciada  
Depende de: 1  
ADRs: [0001](../adr/0001-construir-uma-aplicacao-so-com-paginas-montadas-no-servidor.md), [0002](../adr/0002-garantir-um-so-ocupante-por-horario-com-indice-unico-no.md), [0003](../adr/0003-conferir-saldo-da-guia-e-faltas-na-mesma-transacao-da.md), [0006](../adr/0006-identificar-o-paciente-por-um-link-pessoal.md), [0007](../adr/0007-dar-a-cada-pessoa-da-equipe-uma-conta-individual-com-papel.md)

## Objetivo

O paciente cancela pelo link e o horário volta a ficar livre. A recepção marca por quem liga, registra faltas, e quem falta demais só marca com ela.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-18.** Criar o cancelamento de sessão, que libera o horário e marca falta quando restam menos de 24 horas.
- [ ] **T-20.** Criar a marcação de sessão pela recepção na agenda de qualquer fisioterapeuta, usando a mesma transação do link.
- [ ] **T-22.** Criar a ação da recepção que registra o não comparecimento numa sessão cujo horário já passou.
- [ ] **T-23.** Criar a configuração do limite de faltas e recusar a marcação pelo link de quem o atingiu, com orientação para procurar a recepção.

### Onda 2 (em paralelo)

- [ ] **T-19.** Incluir nas telas do link o botão de cancelar, com aviso antes de confirmar quando o cancelamento conta como falta. (depois de T-18)
- [ ] **T-21.** Criar a remarcação pela recepção, que cancela a sessão atual e grava a nova na mesma transação. (depois de T-18, T-20)
- [ ] **T-24.** Mostrar à recepção o total de faltas do paciente e permitir liberá-lo, o que recomeça a contagem. (depois de T-23)

## Fica fora

- Cancelamento pela resposta ao lembrete, que é a fase 4.
- Efeito da falta no saldo do convênio, que é a fase 5.
- Cobrança da falta, que a recepção resolve fora do sistema (RN-09).
- Remarcação direta pelo link. O paciente cancela e marca de novo.

## Entregáveis

- Cancelamento nas telas do link.
- Marcação, remarcação, faltas e liberação nas telas da recepção.

## Pronto quando

- [ ] O horário cancelado volta a ser oferecido sem ação da recepção. **Verificar:** Teste automático que cancela pelo link a sessão das 9h de um paciente de Bruno e confere que outro paciente de Bruno vê 9h livre.
- [ ] O prazo de 24 horas é aplicado no limite exato. **Verificar:** Teste automático com cancelamentos a 23 h 59 min e a 24 h da sessão. Só o primeiro vira falta, e os dois liberam o horário.
- [ ] A sessão marcada pela recepção ocupa o horário no link. **Verificar:** Teste automático que marca pela recepção e confere que o horário sumiu dos livres do link.
- [ ] O não comparecimento aumenta o total de faltas em 1 e não gera cobrança. **Verificar:** Passo a passo na tela: registrar o não comparecimento numa sessão passada e conferir o total de faltas do paciente. Nenhuma tela mostra valor a pagar.
- [ ] O limite de faltas bloqueia só o link. **Verificar:** Teste automático com limite de exemplo. Com uma falta a menos, o link aceita. No limite, o link recusa e a recepção consegue marcar. Depois da liberação, o link aceita.
- [ ] Uma remarcação para horário ocupado não perde a sessão original. **Verificar:** Teste automático que remarca para um horário ocupado e confere que a sessão antiga continua ativa.

## Requisitos

### RF-05

Quando o paciente pedir o cancelamento de uma sessão pelo link, o sistema deve cancelar a sessão.

**Critérios de aceite**

- Dada uma sessão marcada, quando o paciente a cancela pelo link, então ela aparece como cancelada na agenda.

### RF-06

Quando uma sessão for cancelada, o sistema deve liberar o horário para outros pacientes, sem ação da recepção.

**Critérios de aceite**

- Dada uma sessão marcada às 09:00, quando o paciente a cancela, então 09:00 volta a aparecer como livre para outro paciente do mesmo fisioterapeuta.

### RF-15

O sistema deve permitir que a recepção marque horários na agenda de qualquer fisioterapeuta.

**Critérios de aceite**

- Dado um paciente que ligou para a clínica, quando a recepção marca um horário livre para ele, então o horário aparece ocupado na agenda e deixa de ser oferecido no link.

### RF-16

O sistema deve permitir que a recepção registre que o paciente não compareceu à sessão.

**Critérios de aceite**

- Dada uma sessão cujo horário já passou, quando a recepção registra que o paciente não veio, então o total de faltas dele aumenta em 1.

### RN-03

Cancelamento com menos de 24 horas de antecedência conta como falta.

**Critérios de aceite**

- Um cancelamento feito 23 h 59 min antes da sessão é registrado como falta.
- Um cancelamento feito 24 horas ou mais antes da sessão não é registrado como falta.

### RN-04

Não comparecer à sessão conta como falta.

**Critérios de aceite**

- Dada uma sessão marcada e não cancelada, quando o paciente não vem, então ela é registrada como falta.

### RN-05

O paciente que atingir o limite de faltas só pode marcar sessão pela recepção.

**Critérios de aceite**

- Dado um paciente que atingiu o limite de faltas definido pela clínica, quando ele tenta marcar pelo link, então o sistema recusa e orienta a procurar a recepção.
- Dado um paciente com uma falta a menos que o limite, quando ele marca pelo link, então o sistema aceita.

### RN-09

A cobrança da falta é resolvida pela recepção, fora do sistema.

**Critérios de aceite**

- Quando uma falta é registrada, o sistema não gera cobrança.

## Notas para o agente

- A PA-01 pergunta se o limite é de três ou quatro faltas. Não fixe o valor no código. A clínica precisa preenchê-lo antes do uso.
- A PA-02 pergunta em que período as faltas contam. A suposição é que a contagem recomeça quando a recepção libera o paciente.
- A PA-07 e a PA-12 perguntam se o fisioterapeuta pode remarcar e registrar falta. A suposição é que só a recepção faz os dois.
- A PA-13 pergunta se o paciente pode remarcar pelo link. A suposição é que ele cancela e marca de novo.
- Não foi definido se uma remarcação feita pela recepção com menos de 24 horas conta como falta. Pergunte antes da T-21.
- A falta é uma marca separada da situação de cancelada. Não use uma situação única para as duas.
- O cancelamento recebe a hora do pedido como dado, porque a fase 4 usa a hora da resposta no WhatsApp.

_Gerado pelo Lintel de roadmap.yaml._
