# Eval

App Android para 22 vendedores registrarem pedidos sem internet, com envio automático, aprovação de desconto pelo supervisor e entrada no ERP. O servidor é um processo só, com PostgreSQL.

## Antes de mexer em qualquer coisa

1. Leia `roadmap/README.md` e ache a fase **em andamento** ou, se nenhuma estiver, a **próxima**.
2. Leia o arquivo dessa fase. Trabalhe só no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei: se precisar contrariar uma, pare e pergunte.
4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.
5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada um com a evidência (comando e resultado) e mude o estado da fase no arquivo dela e no roadmap.

## Regras

- **C-01.** O único banco de dados é o PostgreSQL. (proíbe: MySQL, MariaDB, SQL Server, Oracle, SQLite, MongoDB, DynamoDB, Firestore, Redis)
- O aparelho nunca fala com o ERP. Ele só fala com a nossa API.
- Todo pedido nasce no aparelho com um código único (UUID), que vai em toda tentativa de envio e segue até o ERP.
- O app só apaga o arquivo de um pedido depois da confirmação do servidor.
- O servidor grava todo pedido que recebe, mesmo quando ele não pode seguir para o ERP.
- Só pedido liberado entra na fila do ERP, na mesma transação que grava a liberação.
- O valor da dívida nunca sai do servidor. Isso vale para respostas da API, telas, mensagens e registros do app.
- As regras de preço, desconto, mínimo e bloqueio existem no app e no servidor, e uma lista única de casos de teste vale para os dois.
- Toda escrita em arquivo no aparelho é atômica, com uma gravação por vez, na área privada do app e fora do backup do Android.

## Documentos

- Roadmap: `roadmap/`
- Decisões: `adr/README.md`
- Requisitos: `requisitos.pdf`. Cada fase repete os que ela entrega, com os critérios de aceite.
- Diagrama da arquitetura: `arquitetura.png`.

_Gerado pelo Lintel de roadmap.yaml._
