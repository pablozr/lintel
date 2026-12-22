# 0002. Guardar os registros numa fila no celular até o servidor confirmar

Estado: aceita  
Data: 2026-12-22

## Contexto

Peso, validade e descarte precisam ser aceitos sem conexão e continuar salvos se o app for fechado (RNF-01). Quando o sinal volta, os registros são enviados sem nova digitação, e cada um aparece uma única vez (RF-05). O PostgreSQL é o único banco do sistema (C-01), então o celular não pode ser fonte oficial. Suposição para a PA-12: a coleta também funciona sem sinal, pois usa a mesma fila.

## Decisão

Coleta, peso, validade e descarte são salvos primeiro numa fila no armazenamento do navegador (IndexedDB). O app só diz que salvou depois que a gravação no aparelho terminar. Cada registro nasce no celular com um identificador único (UUID). O app envia a fila em ordem em três momentos: ao ser aberto, quando o sinal volta e por um botão. O servidor grava cada identificador uma só vez, com ON CONFLICT no PostgreSQL. O registro só sai da fila depois da confirmação do servidor. O celular guarda também a última cópia das listas de parceiros, coletas e lotes, para uso sem sinal.

## Alternativas consideradas

- Motor de sincronização pronto, como PowerSync ou ElectricSQL: Acrescenta um serviço para operar, e a gravação no servidor continua por nossa conta. O PowerSync ainda usa um banco SQL próprio no aparelho, o que esbarra na C-01.
- Envio em segundo plano pelo navegador (Background Sync): O Safari e o Firefox não oferecem esse recurso.

## Consequências

- O registro sobrevive ao fechamento do app, e um reenvio não duplica nada.
- O envio só acontece com o app aberto. O app precisa mostrar quantos registros faltam enviar.
- Se o aparelho for perdido ou tiver os dados apagados antes do envio, os registros pendentes se perdem.
- O app precisa pedir ao navegador armazenamento persistente e impedir a saída da conta com itens pendentes.
- Sem sinal, as listas são as da última conexão. Uma coleta feita em outro celular pode ainda não aparecer.
- Um descarte feito sem sinal pode chegar depois de o lote já ter saído. O servidor guarda o registro e o marca para a coordenação conferir.

## Origem

Decisão D-02 da arquitetura.

**RF-01.** Quando o voluntário fizer uma coleta, o sistema deve registrar pelo celular o parceiro, a categoria e o número de caixas.

> Você: "Então que tal assim: quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."

Você, reunião 2026-02-03-1500 `02:35`

**RF-02.** Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso de cada categoria.

> Wagner: "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."

Wagner, reunião 2026-02-03-1500 `02:54`

**RF-04.** Quando um alimento com etiqueta for separado no galpão, o sistema deve registrar a data de validade dele.

> Wagner: "O que tem etiqueta, tem a data. Aí dá pra anotar a validade quando separa no galpão."

Wagner, reunião 2026-02-03-1500 `03:27`

**RF-05.** Quando o sinal de internet voltar, o sistema deve enviar os registros feitos sem conexão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

**RF-07.** Quando um alimento for descartado, o sistema deve registrar o peso e o motivo do descarte.

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

Heloísa, reunião 2026-02-03-1500 `04:30`

**RNF-01.** O sistema deve aceitar, sem conexão com a internet, os registros de peso, validade e descarte feitos no galpão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

_Gerado pelo Lintel de adrs.yaml._
