# Fase 4: Lembrete na véspera com resposta pelo WhatsApp

Estado: não iniciada  
Depende de: 2, 3  
ADRs: [0004](../adr/0004-trocar-mensagens-com-o-paciente-pela-whatsapp-cloud-api-da.md), [0005](../adr/0005-enviar-os-lembretes-por-uma-tarefa-agendada-a-cada-10.md), [0008](../adr/0008-hospedar-a-aplicacao-os-lembretes-e-o-banco-no-render-em.md)

## Objetivo

O paciente recebe um lembrete no dia anterior e confirma ou cancela a sessão na própria conversa.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-26.** Criar o registro de lembrete, um só por sessão, com a situação do envio e o número de tentativas.
- [ ] **T-29.** Criar o webhook que recebe os avisos da Meta, confere a assinatura e descarta repetidos pelo ID da mensagem.

### Onda 2 (em paralelo)

- [ ] **T-27.** Criar o comando que busca as sessões do dia seguinte sem lembrete enviado, envia o modelo com data, horário e botões, e grava o resultado. (depois de T-26)
- [ ] **T-30.** Tratar os botões Confirmo e Cancelo, que levam pelo ID do lembrete à sessão certa e a confirmam ou cancelam. (depois de T-26, T-29)
- [ ] **T-32.** Mostrar na agenda a sessão confirmada e incluir os lembretes com falha na lista da recepção. (depois de T-26)

### Onda 3 (em paralelo)

- [ ] **T-28.** Agendar o comando no Render a cada 10 minutos, com a hora de início do envio em configuração. (depois de T-27)
- [ ] **T-31.** Aceitar as palavras digitadas "confirmo" e "cancelo" quando só há uma sessão possível. (depois de T-30)

## Fica fora

- A contagem de faltas e o limite, que são a fase 5.
- Conversa livre pelo WhatsApp. O sistema só entende a confirmação e o cancelamento.
- A marcação de sessão pelo WhatsApp.

## Entregáveis

- Tarefa de lembretes rodando na hospedagem.
- Resposta do paciente refletida na agenda.

## Pronto quando

- [ ] A sessão de quinta-feira gera um lembrete na quarta-feira, com data e horário. **Verificar:** Teste automático com relógio fixo e Meta simulada. Depois, marcar uma sessão para o dia seguinte e receber o lembrete no celular de teste.
- [ ] Rodar a tarefa de novo não repete lembrete já gravado como enviado, e uma falha é tentada na execução seguinte. **Verificar:** Teste automático que roda o comando duas vezes após um sucesso e duas vezes após um erro simulado, e conta os envios.
- [ ] Confirmar pelo botão ou pela palavra deixa a sessão confirmada na agenda. **Verificar:** Teste automático com os dois formatos de aviso. No celular de teste, tocar em Confirmo e conferir a agenda.
- [ ] Cancelar pelo botão ou pela palavra cancela a sessão e libera o horário. **Verificar:** Teste automático com os dois formatos, que confere a sessão cancelada e o horário livre para outro paciente.
- [ ] O prazo de 24 horas conta pela hora em que o paciente respondeu, não pela hora em que o aviso chegou. **Verificar:** Teste automático com um aviso atrasado, cuja resposta foi dada 24 horas antes da sessão. A sessão é cancelada sem falta.
- [ ] Avisos falsos ou repetidos não mudam a agenda. **Verificar:** Teste automático que envia um aviso com assinatura errada e um aviso válido duas vezes. O primeiro é recusado, e o segundo só tem efeito uma vez.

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

- A ADR 0004 está como proposta e depende de a clínica aceitar o segundo número. A ADR 0008, da hospedagem, também está como proposta.
- A PA-08 pergunta se cancelar pela resposta com menos de 24 horas conta como falta. Até a resposta, conta, e o texto do lembrete avisa isso.
- A arquitetura não define quantas tentativas fazer nem a hora exata de início do envio. Deixe as duas em configuração e peça os valores à clínica.
- O modelo do lembrete precisa da aprovação da Meta.
- Se a tarefa cair entre enviar e gravar, o paciente pode receber o lembrete duas vezes. A ADR 0005 aceita isso.
- Confira o fuso do agendador da hospedagem. A véspera é calculada no horário de Brasília.
- Para a sessão das 7h, um lembrete enviado depois das 7h já chega com menos de 24 horas.
- A Meta reenvia por até 7 dias os avisos não recebidos. Uma resposta antiga não pode mudar uma sessão que já passou.

_Gerado pelo Lintel de roadmap.yaml._
