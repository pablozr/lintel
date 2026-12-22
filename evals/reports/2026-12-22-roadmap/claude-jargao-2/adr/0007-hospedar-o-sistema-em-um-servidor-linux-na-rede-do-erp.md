# 0007. Hospedar o sistema em um servidor Linux na rede do ERP

Estado: aceita  
Data: 2026-12-22

## Contexto

O processo de segundo plano precisa alcançar o storage e a API do ERP, e o volume cabe num servidor. O certificado A1 assina em nome da empresa, por isso fica fora do código e do banco. Um certificado atende os dois CNPJs, porque matriz e filial têm a mesma raiz. Suposição: a empresa pode oferecer um servidor Linux, pois os requisitos não falam de hospedagem.

## Decisão

Os dois processos e o PostgreSQL rodam num servidor Linux com acesso ao ERP e ao storage. O systemd, o gerenciador de serviços do Linux, reinicia os processos quando eles param. Ele também entrega o certificado A1 e a senha dele, cifrados, só ao processo de segundo plano. A assinatura fica num módulo separado.

## Alternativas consideradas

- Hospedar em nuvem pública: Exigiria abrir um caminho da internet até o storage e o ERP. Volta a valer se o ERP já estiver na nuvem.
- Cofre de segredos dedicado: É mais um serviço para manter no ar, por causa de um só certificado.

## Consequências

- O storage e o ERP não precisam ser expostos à internet.
- Se o servidor parar, tudo para até ele voltar.
- O PostgreSQL precisa de backup diário copiado para fora do servidor, com teste de restauração, e de alerta de espaço em disco.
- O A1 vale um ano. O sistema precisa avisar antes do vencimento, e alguém precisa trocar o arquivo.
- Pelo ITI, o A1 deixa de ser usado em março de 2029. O módulo de assinatura separado permite a troca.

## Origem

Decisão D-07 da arquitetura.

**RF-02.** O sistema deve consultar o CNPJ da matriz e o CNPJ da filial de Joinville.

> Luciana: "E são dois CNPJs, viu, Thiago? A matriz e a filial de Joinville. Tem que consultar os dois."

Luciana, reunião 2026-01-14-0930 `00:51`

**RF-04.** O sistema deve consultar a SEFAZ de hora em hora para cada CNPJ.

> Luciana: "Então de hora em hora. Não precisa ser na hora, de hora em hora tá ótimo."

Luciana, reunião 2026-01-14-0930 `01:34`

**RF-05.** Quando chegar o resumo de uma nota, o sistema deve manifestar ciência da operação automaticamente.

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

Luciana, reunião 2026-01-14-0930 `01:46`

**RNF-02.** O sistema deve guardar os XMLs no storage do ERP.

> Thiago: "Eu guardo no storage do ERP, já tem espaço pra isso."

Thiago, reunião 2026-01-14-0930 `04:36`

_Gerado pelo Lintel de adrs.yaml._
