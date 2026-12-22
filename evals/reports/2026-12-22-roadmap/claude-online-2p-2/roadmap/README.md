# Roadmap de Agendamento da Clínica Movimento

O paciente marca e cancela sessões de fisioterapia por um link pessoal no celular, e a equipe cuida das quatro agendas. É uma aplicação Django com PostgreSQL, uma tarefa agendada de lembretes e a API oficial do WhatsApp.

## Fases

- [Fase 1: O paciente marca uma sessão pelo link](fase-1-o-paciente-marca-uma-sessao-pelo-link.md). A recepção registra a avaliação e gera o link. O paciente abre o link no celular e marca uma sessão com o seu fisioterapeuta. (não depende de outra fase; **próxima**)
- [Fase 2: Cancelamento e agenda dos quatro em uma tela](fase-2-cancelamento-e-agenda-dos-quatro-em-uma-tela.md). O paciente cancela pelo link e o horário volta a ficar livre. A recepção vê e marca as quatro agendas em uma única tela. (depois da 1; não iniciada)
- [Fase 3: Sistema no ar e link enviado pelo WhatsApp](fase-3-sistema-no-ar-e-link-enviado-pelo-whatsapp.md). O sistema roda num endereço HTTPS, e o paciente recebe o link pessoal pelo WhatsApp quando a recepção registra a avaliação. (depois da 1; não iniciada)
- [Fase 4: Lembrete na véspera com resposta pelo WhatsApp](fase-4-lembrete-na-vespera-com-resposta-pelo-whatsapp.md). O paciente recebe um lembrete no dia anterior e confirma ou cancela a sessão na própria conversa. (depois da 2 e da 3; não iniciada)
- [Fase 5: Faltas e limite de marcação pelo link](fase-5-faltas-e-limite-de-marcacao-pelo-link.md). A recepção registra quem não veio, e o paciente que atinge o limite de faltas passa a marcar só pela recepção. (depois da 2; não iniciada)
- [Fase 6: Guia e saldo do convênio](fase-6-guia-e-saldo-do-convenio.md). A recepção digita a guia, todos veem quantas sessões faltam, e o paciente de convênio só marca se ainda tiver sessão autorizada. (depois da 2 e da 5; não iniciada)
- [Fase 7: O fisioterapeuta bloqueia a própria agenda](fase-7-o-fisioterapeuta-bloqueia-a-propria-agenda.md). O fisioterapeuta bloqueia férias, cursos e outros horários da própria agenda, e o link deixa de oferecê-los. (depois da 2; não iniciada)

## Como acompanhar

- Estados: não iniciada, próxima, em andamento e pronta.
- Comece pela fase marcada como **próxima** e mude o estado dela para "em andamento", aqui e no arquivo da fase.
- Marque cada task de "Entra" ao terminar, e cada critério de "Pronto quando" só com a evidência ao lado.
- Com tudo marcado, a fase fica "pronta" e a seguinte vira a **próxima**.
- O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.

_Gerado pelo Lintel de roadmap.yaml._
