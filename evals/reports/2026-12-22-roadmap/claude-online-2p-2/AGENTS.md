# Agendamento da Clínica Movimento

O paciente marca e cancela sessões de fisioterapia por um link pessoal no celular, e a equipe cuida das quatro agendas. É uma aplicação Django com PostgreSQL, uma tarefa agendada de lembretes e a API oficial do WhatsApp.

## Antes de mexer em qualquer coisa

1. Leia `roadmap/README.md` e ache a fase **em andamento** ou, se nenhuma estiver, a **próxima**.
2. Leia o arquivo dessa fase. Trabalhe só no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei: se precisar contrariar uma, pare e pergunte.
4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.
5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada um com a evidência (comando e resultado) e mude o estado da fase no arquivo dela e no roadmap.

## Regras

- **C-01.** O único banco de dados é o PostgreSQL. (proíbe: MySQL, MariaDB, SQL Server, Oracle, SQLite, MongoDB, DynamoDB, Firestore, Redis)
- Toda marcação, pelo link ou pela recepção, passa pela mesma função, que trava a linha do paciente, confere as regras e grava na mesma transação.
- Sessões, avaliações e bloqueios ficam na mesma tabela de ocupação da agenda, e o banco recusa sobreposição por fisioterapeuta.
- Saldo da guia e total de faltas são calculados das sessões gravadas. Não crie contador à parte.
- Quando o banco recusa uma gravação por conflito, a tela mostra uma mensagem clara, nunca uma página de erro.
- Toda ação da equipe confere no servidor o papel de quem está logado.
- As telas do link cabem em 360 px de largura, sem rolagem lateral, e nenhum texto delas tem menos de 18 px.
- Datas e horários seguem o horário de Brasília nas telas, nas regras e nos lembretes.
- O código do link pessoal nunca é gravado em claro, nem no banco nem nos registros de log.
- Mensagens de WhatsApp não citam diagnóstico nem tratamento.
- Nenhuma tela tem campo de prontuário, e nenhuma tela do link pede pagamento ou dados de cartão.

## Documentos

- Roadmap: `roadmap/`
- Decisões: `adr/README.md`
- Requisitos: `requisitos.pdf`. Cada fase repete os que ela entrega, com os critérios de aceite.
- Diagrama da arquitetura: `arquitetura.png`.

_Gerado pelo Lintel de roadmap.yaml._
