# Instituto Mesa Farta

Sistema para registrar coletas no celular, controlar o estoque do galpão por validade e dividir os alimentos entre as entidades. É um servidor Node.js com PostgreSQL, um app web que funciona sem internet e um painel para a coordenação.

## Antes de mexer em qualquer coisa

1. Leia `roadmap/README.md` e ache a fase **em andamento** ou, se nenhuma estiver, a **próxima**.
2. Leia o arquivo dessa fase. Trabalhe só no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei: se precisar contrariar uma, pare e pergunte.
4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.
5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada um com a evidência (comando e resultado) e mude o estado da fase no arquivo dela e no roadmap.

## Regras

- **C-01.** O único banco de dados é o PostgreSQL. (proíbe: MySQL, MariaDB, SQL Server, Oracle, SQLite, MongoDB, DynamoDB, Firestore, Redis)
- Toda regra é conferida no servidor. A tela pode antecipar o aviso, mas não substitui a conferência.
- O código do servidor é separado nos módulos coletas, estoque, entidades e relatórios.
- Todo registro criado no celular nasce com um UUID. O reenvio usa sempre o mesmo UUID.
- O servidor confirma um registro repetido como confirma um novo, sem gravar de novo.
- O saldo de um lote só muda junto com uma movimentação, na mesma transação.
- Contas com dia (validade, aviso, terça e quinta, mês) usam a data de São Paulo, e não a do fuso do servidor.
- Senhas, chaves e endereço do banco ficam em variáveis de ambiente, fora do repositório.

## Documentos

- Roadmap: `roadmap/`
- Decisões: `adr/README.md`
- Requisitos: `requisitos.pdf`. Cada fase repete os que ela entrega, com os critérios de aceite.
- Diagrama da arquitetura: `arquitetura.png`.

_Gerado pelo Lintel de roadmap.yaml._
