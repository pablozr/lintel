# 0001. Guardar os dados do app em arquivos no aparelho

Estado: aceita  
Data: 2026-12-22

## Contexto

O vendedor passa a manhã sem sinal na Serra, e o pedido gravado precisa continuar lá depois de fechar e abrir o app (RF-01). Todos usam o mesmo modelo de Android, fornecido pela empresa (RNF-01). A regra C-01 só aceita PostgreSQL como banco de dados. O volume é pequeno: a carteira de um vendedor. Suposição (PA-11): sem internet, o vendedor consulta carteira, preços, estoque e os três últimos pedidos de cada cliente.

## Decisão

O app é nativo, em Kotlin, e não usa banco de dados no aparelho. Cada pedido vira um arquivo JSON no armazenamento interno, com gravação atômica: ou o arquivo fica inteiro, ou fica como estava. Depois de gravar, o app relê o arquivo e só então diz ao vendedor que o pedido foi gravado. A carteira, os preços, o estoque e os últimos pedidos ficam em outro arquivo, trocado por completo a cada sincronização. Os arquivos são separados por usuário.

## Alternativas consideradas

- Banco SQLite no aparelho, pela biblioteca Room: É o caminho mais comum no Android, mas o Room é uma camada sobre o SQLite, que a regra C-01 proíbe.
- Aplicativo web instalável, com dados no IndexedDB: O navegador pode apagar os dados quando falta espaço, e o Chrome está migrando o IndexedDB para SQLite, proibido pela C-01.
- PGlite, o PostgreSQL compilado para rodar no navegador: Respeitaria a C-01, mas carrega o banco inteiro na memória, e seu modo recomendado no navegador grava no IndexedDB. A arquitetura não achou relato de uso em produção dentro de um app Android.

## Consequências

- O pedido sobrevive sem internet e ao fechamento do app.
- O app faz buscas e filtros em memória, sem consultas SQL.
- A gravação atômica do Android não avisa quando falha, então reler o arquivo é obrigatório.
- Desinstalar o app ou perder o aparelho apaga os pedidos ainda não enviados.
- Nenhuma biblioteca do app pode trazer um banco proibido pela C-01.

## Origem

Decisão D-01 da arquitetura.

**RF-01.** Enquanto o aparelho estiver sem internet, o sistema deve permitir que o vendedor registre pedidos.

> Cláudio: "Aí que tá. Na região da Serra não pega nada. O vendedor fica a manhã inteira sem sinal. Então tem que funcionar sem internet, de qualquer jeito."

Cláudio, reunião 2026-01-13-1400 `01:20`

**RF-06.** Quando o vendedor for fazer um pedido, o sistema deve mostrar os três últimos pedidos do cliente.

> Cláudio: "Ajuda muito. Os três últimos pedidos do cliente já resolvem. O vendedor olha e fala: "Ó, da última vez o senhor levou dez caixas de óleo, vai querer de novo?""

Cláudio, reunião 2026-01-13-1400 `05:23`

**RF-07.** O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora dela.

> Diego: "Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado."

Diego, reunião 2026-01-13-1400 `05:38`

**RF-11.** Enquanto o aparelho estiver sem internet, o sistema deve verificar o bloqueio do cliente pelos dados da última sincronização.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RNF-01.** O app deve funcionar no modelo de aparelho Android que a empresa fornece aos vendedores.

> Diego: "A empresa dá um Android pra cada um. Tudo igual, mesmo modelo."

Diego, reunião 2026-01-13-1400 `01:10`

**RN-01.** O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital.

> Cláudio: "Não, é por região. A gente tem três: Serra, Litoral e Capital. O frete muda, então o preço muda. O cliente da Serra paga pela tabela da Serra."

Cláudio, reunião 2026-01-13-1400 `01:48`

_Gerado pelo Lintel de adrs.yaml._
