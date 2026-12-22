# 0001. Guardar os dados offline do app Android em arquivos JSON

Estado: aceita  
Data: 2026-12-22

## Contexto

O vendedor passa a manhã sem sinal na Serra e precisa registrar pedidos assim mesmo (RF-01). O pedido precisa continuar gravado depois de fechar o app. A regra C-01 da constituição só admite o PostgreSQL como banco de dados, o que exclui o SQLite no aparelho. Todos os vendedores usam o mesmo modelo de Android, fornecido pela empresa (RNF-01). Suposição da PA-11, ainda sem resposta: a carteira, os preços e os últimos pedidos também são consultados sem internet. Outra suposição: a carteira de um vendedor cabe na memória do aparelho.

## Decisão

O app é nativo e grava cada pedido num arquivo JSON próprio, na pasta interna que fica fora do backup do Android. A gravação usa AtomicFile, que preserva a versão anterior se a escrita falhar no meio. Depois de gravar, o app relê o arquivo. Só então diz ao vendedor que o pedido foi gravado. Clientes, preços, estoque e os três últimos pedidos de cada cliente ficam em outro arquivo. Esse arquivo é trocado inteiro a cada sincronização e traz a data e a hora dos dados. A hora exibida segue a ADR 0005: é a da cópia feita do ERP.

## Alternativas consideradas

- Room, a biblioteca de banco local do Android: É uma camada sobre o SQLite, que a C-01 proíbe.
- Aplicação web instalável (PWA) com IndexedDB: O IndexedDB é um banco de dados, o que fere a C-01, e o navegador pode apagar os dados quando falta espaço.
- PGlite, um PostgreSQL embutido, dentro de uma WebView: A documentação aberta não cita Android, e ele acrescenta um segundo banco para guardar poucos arquivos.
- Jetpack DataStore: É indicado para dados pequenos, e um arquivo por pedido já isola a falha de cada pedido.

## Consequências

- A falha na gravação de um pedido não atinge os outros.
- Não há consulta nem transação entre arquivos. Busca e filtro são feitos em memória pelo app.
- O app é obrigado a controlar o acesso simultâneo aos arquivos, porque o AtomicFile não tem trava.
- Se o aparelho for perdido ou o app desinstalado antes do envio, os pedidos não enviados se perdem.
- Nenhuma biblioteca que use SQLite por dentro pode entrar no app.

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
