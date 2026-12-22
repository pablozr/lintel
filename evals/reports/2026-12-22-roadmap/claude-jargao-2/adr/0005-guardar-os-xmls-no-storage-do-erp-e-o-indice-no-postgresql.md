# 0005. Guardar os XMLs no storage do ERP e o índice no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

Os XMLs ficam no storage do ERP (RNF-02) por cinco anos (RNF-01). Repetir uma consulta com NSU antigo pode bloquear o CNPJ. Por isso, um storage fora do ar não pode fazer o lote se perder. Suposição: o ERP não apaga esses arquivos por conta própria. Ainda falta saber de qual data contam os cinco anos e se eles valem para o CT-e (PA-10). A decisão não muda com essa resposta, porque o sistema não apaga XML do storage.

## Decisão

O lote recebido e o novo NSU são gravados na mesma transação do PostgreSQL. Depois, uma tarefa copia cada XML para o storage do ERP e confere o hash SHA-256, uma impressão digital do arquivo. Só então apaga a cópia temporária do banco. O banco fica com o caminho, o hash e os dados da nota. O sistema não tem rotina que apague XML do storage. Uma conferência diária procura arquivo faltando ou com hash diferente e avisa na tela.

## Alternativas consideradas

- Guardar o XML definitivo dentro do PostgreSQL: Teria um backup só e consistência garantida, mas não atende a RNF-02.
- Gravar direto no storage e só depois avançar o NSU: Com o storage fora do ar, a consulta teria de ser repetida com o NSU antigo, o que arrisca a rejeição 656.

## Consequências

- Com o storage fora do ar, o XML espera no banco, e a consulta à SEFAZ não precisa ser repetida.
- Arquivo e banco podem divergir, e a conferência diária passa a ser obrigatória.
- A guarda de cinco anos depende também do backup e das permissões do storage do ERP.
- O storage guarda só arquivos XML. Dados, NSU, agenda e fila ficam no PostgreSQL (C-01).

## Origem

Decisão D-05 da arquitetura.

**RF-03.** Quando uma consulta à SEFAZ terminar, o sistema deve guardar o último NSU recebido do CNPJ consultado.

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

Thiago, reunião 2026-01-14-0930 `00:40`

**RF-06.** Quando a SEFAZ liberar o XML completo de uma nota, o sistema deve baixar esse XML.

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

Luciana, reunião 2026-01-14-0930 `01:46`

**RNF-01.** O sistema deve guardar o XML das notas por cinco anos.

> Luciana: "Tem que guardar o XML por cinco anos. É obrigação, se a fiscalização pedir, tem que ter."

Luciana, reunião 2026-01-14-0930 `04:29`

**RNF-02.** O sistema deve guardar os XMLs no storage do ERP.

> Thiago: "Eu guardo no storage do ERP, já tem espaço pra isso."

Thiago, reunião 2026-01-14-0930 `04:36`

_Gerado pelo Lintel de adrs.yaml._
