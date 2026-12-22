# Fase 4: Lembrete e resposta pelo WhatsApp

Estado: não iniciada  
Depende de: 3  
ADRs: [0002](../adr/0002-impedir-horarios-sobrepostos-com-uma-restricao-de-exclusao.md), [0003](../adr/0003-calcular-as-faltas-e-o-saldo-da-guia-a-partir-das-sessoes.md), [0006](../adr/0006-enviar-os-lembretes-a-partir-de-uma-tabela-no-postgresql.md), [0007](../adr/0007-usar-a-api-oficial-do-whatsapp-com-um-numero-dedicado.md)

## Objetivo

O paciente recebe o lembrete na véspera e confirma ou cancela a sessão respondendo ali mesmo.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-23.** Configurar a WhatsApp Cloud API com o número dedicado e o modelo de lembrete aprovado, com data, horário e os botões Confirmo e Cancelo.
- [ ] **T-24.** Permitir que a recepção registre no cadastro que o paciente aceitou receber mensagens.
- [ ] **T-27.** Criar o endereço que recebe as respostas da Meta, confere a assinatura e ignora mensagens repetidas.

### Onda 2

- [ ] **T-25.** Criar a tabela de lembretes, que aceita um só registro por sessão, e a rotina que a preenche com as sessões marcadas para o dia seguinte. (depois de T-24)

### Onda 3 (em paralelo)

- [ ] **T-26.** Enviar os lembretes pendentes a partir das 7h da véspera, horário configurável, e tentar de novo até o fim do dia quando o envio falhar. (depois de T-23, T-25)
- [ ] **T-28.** Tratar os botões e os textos "confirmo" e "cancelo", confirmando a sessão ou chamando a operação de cancelamento da fase 3. Com mais de um lembrete em aberto, pedir o toque no botão. (depois de T-25, T-27)

### Onda 4

- [ ] **T-29.** Mostrar na agenda da recepção quais sessões estão confirmadas. (depois de T-28)

## Fica fora

- Envio do link pessoal pelo sistema. A recepção o envia ao paciente.
- Outros tipos de mensagem automática.

## Entregáveis

- Lembrete enviado sozinho na véspera, com a resposta refletida na agenda.

## Pronto quando

- [ ] O lembrete chega na véspera com a data e o horário da sessão. **Verificar:** Marcar uma sessão para o dia seguinte, com um telefone de teste, e rodar a rotina depois das 7h. A mensagem chega com os dados certos e os dois botões.
- [ ] Confirmar pelo WhatsApp muda a sessão para confirmada. **Verificar:** Tocar em Confirmo no telefone de teste e recarregar a agenda. Um teste automático cobre também o texto "confirmo".
- [ ] Cancelar pelo WhatsApp libera o horário e segue a regra das 24 horas. **Verificar:** Teste automático que envia a resposta de cancelamento a 23 h e a 24 h da sessão. Nos dois casos o horário fica livre, e só o primeiro registra falta.
- [ ] Uma resposta repetida ou sem assinatura válida não muda nada. **Verificar:** Teste automático que envia a mesma mensagem duas vezes e outra com assinatura errada. A primeira vale, e as demais não alteram a sessão.
- [ ] Uma falha de envio não perde o lembrete nem cria outro. **Verificar:** Teste automático que faz a API falhar, reinicia a rotina e roda de novo. Há um registro por sessão, e ele termina como enviado.

## Requisitos

### RF-06

Quando uma sessão for cancelada, o sistema deve liberar o horário para outros pacientes, sem ação da recepção.

**Critérios de aceite**

- Dada uma sessão marcada às 09:00, quando o paciente a cancela, então 09:00 volta a aparecer como livre para outro paciente do mesmo fisioterapeuta.

### RF-07

Quando chegar o dia anterior a uma sessão marcada, o sistema deve enviar um lembrete ao paciente pelo WhatsApp, sem ação da recepção.

**Critérios de aceite**

- Dada uma sessão marcada para quinta-feira, quando chega a quarta-feira, então o paciente recebe um lembrete no WhatsApp com a data e o horário da sessão.

### RF-08

Quando o paciente responder ao lembrete que confirma, o sistema deve registrar a sessão como confirmada.

**Critérios de aceite**

- Dado um lembrete recebido, quando o paciente responde "confirmo" no WhatsApp, então a sessão aparece como confirmada na agenda.

### RF-09

Quando o paciente responder ao lembrete que cancela, o sistema deve cancelar a sessão.

**Critérios de aceite**

- Dado um lembrete recebido, quando o paciente responde "cancelo" no WhatsApp, então a sessão aparece como cancelada e o horário volta a ficar livre.

### RN-03

Cancelamento com menos de 24 horas de antecedência conta como falta.

**Critérios de aceite**

- Um cancelamento feito 23 h 59 min antes da sessão é registrado como falta.
- Um cancelamento feito 24 horas ou mais antes da sessão não é registrado como falta.

## Notas para o agente

- O número dedicado e a aprovação do modelo dependem da clínica e da Meta. Enquanto não saem, as tarefas de código podem andar com uma API simulada.
- O cancelamento pelo lembrete com menos de 24 horas conta como falta, por suposição (PA-08).
- Uma queda logo após o envio, antes de gravar, pode repetir a mensagem. A ADR 0006 aceita esse caso raro.
- O lembrete leva só data e horário, sem informação de saúde.
- Os requisitos não dizem o que fazer com a sessão marcada para o dia seguinte depois do primeiro envio da véspera. A rotina periódica a encontra e envia no mesmo dia.

_Gerado pelo Lintel de roadmap.yaml._
