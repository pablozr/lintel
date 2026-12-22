# Eval

Entrada de notas de fornecedor da Metalúrgica Fortaleza. O sistema busca NF-e e CT-e na SEFAZ para a matriz e a filial de Joinville, manifesta, confere NCM e CFOP, lança no ERP e guarda os XMLs no storage do ERP. É um código só em Java, com dois processos e PostgreSQL.

## Antes de mexer em qualquer coisa

1. Leia `roadmap/README.md` e ache a fase **em andamento** ou, se nenhuma estiver, a **próxima**.
2. Leia o arquivo dessa fase. Trabalhe só no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei: se precisar contrariar uma, pare e pergunte.
4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.
5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada um com a evidência (comando e resultado) e mude o estado da fase no arquivo dela e no roadmap.

## Regras

- **C-01.** O único banco de dados é o PostgreSQL. (proíbe: MySQL, MariaDB, SQL Server, Oracle, SQLite, MongoDB, DynamoDB, Firestore, Redis)
- A aplicação web não chama a SEFAZ nem o ERP. Ela grava uma tarefa no banco, e o processo de segundo plano executa.
- Toda tarefa é gravada na mesma transação do dado que a gerou.
- Toda tarefa pode rodar duas vezes sem repetir o efeito. Cada evento guarda a chave da nota e o tipo.
- Há uma consulta por vez para cada CNPJ e serviço, e a seguinte só sai 60 minutos depois do fim da anterior.
- Lote e NSU são gravados na mesma transação. O NSU nunca volta para trás no funcionamento normal.
- Nenhuma rotina apaga XML do storage do ERP.
- Nenhuma rotina automática envia desconhecimento ou operação não realizada, nem estorna lançamento.
- Só o módulo do ERP fala com o ERP, e só pela API dele.
- O certificado A1 e a senha dele ficam só no processo de segundo plano, como arquivo secreto. Nunca entram no repositório, no banco nem no log.
- O sistema não emite nota de saída nem gera SPED.

## Documentos

- Roadmap: `roadmap/`
- Decisões: `adr/README.md`
- Requisitos: `requisitos.pdf`. Cada fase repete os que ela entrega, com os critérios de aceite.
- Diagrama da arquitetura: `arquitetura.png`.

_Gerado pelo Lintel de roadmap.yaml._
