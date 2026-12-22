# 0004. Guardar os lembretes numa tabela e enviá-los pela própria aplicação

Estado: aceita  
Data: 2026-12-22

## Contexto

O sistema deve lembrar o paciente pelo WhatsApp no dia anterior à sessão, sem ação da recepção (RF-07). O volume é pequeno, com no máximo 48 sessões por dia. O PostgreSQL é o único banco permitido (C-01). O início do envio às 8h da véspera é uma suposição da arquitetura.

## Decisão

A cada minuto, a aplicação procura no PostgreSQL as sessões de amanhã sem lembrete e as mensagens pendentes. O envio começa às 8h da véspera. A aplicação reserva a mensagem com SKIP LOCKED, chama o WhatsApp, grava o resultado e tenta de novo se falhar. Uma regra de unicidade no banco permite um só lembrete por sessão. Se todas as tentativas falharem, a sessão aparece marcada na agenda da recepção. O lembrete traz só data, horário e nome da clínica, sem motivo nem especialidade.

## Alternativas consideradas

- Processo separado com biblioteca de fila: É mais um processo para publicar e vigiar, sem ganho com até 48 lembretes por dia.
- Agendador da hospedagem: Pode pular ou repetir uma execução, então a tabela de controle seria necessária do mesmo jeito.
- Servidor de mensagens dedicado: Acrescenta um serviço inteiro e também exige tratar mensagem repetida.

## Consequências

- Um reinício da aplicação só atrasa o envio, porque a pendência está no banco.
- Se a aplicação cair depois do envio e antes de gravar o resultado, o paciente pode receber o lembrete duas vezes.
- A aplicação precisa ficar sempre ligada, mesmo sem acessos.
- A recepção precisa ligar para o paciente quando a agenda mostrar que o lembrete falhou.

## Origem

Decisão D-04 da arquitetura.

**RF-07.** Quando chegar o dia anterior a uma sessão marcada, o sistema deve enviar um lembrete ao paciente pelo WhatsApp, sem ação da recepção.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

_Gerado pelo Lintel de adrs.yaml._
