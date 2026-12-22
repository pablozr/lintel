# 0002. Guardar os dados do aparelho em arquivos JSON

Estado: aceita  
Data: 2026-12-22

## Contexto

O app precisa funcionar sem internet, e o pedido gravado tem de continuar lá depois de fechar e abrir o app (RF-01). A C-01 só admite o PostgreSQL como banco, e ele fica no servidor. Cada aparelho guarda só a carteira de um vendedor. Há duas suposições. A cópia de uma carteira cabe na memória do aparelho, o que falta medir com dados reais. O vendedor consulta sem internet a carteira, os preços e os últimos pedidos, o que a PA-11 ainda vai confirmar. A resposta da PA-11 muda o conteúdo da cópia, não o uso de arquivos.

## Decisão

O app grava um arquivo JSON por pedido pendente. Grava também um arquivo com a cópia de consulta, que contém carteira, preços, estoque, bloqueios e últimos pedidos. Os arquivos são separados por usuário e ficam na área privada do app, fora do backup do Android. Toda escrita é atômica, ou seja, o arquivo fica inteiro na versão nova ou inteiro na antiga. Só uma gravação ocorre por vez. Busca e filtro rodam sobre os dados carregados na memória.

## Alternativas consideradas

- SQLite com a biblioteca Room: É o caminho que o Android recomenda para dados maiores, mas a C-01 proíbe SQLite.
- PGlite, o PostgreSQL compilado para rodar no navegador: Está em fase alpha, e não encontramos suporte oficial a Android nativo.

## Consequências

- O app funciona sem internet e sem um segundo banco, como pede a C-01.
- Busca, filtro e controle de gravação são código nosso e precisam de teste.
- É obrigatório medir a leitura e o uso de memória com a maior carteira real.
- Desinstalar o app ou limpar os dados dele apaga os pedidos que ainda não subiram.
- O app precisa mostrar quantos pedidos faltam subir.
- A TI deve bloquear a desinstalação e a limpeza de dados, se os aparelhos forem gerenciados.

## Origem

Decisão D-02 da arquitetura.

**RF-01.** Enquanto o aparelho estiver sem internet, o sistema deve permitir que o vendedor registre pedidos.

> Cláudio: "Aí que tá. Na região da Serra não pega nada. O vendedor fica a manhã inteira sem sinal. Então tem que funcionar sem internet, de qualquer jeito."

Cláudio, reunião 2026-01-13-1400 `01:20`

**RF-05.** Enquanto o cliente estiver bloqueado, o sistema deve mostrar ao vendedor que há bloqueio por pendência financeira.

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

Patrícia, reunião 2026-01-13-1400 `04:04`

**RF-06.** Quando o vendedor for fazer um pedido, o sistema deve mostrar os três últimos pedidos do cliente.

> Cláudio: "Ajuda muito. Os três últimos pedidos do cliente já resolvem. O vendedor olha e fala: "Ó, da última vez o senhor levou dez caixas de óleo, vai querer de novo?""

Cláudio, reunião 2026-01-13-1400 `05:23`

**RF-07.** O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora dela.

> Diego: "Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado."

Diego, reunião 2026-01-13-1400 `05:38`

**RF-11.** Enquanto o aparelho estiver sem internet, o sistema deve verificar o bloqueio do cliente pelos dados da última sincronização.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-01.** O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital.

> Cláudio: "Não, é por região. A gente tem três: Serra, Litoral e Capital. O frete muda, então o preço muda. O cliente da Serra paga pela tabela da Serra."

Cláudio, reunião 2026-01-13-1400 `01:48`

_Gerado pelo Lintel de adrs.yaml._
