# 0004. Gravar o lote no PostgreSQL e guardar o XML no storage do ERP

Estado: aceita  
Data: 2026-12-22

## Contexto

O XML precisa ficar no storage do ERP (RNF-02) por cinco anos (RNF-01). O storage pode estar fora do ar quando um lote chega da SEFAZ. Repetir a consulta com um NSU antigo pode ser tratado pela SEFAZ como uso indevido. O CT-e traz as chaves das NF-es a que se refere (RF-14), e a nota pode chegar depois dele. A PA-10 pergunta de quando contam os cinco anos e se valem para o CT-e. A resposta não muda a escolha, porque nenhum XML é apagado do storage.

## Decisão

Cada lote da SEFAZ é gravado no PostgreSQL junto com o novo NSU, numa só transação. Uma tarefa copia cada XML, de NF-e e de CT-e, para o storage do ERP, confere o hash e só então apaga a cópia temporária do banco. O banco fica com os dados do documento, o caminho do arquivo e o hash. Nenhuma rotina apaga XML do storage. Ao processar um CT-e, o sistema o liga a todas as NF-es cujas chaves ele traz. Se uma nota ainda não chegou, a chave fica guardada, e a ligação é feita quando a nota chegar.

## Alternativas consideradas

- Guardar o XML para sempre dentro do PostgreSQL: Daria um backup único, mas fere a RNF-02, que pede o storage do ERP.
- Gravar primeiro no storage e só depois avançar o NSU: Com o storage fora do ar, a consulta teria de ser repetida com o mesmo NSU.

## Consequências

- Uma queda do storage não perde documento nem obriga a repetir consulta.
- Arquivo e banco podem divergir. Uma tarefa periódica precisa conferir se os arquivos existem e se o hash bate.
- A guarda de cinco anos passa a depender do backup do storage do ERP.
- Enquanto o storage estiver fora do ar, as cópias temporárias ocupam espaço no banco. O alerta de espaço em disco é obrigatório.

## Origem

Decisão D-04 da arquitetura.

**RF-03.** Quando uma consulta à SEFAZ terminar, o sistema deve guardar o último NSU recebido do CNPJ consultado.

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

Thiago, reunião 2026-01-14-0930 `00:40`

**RF-06.** Quando a SEFAZ liberar o XML completo de uma nota, o sistema deve baixar esse XML.

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

Luciana, reunião 2026-01-14-0930 `01:46`

**RF-13.** O sistema deve buscar os CT-es pela distribuição da SEFAZ.

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

Thiago, reunião 2026-01-14-0930 `03:33`

**RF-14.** Quando receber um CT-e, o sistema deve vinculá-lo às NF-es pelas chaves de acesso que vêm dentro dele.

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

Thiago, reunião 2026-01-14-0930 `03:33`

**RNF-01.** O sistema deve guardar o XML das notas por cinco anos.

> Luciana: "Tem que guardar o XML por cinco anos. É obrigação, se a fiscalização pedir, tem que ter."

Luciana, reunião 2026-01-14-0930 `04:29`

**RNF-02.** O sistema deve guardar os XMLs no storage do ERP.

> Thiago: "Eu guardo no storage do ERP, já tem espaço pra isso."

Thiago, reunião 2026-01-14-0930 `04:36`

_Gerado pelo Lintel de adrs.yaml._
