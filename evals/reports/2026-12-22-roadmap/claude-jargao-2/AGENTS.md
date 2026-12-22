# Eval

Entrada de notas de fornecedor da Metalúrgica Fortaleza. O sistema busca NF-e e CT-e na SEFAZ, manifesta, confere NCM e CFOP e lança a nota no ERP. É uma aplicação Java com dois processos e PostgreSQL.

## Antes de mexer em qualquer coisa

1. Leia `roadmap/README.md` e ache a fase **em andamento** ou, se nenhuma estiver, a **próxima**.
2. Leia o arquivo dessa fase. Trabalhe só no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei: se precisar contrariar uma, pare e pergunte.
4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.
5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada um com a evidência (comando e resultado) e mude o estado da fase no arquivo dela e no roadmap.

## Regras

- **C-01.** O único banco de dados é o PostgreSQL. (proíbe: MySQL, MariaDB, SQL Server, Oracle, SQLite, MongoDB, DynamoDB, Firestore, Redis)
- Só o processo de segundo plano chama a SEFAZ e a API do ERP. A aplicação web grava o pedido no banco.
- Só o módulo adaptador conversa com a API do ERP, e ele não tem função de estorno.
- Toda consulta à distribuição da SEFAZ passa pela agenda. Nenhuma tela, rotina ou script consulta por fora dela.
- Toda manifestação e todo lançamento saem pela tabela de tarefas, gravada na mesma transação do fato que os gerou.
- Nenhuma rotina automática envia desconhecimento ou operação não realizada.
- Nenhuma rotina apaga XML do storage do ERP.
- CNPJ e chave de acesso são texto, porque o CNPJ passou a aceitar letras.
- O certificado A1 e a senha dele ficam fora do código, do repositório e do banco.
- A aplicação web confere o papel do usuário em cada ação, e toda ação grava quem fez e quando.
- O sistema não emite nota de saída nem gera SPED.

## Documentos

- Roadmap: `roadmap/`
- Decisões: `adr/README.md`
- Requisitos: `requisitos.pdf`. Cada fase repete os que ela entrega, com os critérios de aceite.
- Diagrama da arquitetura: `arquitetura.png`.

_Gerado pelo Lintel de roadmap.yaml._
