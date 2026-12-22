# 0005. Guardar o XML no storage do ERP, com índice no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

O XML das notas precisa ficar guardado por cinco anos (RNF-01), no storage do ERP (RNF-02). O storage pode estar fora do ar no momento da consulta, e a sequência de NSU não pode parar por isso. A arquitetura supõe que o CT-e segue a mesma guarda da NF-e. A PA-10 ainda não disse de quando contam os cinco anos nem se valem para o CT-e. Até lá, nada é apagado do storage.

## Decisão

O XML chega primeiro ao banco, na mesma transação do NSU. Depois uma rotina o copia para o storage do ERP, com a chave de acesso no nome do arquivo, e confere o hash (a impressão digital do arquivo). Só com o hash conferido ela apaga a cópia temporária do banco. O banco guarda a chave, o caminho e o hash. Uma rotina diária compara o índice com o storage e avisa quando faltar arquivo. O sistema não tem rotina que apague XML do storage.

## Alternativas consideradas

- Guardar o XML para sempre dentro do PostgreSQL: Fere a RNF-02, que pede o arquivo no storage do ERP.
- Gravar direto no storage antes de avançar o NSU: Com o storage parado, repetir a consulta com o NSU antigo pode bloquear o CNPJ.

## Consequências

- Com o storage parado, o documento não se perde e a consulta continua.
- Banco e storage podem divergir até a comparação diária apontar a falta.
- O espaço usado só cresce até a empresa definir quando apagar.
- O storage precisa de uma pasta exclusiva sem limpeza automática e de backup, acertados com quem cuida do ERP.

## Origem

Decisão D-05 da arquitetura.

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
