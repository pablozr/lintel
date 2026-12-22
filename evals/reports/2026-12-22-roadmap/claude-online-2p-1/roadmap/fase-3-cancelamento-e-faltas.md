# Fase 3: Cancelamento e faltas

Estado: não iniciada  
Depende de: 2  
ADRs: [0002](../adr/0002-impedir-horarios-sobrepostos-com-uma-restricao-de-exclusao.md), [0003](../adr/0003-calcular-as-faltas-e-o-saldo-da-guia-a-partir-das-sessoes.md), [0004](../adr/0004-identificar-o-paciente-por-um-link-pessoal.md), [0005](../adr/0005-dar-a-cada-pessoa-da-equipe-uma-conta-e-um-perfil.md)

## Objetivo

O paciente cancela pelo link, o horário volta a ficar livre na hora, e quem atinge o limite de faltas só marca pela recepção.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-17.** Criar uma operação única de cancelamento, que libera o horário e registra falta quando faltam menos de 24 horas para a sessão.
- [ ] **T-20.** Permitir que a recepção registre que o paciente não veio a uma sessão cujo horário já passou, e corrija esse registro.

### Onda 2 (em paralelo)

- [ ] **T-18.** Permitir que o paciente cancele a própria sessão pelo link, com um botão. (depois de T-17)
- [ ] **T-19.** Permitir que a recepção cancele e remarque sessões de qualquer agenda. (depois de T-17)
- [ ] **T-21.** Calcular o total de faltas a partir das sessões, desde a última vez que a recepção zerou, e mostrá-lo no cadastro com a opção de zerar. (depois de T-17, T-20)

### Onda 3

- [ ] **T-22.** Criar o valor configurável do limite de faltas e recusar no link a marcação de quem o atingiu, orientando a procurar a recepção. (depois de T-21)

## Fica fora

- Cancelar pela resposta ao lembrete, que é a fase 4.
- Remarcar pelo link. O paciente cancela e marca de novo, até a resposta à PA-13.
- Cobrança da falta, que a recepção resolve fora do sistema.

## Entregáveis

- Cancelamento pelo link e pela recepção, registro de faltas e limite configurável.

## Pronto quando

- [ ] Um horário cancelado pelo paciente volta a ser oferecido sem ação da recepção. **Verificar:** Teste automático que cancela pelo link uma sessão das 09:00. Ela aparece como cancelada na agenda, e outro paciente do mesmo fisioterapeuta vê 09:00 livre e consegue marcar.
- [ ] O cancelamento só conta como falta com menos de 24 horas de antecedência. **Verificar:** Teste automático com o relógio fixado. A 23 h 59 min da sessão registra falta. A 24 h exatas, não registra.
- [ ] Registrar que o paciente não veio aumenta o total de faltas em 1 e não gera cobrança. **Verificar:** Registrar a falta numa sessão passada e conferir o total no cadastro antes e depois. Nenhuma cobrança aparece.
- [ ] O limite de faltas barra só a marcação pelo link. **Verificar:** Teste automático com um limite de exemplo. Com uma falta a menos, o link aceita. No limite, o link recusa e a recepção consegue marcar. Depois de zerar, o link volta a aceitar.
- [ ] O paciente marca e cancela pelo celular do começo ao fim. **Verificar:** Em 360 px de largura, marcar e cancelar uma sessão sem rolar para os lados e sem zoom.

## Requisitos

### RF-05

Quando o paciente pedir o cancelamento de uma sessão pelo link, o sistema deve cancelar a sessão.

**Critérios de aceite**

- Dada uma sessão marcada, quando o paciente a cancela pelo link, então ela aparece como cancelada na agenda.

### RF-06

Quando uma sessão for cancelada, o sistema deve liberar o horário para outros pacientes, sem ação da recepção.

**Critérios de aceite**

- Dada uma sessão marcada às 09:00, quando o paciente a cancela, então 09:00 volta a aparecer como livre para outro paciente do mesmo fisioterapeuta.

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

### RNF-01

As telas do link devem funcionar no celular.

**Critérios de aceite**

- No navegador de um celular, o paciente marca e cancela uma sessão do começo ao fim, sem precisar de computador.

### RNF-03

As telas do link devem caber em celular com tela de 360 px de largura.

**Critérios de aceite**

- Em uma tela de 360 px de largura, o paciente marca e cancela uma sessão sem rolar para os lados e sem dar zoom.

## Notas para o agente

- Não fixe o limite em três nem em quatro. A clínica ainda vai responder (PA-01), e o link não abre aos pacientes sem esse valor.
- Contar as faltas desde a última vez que a recepção zerou é uma suposição (PA-02).
- Só a recepção remarca (PA-07) e registra faltas (PA-12). As duas são suposições a confirmar.
- Os requisitos não dizem se há falta quando é a clínica que cancela ou remarca com menos de 24 horas. Pergunte antes da T-19.
- A operação da T-17 será usada também pelo WhatsApp, na fase 4. Não a prenda à tela do link.

_Gerado pelo Lintel de roadmap.yaml._
