# Agendamento da Clínica Movimento

O paciente marca e cancela sessões por um link no celular, recebe lembrete no WhatsApp, e a equipe cuida das quatro agendas. É uma aplicação só, com páginas montadas no servidor e PostgreSQL.

## Antes de mexer em qualquer coisa

1. Leia `roadmap/README.md` e ache a fase **em andamento** ou, se nenhuma estiver, a **próxima**.
2. Leia o arquivo dessa fase. Trabalhe só no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei: se precisar contrariar uma, pare e pergunte.
4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.
5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada um com a evidência (comando e resultado) e mude o estado da fase no arquivo dela e no roadmap.

## Regras

- **C-01.** O único banco de dados é o PostgreSQL. (proíbe: MySQL, MariaDB, SQL Server, Oracle, SQLite, MongoDB, DynamoDB, Firestore, Redis)
- Toda sessão, do link ou da recepção, é gravada pela mesma transação de marcação (ADR 0003).
- Sessão, avaliação e bloqueio são linhas da tabela de agenda, uma por hora cheia. Os índices únicos do banco decidem quem fica com o horário (ADR 0002).
- O servidor confere o papel da pessoa em toda ação da equipe (ADR 0007).
- O código do link pessoal nunca é gravado no banco. Só o hash dele é (ADR 0006).
- Abrir uma página nunca altera uma sessão. Marcar e cancelar exigem tocar num botão (ADR 0006).
- As telas do link cabem em 360 px de largura e não têm texto menor que 18 px (RNF-03, RNF-04).
- As telas do link mostram só sessões, horários e saldo da guia, sem outros dados do paciente (ADR 0006).
- O sistema não tem pagamento, cobrança, prontuário nem conexão com sistema de convênio (RN-09, RN-10, RN-11, RN-12).

## Documentos

- Roadmap: `roadmap/`
- Decisões: `adr/README.md`
- Requisitos: `requisitos.pdf`. Cada fase repete os que ela entrega, com os critérios de aceite.
- Diagrama da arquitetura: `arquitetura.png`.

_Gerado pelo Lintel de roadmap.yaml._
