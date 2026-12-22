# Agendamento da Clínica Movimento

Aplicação web única para a Clínica Movimento. O paciente marca e cancela sessões por um link pessoal, a recepção cuida das quatro agendas e das guias, e o lembrete sai pelo WhatsApp na véspera.

## Antes de mexer em qualquer coisa

1. Leia `roadmap/README.md` e ache a fase **em andamento** ou, se nenhuma estiver, a **próxima**.
2. Leia o arquivo dessa fase. Trabalhe só no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei: se precisar contrariar uma, pare e pergunte.
4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.
5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada um com a evidência (comando e resultado) e mude o estado da fase no arquivo dela e no roadmap.

## Regras

- **C-01.** O único banco de dados é o PostgreSQL. (proíbe: MySQL, MariaDB, SQL Server, Oracle, SQLite, MongoDB, DynamoDB, Firestore, Redis)
- Sessões, avaliações e bloqueios ficam na mesma tabela de ocupações. Quem impede a sobreposição é a restrição do banco, nunca só o código.
- Faltas e saldo da guia são sempre calculados a partir das sessões. Não crie contador.
- Toda marcação trava a linha do paciente, confere as regras e grava a sessão numa única transação.
- Abrir um endereço nunca marca nem cancela sessão. Isso exige o toque num botão.
- O código do link pessoal não aparece nos registros da aplicação, e o banco guarda só o hash dele.
- O servidor confere, a cada pedido, quem está usando e o que o perfil permite.
- As telas do link cabem em 360 px de largura, sem rolar para os lados, e nenhum texto delas tem menos de 18 px.
- Nenhuma tela pede pagamento, dados de cartão ou prontuário.
- O código não depende de recurso do PostgreSQL posterior à versão 16.
- Antes de cada mudança de estrutura no banco de produção, faça uma cópia manual dele.

## Documentos

- Roadmap: `roadmap/`
- Decisões: `adr/README.md`
- Requisitos: `requisitos.pdf`. Cada fase repete os que ela entrega, com os critérios de aceite.
- Diagrama da arquitetura: `arquitetura.png`.

_Gerado pelo Lintel de roadmap.yaml._
