# Eval

App Android para 22 vendedores registrarem pedidos sem internet. Um servidor com PostgreSQL recebe os pedidos, confere as regras, recolhe a aprovação do supervisor e grava os pedidos liberados no ERP da empresa.

## Antes de mexer em qualquer coisa

1. Leia `roadmap/README.md` e ache a fase **em andamento** ou, se nenhuma estiver, a **próxima**.
2. Leia o arquivo dessa fase. Trabalhe só no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei: se precisar contrariar uma, pare e pergunte.
4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.
5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada um com a evidência (comando e resultado) e mude o estado da fase no arquivo dela e no roadmap.

## Regras

- **C-01.** O único banco de dados é o PostgreSQL. (proíbe: MySQL, MariaDB, SQL Server, Oracle, SQLite, MongoDB, DynamoDB, Firestore, Redis)
- Todo valor em dinheiro é guardado e calculado em centavos inteiros.
- O código único do pedido nasce no aparelho e é o mesmo em todo reenvio, na API e no ERP.
- O app só diz que o pedido foi gravado depois de reler o arquivo.
- Pedido só chega ao ERP pela fila. Pedido parado, retido ou recusado nunca entra nela.
- Toda consulta da API filtra pela carteira do vendedor ou pela região do supervisor.
- O valor da dívida do cliente nunca sai do servidor para o vendedor, nem em mensagem de erro.
- As regras do pedido valem no app e na API, com o mesmo resultado nos dois.

## Documentos

- Roadmap: `roadmap/`
- Decisões: `adr/README.md`
- Requisitos: `requisitos.pdf`. Cada fase repete os que ela entrega, com os critérios de aceite.
- Diagrama da arquitetura: `arquitetura.png`.

_Gerado pelo Lintel de roadmap.yaml._
