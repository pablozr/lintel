# 0006. Hospedar tudo em uma máquina virtual com Docker Compose

Estado: aceita  
Data: 2026-12-22

## Contexto

A consulta é de hora em hora (RF-04) e tolera uma parada curta, porque a SEFAZ mantém os documentos disponíveis por até três meses. O sistema precisa alcançar o ERP e o storage dele (RNF-02). A reunião não falou de hospedagem nem de perda tolerada. A arquitetura supõe que perder até um dia de registros num desastre é aceitável, e isso precisa ser confirmado com o cliente antes de entrar em produção.

## Decisão

A aplicação web, o processo de segundo plano e o PostgreSQL rodam em contêineres com Docker Compose, numa máquina virtual que alcança o ERP e o storage. O backup do banco é diário e sai da máquina. O certificado A1 chega como arquivo secreto só ao contêiner do processo de segundo plano.

## Alternativas consideradas

- Kubernetes: Só dá alta disponibilidade com vários nós, e nenhum requisito pede isso.
- PostgreSQL gerenciado na nuvem: Melhora o backup, mas acrescenta custo e um caminho de rede até o ERP que ninguém pediu. Vale rever se não houver quem cuide do servidor.

## Consequências

- Há um só servidor para cuidar.
- A máquina é um ponto único de falha. Se parar, telas e consultas param juntas.
- A restauração do backup precisa ser testada, e o espaço em disco precisa de alerta.
- Restaurar o backup do dia anterior volta o NSU. É preciso um procedimento escrito para recuperar os documentos do intervalo sem causar a rejeição 656.
- Se o cliente não aceitar perder um dia de registros, o backup diário não basta, e este ponto volta para a arquitetura.

## Origem

Decisão D-06 da arquitetura.

**RF-04.** O sistema deve consultar a SEFAZ de hora em hora para cada CNPJ.

> Luciana: "Então de hora em hora. Não precisa ser na hora, de hora em hora tá ótimo."

Luciana, reunião 2026-01-14-0930 `01:34`

**RNF-02.** O sistema deve guardar os XMLs no storage do ERP.

> Thiago: "Eu guardo no storage do ERP, já tem espaço pra isso."

Thiago, reunião 2026-01-14-0930 `04:36`

_Gerado pelo Lintel de adrs.yaml._
