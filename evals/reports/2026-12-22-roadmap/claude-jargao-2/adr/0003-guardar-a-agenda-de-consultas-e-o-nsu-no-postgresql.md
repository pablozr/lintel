# 0003. Guardar a agenda de consultas e o NSU no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

Cada CNPJ é consultado de hora em hora e continua do último NSU recebido (RF-03, RF-04). Depois de uma consulta sem documento novo, o mesmo CNPJ só pode ser consultado após uma hora (RN-01). Quebrar essa regra gera a rejeição 656 e bloqueia o CNPJ. NF-e e CT-e são serviços diferentes, e cada um devolve o próprio NSU. O PostgreSQL é o único banco permitido (C-01).

## Decisão

Uma tabela guarda uma linha por CNPJ e por serviço (NF-e e CT-e), com o último NSU e a hora da próxima consulta. O processo de segundo plano executa as linhas vencidas. Em cada consulta, ele pede lotes em sequência, a partir do NSU guardado, até não haver documento novo. Depois, marca a próxima consulta para uma hora após a última resposta, com alguns segundos de folga. Após uma rejeição 656, também espera uma hora.

## Alternativas consideradas

- Cron do sistema operacional, disparando a cada hora cheia: O disparo em horário fixo pode cair menos de uma hora depois da última resposta, e o cron não repõe a execução perdida.
- Extensão pg_cron: Só executa SQL, então a chamada à SEFAZ ainda precisaria do processo de segundo plano.

## Consequências

- Se o servidor ficar parado, a consulta vencida roda quando ele voltar, a partir do NSU guardado.
- O NSU de um CNPJ ou serviço nunca altera o de outro.
- O horário da consulta atrasa alguns segundos a cada rodada. De tempos em tempos, uma hora do relógio pode ficar sem consulta, porque a RN-01 tem prioridade sobre o horário cheio do RF-04.
- Toda consulta à distribuição passa por essa agenda. Nenhuma tela ou rotina pode consultar por fora dela.

## Origem

Decisão D-03 da arquitetura.

**RF-02.** O sistema deve consultar o CNPJ da matriz e o CNPJ da filial de Joinville.

> Luciana: "E são dois CNPJs, viu, Thiago? A matriz e a filial de Joinville. Tem que consultar os dois."

Luciana, reunião 2026-01-14-0930 `00:51`

**RF-03.** Quando uma consulta à SEFAZ terminar, o sistema deve guardar o último NSU recebido do CNPJ consultado.

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

Thiago, reunião 2026-01-14-0930 `00:40`

**RF-04.** O sistema deve consultar a SEFAZ de hora em hora para cada CNPJ.

> Luciana: "Então de hora em hora. Não precisa ser na hora, de hora em hora tá ótimo."

Luciana, reunião 2026-01-14-0930 `01:34`

**RF-13.** O sistema deve buscar os CT-es pela distribuição da SEFAZ.

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

Thiago, reunião 2026-01-14-0930 `03:33`

**RN-01.** Depois de uma consulta sem documento novo, o mesmo CNPJ só pode ser consultado de novo após uma hora, para evitar a rejeição 656 (consumo indevido).

> Luciana: "Dá a rejeição seis cinco seis, consumo indevido. Se você consulta e não tem documento novo, tem que esperar uma hora. Se ficar martelando, eles bloqueiam o CNPJ por um tempo. Aconteceu com o sistema antigo."

Luciana, reunião 2026-01-14-0930 `01:16`

_Gerado pelo Lintel de adrs.yaml._
