# Roadmap de Agendamento da Clínica Movimento

O paciente marca e cancela sessões por um link no celular, recebe lembrete no WhatsApp, e a equipe cuida das quatro agendas. É uma aplicação só, com páginas montadas no servidor e PostgreSQL.

## Fases

- [Fase 1: Paciente marca uma sessão pelo link](fase-1-paciente-marca-uma-sessao-pelo-link.md). A recepção registra a avaliação e gera o link. O paciente abre o link, marca um horário do fisioterapeuta dele, e a sessão aparece na agenda da recepção. (não depende de outra fase; **próxima**)
- [Fase 2: Link na internet e entregue pelo WhatsApp](fase-2-link-na-internet-e-entregue-pelo-whatsapp.md). Depois da avaliação, o paciente recebe o link no WhatsApp e o abre no próprio celular, num endereço público com HTTPS. (depois da 1; não iniciada)
- [Fase 3: Cancelamento, faltas e marcação pela recepção](fase-3-cancelamento-faltas-e-marcacao-pela-recepcao.md). O paciente cancela pelo link e o horário volta a ficar livre. A recepção marca por quem liga, registra faltas, e quem falta demais só marca com ela. (depois da 1; não iniciada)
- [Fase 4: Lembrete no WhatsApp com resposta](fase-4-lembrete-no-whatsapp-com-resposta.md). O paciente recebe o lembrete na véspera e confirma ou cancela ali mesmo. A agenda da recepção mostra a resposta. (depois da 2 e da 3; não iniciada)
- [Fase 5: Guia do convênio e saldo de sessões](fase-5-guia-do-convenio-e-saldo-de-sessoes.md). A recepção digita a guia, o paciente vê quantas sessões restam, e o sistema recusa a marcação sem saldo. (depois da 1 e da 3; não iniciada)
- [Fase 6: Fisioterapeuta bloqueia a própria agenda](fase-6-fisioterapeuta-bloqueia-a-propria-agenda.md). O fisioterapeuta bloqueia férias, cursos e outros horários, e eles deixam de ser oferecidos aos pacientes. (depois da 1 e da 3; não iniciada)

## Como acompanhar

- Estados: não iniciada, próxima, em andamento e pronta.
- Comece pela fase marcada como **próxima** e mude o estado dela para "em andamento", aqui e no arquivo da fase.
- Marque cada task de "Entra" ao terminar, e cada critério de "Pronto quando" só com a evidência ao lado.
- Com tudo marcado, a fase fica "pronta" e a seguinte vira a **próxima**.
- O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.

_Gerado pelo Lintel de roadmap.yaml._
