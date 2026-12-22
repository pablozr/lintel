# 0003. Guardar a agenda de consultas no PostgreSQL, uma por CNPJ e serviço

Estado: aceita  
Data: 2026-12-22

## Contexto

A consulta é de hora em hora para cada CNPJ e continua do último NSU recebido. A SEFAZ bloqueia o CNPJ por uma hora, com a rejeição 656, se ele consultar cedo demais ou fora da sequência. NF-e e CT-e vêm por serviços diferentes, cada um com o seu NSU. Duas suposições da arquitetura: a espera da RN-01 vale para cada serviço, e uma rodada de vários lotes conta como uma consulta da RF-04.

## Decisão

O banco tem uma linha por CNPJ e serviço (NF-e ou CT-e), com o último NSU e o horário da próxima rodada. São quatro linhas: dois CNPJs e dois serviços. A rotina só consulta quando esse horário chega. Uma rodada busca lotes seguidos, a partir do NSU guardado, até alcançar o maior NSU. Os documentos de cada lote e o NSU novo são gravados na mesma transação. A próxima rodada é marcada para uma hora depois da última resposta.

## Alternativas consideradas

- Cron do sistema operacional que dispara um script: Dispara pelo relógio e não conhece o horário da última resposta. A trava e a espera teriam de ir para o banco do mesmo jeito.
- Extensão pg_cron: Exige instalar uma extensão e reiniciar o banco, e a chamada à SEFAZ continuaria fora dela.

## Consequências

- O NSU e a espera de uma hora sobrevivem a um reinício.
- O horário da rodada desliza alguns segundos a cada hora.
- Se o processo cair entre a resposta e a gravação, é preciso acertar o NSU pelo valor que a SEFAZ devolve e buscar por NSU o que faltou, até 20 consultas por hora na NF-e.
- Nenhum outro sistema pode usar a distribuição dos dois CNPJs. Se o ERP ou o contador já consulta, um atrapalha a sequência do outro.
- Se o CNPJ nunca usou a distribuição da NF-e, as notas anteriores à primeira consulta não vêm por NSU.
- Perder o NSU quebra a sequência com a SEFAZ, então o banco precisa de backup diário com restauração testada.

## Origem

Decisão D-03 da arquitetura.

**RF-01.** O sistema deve buscar as notas de fornecedor na SEFAZ pela Distribuição DF-e.

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

Thiago, reunião 2026-01-14-0930 `00:40`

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
