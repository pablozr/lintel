# Roadmap de Agendamento da Clínica Movimento

Aplicação web única para a Clínica Movimento. O paciente marca e cancela sessões por um link pessoal, a recepção cuida das quatro agendas e das guias, e o lembrete sai pelo WhatsApp na véspera.

## Fases

- [Fase 1: Marcação pelo link, do celular ao banco](fase-1-marcacao-pelo-link-do-celular-ao-banco.md). Um paciente de exemplo abre o link pessoal no celular, vê os horários livres do fisioterapeuta dele e marca uma sessão, com a aplicação já publicada no Lightsail. (não depende de outra fase; **próxima**)
- [Fase 2: Agenda e cadastro da recepção](fase-2-agenda-e-cadastro-da-recepcao.md). A recepção entra com a própria conta, marca e registra a avaliação, envia o link ao paciente e vê as quatro agendas do dia numa tela só. (depois da 1; não iniciada)
- [Fase 3: Cancelamento e faltas](fase-3-cancelamento-e-faltas.md). O paciente cancela pelo link, o horário volta a ficar livre na hora, e quem atinge o limite de faltas só marca pela recepção. (depois da 2; não iniciada)
- [Fase 4: Lembrete e resposta pelo WhatsApp](fase-4-lembrete-e-resposta-pelo-whatsapp.md). O paciente recebe o lembrete na véspera e confirma ou cancela a sessão respondendo ali mesmo. (depois da 3; não iniciada)
- [Fase 5: Guia e saldo do convênio](fase-5-guia-e-saldo-do-convenio.md). A recepção digita a guia, vê quantas sessões restam, e o sistema recusa marcação pelo convênio sem sessão autorizada. (depois da 3; não iniciada)
- [Fase 6: Bloqueio de horários e abertura do link](fase-6-bloqueio-de-horarios-e-abertura-do-link.md). O fisioterapeuta bloqueia férias e compromissos na própria agenda, e a clínica pode abrir o link aos pacientes com backup e alerta testados. (depois da 4 e da 5; não iniciada)

## Como acompanhar

- Estados: não iniciada, próxima, em andamento e pronta.
- Comece pela fase marcada como **próxima** e mude o estado dela para "em andamento", aqui e no arquivo da fase.
- Marque cada task de "Entra" ao terminar, e cada critério de "Pronto quando" só com a evidência ao lado.
- Com tudo marcado, a fase fica "pronta" e a seguinte vira a **próxima**.
- O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.

_Gerado pelo Lintel de roadmap.yaml._
