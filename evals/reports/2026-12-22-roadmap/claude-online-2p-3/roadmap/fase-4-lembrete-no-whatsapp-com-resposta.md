# Fase 4: Lembrete no WhatsApp com resposta

Estado: não iniciada  
Depende de: 2, 3  
ADRs: [0004](../adr/0004-guardar-os-lembretes-numa-tabela-e-envia-los-pela-propria.md), [0005](../adr/0005-usar-a-api-oficial-do-whatsapp-com-um-numero-proprio-do.md), [0008](../adr/0008-hospedar-a-aplicacao-e-o-banco-no-fly-io-em-sao-paulo.md)

## Objetivo

O paciente recebe o lembrete na véspera e confirma ou cancela ali mesmo. A agenda da recepção mostra a resposta.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-25.** Criar a tabela de mensagens, com tentativas, resultado, identificador do WhatsApp e a regra de um só lembrete por sessão.
- [ ] **T-28.** Criar o endereço que recebe os avisos do WhatsApp, confere a assinatura e ignora repetições.

### Onda 2 (em paralelo)

- [ ] **T-26.** Criar a rotina que roda a cada minuto e, a partir das 8h, cria e reserva com SKIP LOCKED os lembretes das sessões de amanhã. (depois de T-25)
- [ ] **T-29.** Tratar os botões Confirmo e Cancelo, achando a sessão pelo identificador do lembrete e avisando o paciente quando o cancelamento contar como falta. (depois de T-25, T-28)
- [ ] **T-31.** Mostrar na agenda da recepção as sessões confirmadas e as que tiveram falha no lembrete. (depois de T-25)

### Onda 3 (em paralelo)

- [ ] **T-27.** Enviar cada lembrete reservado pela Cloud API, gravar o resultado e tentar de novo se falhar. (depois de T-26)
- [ ] **T-30.** Tratar a resposta digitada, que só vale se for clara e houver um único lembrete aberto no número. Nos outros casos, pedir para tocar no botão ou ligar para a recepção. (depois de T-29)

## Fica fora

- Marcar sessão conversando pelo WhatsApp. A marcação é só pelo link ou pela recepção.
- Envio do link pessoal, que já funciona desde a fase 2 e não usa a tabela de mensagens.

## Entregáveis

- Lembretes saindo sozinhos do sistema publicado.
- Respostas do paciente refletidas na agenda da recepção.

## Pronto quando

- [ ] O lembrete chega na véspera com a data e o horário, e o botão atualiza a sessão. **Verificar:** Passo a passo no sistema publicado: marcar duas sessões para amanhã, para dois pacientes com celulares de teste, esperar os lembretes depois das 8h, tocar em Confirmo num e em Cancelo no outro. A agenda mostra uma confirmada e outra cancelada, com o horário livre.
- [ ] Cada sessão recebe um só lembrete, e nenhum sai antes das 8h. **Verificar:** Teste automático com relógio controlado que roda a rotina às 7h59 e várias vezes depois das 8h, e conta um envio por sessão.
- [ ] Um reinício não perde lembrete. **Verificar:** Teste automático que cria um lembrete pendente, reinicia a rotina e confere o envio.
- [ ] Depois de todas as tentativas falharem, a recepção vê a falha na agenda. **Verificar:** Teste automático que simula erro do WhatsApp em todas as tentativas e confere a marca na agenda.
- [ ] Dois pacientes no mesmo celular não têm as respostas trocadas. **Verificar:** Teste automático com dois lembretes abertos no mesmo número. O botão altera só a sessão certa, e a palavra digitada não altera nenhuma.
- [ ] As palavras confirmo e cancelo digitadas funcionam quando há um só lembrete aberto. **Verificar:** Teste automático que envia cada palavra e confere a situação da sessão.
- [ ] Aviso com assinatura inválida ou repetido não altera nada. **Verificar:** Teste automático que envia os dois casos e compara a sessão antes e depois.
- [ ] O cancelamento pelo lembrete com menos de 24 horas conta como falta e avisa o paciente. **Verificar:** Teste automático com hora da resposta a 23 h 59 min da sessão, que confere a falta e a mensagem enviada.

## Requisitos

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

- O lembrete depende do modelo aprovado pela Meta, pedido na T-14 da fase 2.
- A PA-08 pergunta se cancelar pelo lembrete com menos de 24 horas conta como falta. A suposição é que sim.
- O envio a partir das 8h também é suposição. Deixe o horário numa configuração.
- O número de tentativas e o intervalo entre elas não foram definidos. Pergunte antes da T-27.
- Se a aplicação cair entre o envio e a gravação, o lembrete pode sair duas vezes. A ADR 0004 aceita isso.
- A ADR 0008 está como proposta. A rotina depende de o processo ficar sempre ligado, seja qual for a hospedagem.

_Gerado pelo Lintel de roadmap.yaml._
