# 0002. Integrar direto com a SEFAZ usando Java_NFe e Java_CTe

Estado: aceita  
Data: 2026-12-22

## Contexto

O sistema busca NF-e e CT-e na distribuição da SEFAZ, para a matriz e para a filial de Joinville, e envia manifestações (RF-01, RF-02, RF-05, RF-13). O NSU de cada CNPJ e a espera de uma hora precisam ficar sob controle do sistema. As duas bibliotecas têm licença MIT, versões de novembro e dezembro de 2026 e cobrem os três serviços. Suposição: a equipe pode manter Java, porque os requisitos não citam linguagem.

## Decisão

O sistema é escrito em Java. O processo de segundo plano chama três serviços da SEFAZ: a distribuição de NF-e, a distribuição de CT-e e o serviço de eventos, que recebe as manifestações. A NF-e e os eventos usam a biblioteca Java_NFe. O CT-e usa a Java_CTe.

## Alternativas consideradas

- API paga de captura (Focus NFe, NFe.io, Qive ou TecnoSpeed): Cobra mensalidade, exige entregar o certificado A1 a um terceiro e passa o controle do NSU para ele. É a saída se ninguém puder manter a integração.
- Zeus DFe.NET (C#): Cobre NF-e e manifestação, mas a parte de distribuição de CT-e não foi conferida no código. Vira a primeira opção se a equipe trabalha com C#.
- sped-nfe e sped-cte (PHP): Cobrem os três serviços, mas a última versão estável da parte de CT-e é de junho de 2025. Servem se a equipe trabalha com PHP.

## Consequências

- Não há mensalidade de captura, e o certificado A1 não sai da empresa.
- Acompanhar as notas técnicas da SEFAZ e atualizar as bibliotecas passa a ser trabalho da equipe.
- NF-e e CT-e usam bibliotecas separadas.
- As notas técnicas 2014.002 e 2020.001 foram lidas em cópias de terceiros. Os originais devem ser conferidos antes de codificar.
- Nenhum outro sistema pode consultar os mesmos CNPJs na distribuição, porque os dois podem ser bloqueados pela rejeição 656.

## Origem

Decisão D-02 da arquitetura.

**RF-01.** O sistema deve buscar as notas de fornecedor na SEFAZ pela Distribuição DF-e.

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

Thiago, reunião 2026-01-14-0930 `00:40`

**RF-02.** O sistema deve consultar o CNPJ da matriz e o CNPJ da filial de Joinville.

> Luciana: "E são dois CNPJs, viu, Thiago? A matriz e a filial de Joinville. Tem que consultar os dois."

Luciana, reunião 2026-01-14-0930 `00:51`

**RF-05.** Quando chegar o resumo de uma nota, o sistema deve manifestar ciência da operação automaticamente.

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

Luciana, reunião 2026-01-14-0930 `01:46`

**RF-06.** Quando a SEFAZ liberar o XML completo de uma nota, o sistema deve baixar esse XML.

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

Luciana, reunião 2026-01-14-0930 `01:46`

**RF-13.** O sistema deve buscar os CT-es pela distribuição da SEFAZ.

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

Thiago, reunião 2026-01-14-0930 `03:33`

_Gerado pelo Lintel de adrs.yaml._
