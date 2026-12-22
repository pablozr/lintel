# 0002. Integrar direto com os serviços da SEFAZ por uma biblioteca de código aberto

Estado: aceita  
Data: 2026-12-22

## Contexto

O sistema precisa buscar NF-es e CT-es pela distribuição da SEFAZ e enviar as manifestações. Há bibliotecas em PHP, .NET e Java para os três serviços. Com a integração direta, o certificado e os XMLs ficam dentro da empresa. A linguagem do projeto ainda não foi escolhida, e a biblioteca depende dela.

## Decisão

As rotinas de fundo chamam, por uma biblioteca de código aberto, três serviços da SEFAZ: a distribuição da NF-e, a distribuição do CT-e e a manifestação. Nenhuma chamada passa por um serviço de terceiro. A biblioteca será a da linguagem escolhida para o projeto e precisa cobrir os três serviços.

## Alternativas consideradas

- API intermediária paga, como Focus NFe ou NFE.io: Cria mensalidade e dependência de um terceiro. A NFE.io exige o certificado A1, e o XML ainda teria de ser copiado para o storage do ERP.

## Consequências

- Não há mensalidade nem terceiro com acesso ao certificado e aos XMLs.
- A equipe precisa acompanhar as notas técnicas da SEFAZ e atualizar a biblioteca.
- O controle do NSU e da rejeição 656 fica por conta do sistema.
- A linguagem precisa ser escolhida antes de começar esta integração.
- As notas técnicas vigentes da NF-e e do CT-e precisam ser conferidas antes de implementar. A pesquisa leu a da NF-e em cópia de terceiro e a do CT-e na versão de 2016.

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

**RF-07.** Quando o almoxarifado registrar a entrada física de uma nota, o sistema deve enviar a confirmação da operação à SEFAZ.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-08.** Quando um usuário do fiscal manifestar desconhecimento ou operação não realizada, o sistema deve enviar essa manifestação à SEFAZ.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-13.** O sistema deve buscar os CT-es pela distribuição da SEFAZ.

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

Thiago, reunião 2026-01-14-0930 `03:33`

**RF-15.** Se o fornecedor cancelar uma nota já lançada, então o sistema deve avisar o fiscal.

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

Luciana, reunião 2026-01-14-0930 `04:14`

_Gerado pelo Lintel de adrs.yaml._
