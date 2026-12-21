# Ata da reunião 2026-01-12-1000

## Resumo
Rafael e Marina levantaram como funciona o agendamento da Clínica Movimento para desenhar um sistema de marcação. Ficou decidido que o paciente marca por um link aberto no navegador do celular, e não por aplicativo de loja. O paciente só escolhe horário na agenda do fisioterapeuta que a recepção definiu na avaliação. Também foram definidas as regras de cancelamento, o lembrete pelo WhatsApp, o controle de sessões do convênio e o bloqueio de agenda pelo próprio fisioterapeuta. Ficaram em aberto o limite de faltas, a guia vencida e quem pode remarcar. Marina manda a lista de convênios até sexta, e Rafael manda um protótipo das telas na semana que vem.

## Contexto
- **Participantes:** Rafael (Você), que vai desenhar o sistema `00:11`; Marina, fisioterapeuta da Clínica Movimento `00:39`.
- **Como é hoje:** o agendamento é todo por WhatsApp e telefone. A recepcionista, Joana, perde umas duas horas por dia marcando e remarcando horário `00:21`. São quatro fisioterapeutas, cada um com a sua agenda `00:39`. A clínica abre de segunda a sexta, das 7h às 19h, e sábado das 8h ao meio-dia `00:48`. A sessão dura 50 minutos, com 10 minutos para arrumar a sala `00:59`. A maioria dos pacientes são senhoras de 60 a 70 anos que mal usam o WhatsApp `01:25`. A clínica perde horário quando o paciente cancela e a Joana esquece de liberar `03:56`. A Joana manda lembrete na véspera quando dá tempo `04:32`. Para ver as agendas, ela tem quatro cadernos abertos `06:03`.

## Decisões
- **D1.** O paciente marca por um link aberto no navegador do celular, sem instalar nada. O aplicativo de loja fica descartado. Marina `01:43`
- **D2.** O link precisa funcionar bem no celular e ter letra grande. Marina `01:48`
- **D3.** A avaliação continua sendo marcada pela recepção. Só depois dela o paciente marca as sessões. Marina `02:16`
- **D4.** A recepção define o fisioterapeuta na avaliação. O paciente só escolhe o horário, dentro da agenda daquele fisioterapeuta. Isso corrige a ideia anterior de o paciente escolher qualquer fisioterapeuta. Marina `02:52`
- **D5.** Cada paciente pode marcar no máximo uma sessão por dia. Marina `03:14`
- **D6.** Cancelamento com 24 horas ou mais de antecedência não tem custo. Com menos de 24 horas, ou se o paciente não vier, conta como falta. Marina `03:23`
- **D7.** A cobrança da falta (particular cobra, convênio conta como sessão usada) fica com a recepção e não entra no sistema agora. Marina `03:41`
- **D8.** Quando o paciente cancela pelo link, o horário volta a ficar livre. Marina `03:56`
- **D9.** O sistema manda sozinho um lembrete pelo WhatsApp na véspera, e o paciente responde ali mesmo se confirma ou cancela. Marina `04:32`
- **D10.** O paciente de convênio só marca se ainda tiver sessão autorizada na guia, e o sistema mostra quantas sessões faltam. Marina `04:48`
- **D11.** Não haverá integração com os sistemas dos convênios. A recepção digita a guia, como já faz. Marina `05:09`
- **D12.** O próprio fisioterapeuta bloqueia os horários dele (férias, curso, médico). Marina `05:40`
- **D13.** A recepção vê a agenda dos quatro fisioterapeutas do mesmo dia numa tela só. Marina `06:03`
- **D14.** O pagamento continua na recepção, por cartão ou Pix, e não passa pelo link. Marina `06:19`
- **D15.** Prontuário fica fora do sistema, porque a clínica já usa outro. Marina `06:31`

## Pendências
- **P1.** Definir depois de quantas faltas (três ou quatro) o paciente deixa de marcar pelo link e passa a marcar só pela recepção. Responsável: Marina, com a Joana. Prazo: não definido. `04:23`
- **P2.** Definir se o paciente com guia vencida pode marcar como particular. Responsável: não definido. Prazo: não definido. `05:24`
- **P3.** Definir se o fisioterapeuta pode remarcar paciente ou se isso fica só com a recepção. Responsável: Marina, conversando com a equipe. Prazo: não definido. `05:54`
- **P4.** Enviar a lista dos convênios atendidos e as regras de cada um. Responsável: Marina. Prazo: até sexta. `07:03`
- **P5.** Enviar um protótipo das telas para a Marina validar. Responsável: Rafael. Prazo: semana que vem. `07:09`

## Quem disse o quê
- **Rafael**: conduziu o levantamento e propôs trocar o aplicativo de loja por um link, porque os pacientes são de mais idade `01:33`. Resumiu o escopo no fim e ficou de mandar o protótipo `06:35`.
- **Marina**: descreveu o processo atual e as regras da clínica. Corrigiu a escolha livre de fisioterapeuta, por causa das especialidades (Carla no pilates, Bruno na ortopedia) `02:39`, e deixou pagamento e prontuário fora do sistema `06:19`.
