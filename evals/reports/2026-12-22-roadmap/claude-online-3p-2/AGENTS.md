# Instituto Mesa Farta

App web que registra doações de alimentos da coleta à retirada, mesmo sem sinal no galpão. Avisa o que vai vencer, sugere a divisão entre as entidades e gera o relatório de cada doador. É uma só aplicação em TypeScript com PostgreSQL, hospedada no Render.

## Antes de mexer em qualquer coisa

1. Leia `roadmap/README.md` e ache a fase **em andamento** ou, se nenhuma estiver, a **próxima**.
2. Leia o arquivo dessa fase. Trabalhe só no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei: se precisar contrariar uma, pare e pergunte.
4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.
5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada um com a evidência (comando e resultado) e mude o estado da fase no arquivo dela e no roadmap.

## Regras

- **C-01.** O único banco de dados é o PostgreSQL. (proíbe: MySQL, MariaDB, SQL Server, Oracle, SQLite, MongoDB, DynamoDB, Firestore, Redis)
- Toda regra de negócio é conferida no servidor. A conferência na tela não a substitui.
- Coleta, peso, validade e descarte sempre passam pela fila do aparelho, mesmo com sinal.
- Todo registro da fila nasce no celular com um UUID, e o servidor grava cada UUID uma só vez.
- O app só diz que salvou depois que a gravação no aparelho terminar.
- O saldo do estoque é a soma das movimentações em quilos. Não existe coluna de saldo.
- A sessão fica num cookie HttpOnly. Nenhum token de acesso é guardado no armazenamento do navegador.
- O código separa coleta, estoque, distribuição, contas e relatório em módulos com fronteiras claras.

## Documentos

- Roadmap: `roadmap/`
- Decisões: `adr/README.md`
- Requisitos: `requisitos.pdf`. Cada fase repete os que ela entrega, com os critérios de aceite.
- Diagrama da arquitetura: `arquitetura.png`.

_Gerado pelo Lintel de roadmap.yaml._
