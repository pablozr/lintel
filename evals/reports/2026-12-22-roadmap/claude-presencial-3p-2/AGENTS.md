# Eval

App Android em que o vendedor registra pedidos sem internet e que os envia sozinho. Uma API confere as regras, o supervisor aprova descontos por uma página web e os pedidos liberados entram no ERP.

## Antes de mexer em qualquer coisa

1. Leia `roadmap/README.md` e ache a fase **em andamento** ou, se nenhuma estiver, a **próxima**.
2. Leia o arquivo dessa fase. Trabalhe só no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei: se precisar contrariar uma, pare e pergunte.
4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.
5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada um com a evidência (comando e resultado) e mude o estado da fase no arquivo dela e no roadmap.

## Regras

- **C-01.** O único banco de dados é o PostgreSQL. (proíbe: MySQL, MariaDB, SQL Server, Oracle, SQLite, MongoDB, DynamoDB, Firestore, Redis)
- O app guarda dados só em arquivos JSON. Antes de incluir uma biblioteca no app, confira se ela não usa SQLite por dentro.
- O pedido só sai da pasta de pendentes do aparelho depois da confirmação do servidor.
- O conteúdo de um pedido não muda depois que ele recebe o UUID.
- A API confere de novo toda regra que o app aplica. Os mesmos casos de teste rodam no app e no servidor.
- O valor da dívida do cliente nunca é copiado do ERP, gravado no nosso banco, enviado ao aparelho nem escrito em log.
- O app nunca chama o ERP. A API também não o chama dentro de uma requisição. Só o integrador fala com ele.
- Testes usam o ERP simulado ou o ambiente de homologação, nunca o ERP de produção.
- Senhas, chaves e credenciais do ERP ficam fora do repositório.

## Documentos

- Roadmap: `roadmap/`
- Decisões: `adr/README.md`
- Requisitos: `requisitos.pdf`. Cada fase repete os que ela entrega, com os critérios de aceite.
- Diagrama da arquitetura: `arquitetura.png`.

_Gerado pelo Lintel de roadmap.yaml._
