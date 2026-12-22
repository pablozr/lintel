# Entrada de notas de fornecedor

Sistema da Metalúrgica Fortaleza que busca NF-es e CT-es na SEFAZ, valida NCM e CFOP, envia manifestações e lança as notas no ERP. É uma aplicação só, com PostgreSQL, em um servidor na rede do ERP.

## Antes de mexer em qualquer coisa

1. Leia `roadmap/README.md` e ache a fase **em andamento** ou, se nenhuma estiver, a **próxima**.
2. Leia o arquivo dessa fase. Trabalhe só no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei: se precisar contrariar uma, pare e pergunte.
4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.
5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada um com a evidência (comando e resultado) e mude o estado da fase no arquivo dela e no roadmap.

## Regras

- **C-01.** O único banco de dados é o PostgreSQL. (proíbe: MySQL, MariaDB, SQL Server, Oracle, SQLite, MongoDB, DynamoDB, Firestore, Redis)
- Telas e rotinas ficam no mesmo código, e as rotinas rodam em um único processo.
- Só as rotinas de fundo chamam a SEFAZ. As telas nunca chamam.
- Cada consulta à distribuição respeita a agenda do banco. Não há botão nem script que consulte fora dela.
- Os documentos recebidos e o NSU novo são gravados na mesma transação.
- Toda manifestação e todo lançamento sai pela tabela de fila, gravada na mesma transação do fato que a causou.
- Nenhuma rotina automática cria desconhecimento ou operação não realizada.
- Nenhuma rotina apaga XML do storage do ERP.
- Só o adaptador do ERP conversa com o ERP, pela interface oficial. Ninguém lê nem grava nas tabelas dele.
- O sistema não emite nota de saída nem gera SPED.
- O certificado A1 e a senha dele não entram no repositório nem nos logs.

## Documentos

- Roadmap: `roadmap/`
- Decisões: `adr/README.md`
- Requisitos: `requisitos.pdf`. Cada fase repete os que ela entrega, com os critérios de aceite.
- Diagrama da arquitetura: `arquitetura.png`.

_Gerado pelo Lintel de roadmap.yaml._
