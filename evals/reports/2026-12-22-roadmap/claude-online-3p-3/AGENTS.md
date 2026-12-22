# Instituto Mesa Farta

Sistema para registrar a coleta, o peso, a validade, o descarte e a retirada de alimentos doados. O voluntário usa um app web instalável que grava sem sinal. A coordenação usa um painel com internet. Um servidor Node.js com TypeScript e um PostgreSQL atendem os dois.

## Antes de mexer em qualquer coisa

1. Leia `roadmap/README.md` e ache a fase **em andamento** ou, se nenhuma estiver, a **próxima**.
2. Leia o arquivo dessa fase. Trabalhe só no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei: se precisar contrariar uma, pare e pergunte.
4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.
5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada um com a evidência (comando e resultado) e mude o estado da fase no arquivo dela e no roadmap.

## Regras

- **C-01.** O único banco de dados é o PostgreSQL. (proíbe: MySQL, MariaDB, SQL Server, Oracle, SQLite, MongoDB, DynamoDB, Firestore, Redis)
- Coleta, peso, validade e descarte são gravados primeiro no IndexedDB. A tela só mostra "salvo" depois que a gravação termina.
- Todo registro criado no celular leva um UUID e o autor. O servidor grava com chave única no UUID e responde com confirmação também quando o registro é repetido.
- Um registro só sai da fila do celular depois da confirmação do servidor.
- O saldo do estoque é a soma dos movimentos do lote. Nenhum código grava o saldo direto.
- Toda rota do servidor confere a sessão e o papel (voluntário ou coordenação). Só a rota de login e os arquivos do app ficam abertos.
- O servidor confere de novo os campos obrigatórios e as regras, mesmo quando o app ou o painel já conferiu.
- No servidor e no banco, o dia corrente e o dia da semana são calculados no fuso de São Paulo.
- Testes de regra de estoque, fila e retirada rodam contra um PostgreSQL de verdade, e não contra uma imitação.

## Documentos

- Roadmap: `roadmap/`
- Decisões: `adr/README.md`
- Requisitos: `requisitos.pdf`. Cada fase repete os que ela entrega, com os critérios de aceite.
- Diagrama da arquitetura: `arquitetura.png`.

_Gerado pelo Lintel de roadmap.yaml._
