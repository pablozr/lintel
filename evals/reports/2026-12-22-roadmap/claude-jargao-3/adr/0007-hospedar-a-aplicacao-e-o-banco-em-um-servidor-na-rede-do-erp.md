# 0007. Hospedar a aplicação e o banco em um servidor na rede do ERP

Estado: aceita  
Data: 2026-12-22

## Contexto

O sistema depende do ERP e do storage dele e tem poucos usuários, todos internos. Nenhum requisito pede acesso externo nem disponibilidade mínima. A comunicação com a SEFAZ usa o certificado A1 da empresa. A arquitetura supõe que o ERP fica na rede da empresa e que há um servidor disponível.

## Decisão

A aplicação e o PostgreSQL rodam em um servidor na rede onde estão o ERP e o storage. Se o ERP estiver na nuvem, a aplicação vai para a mesma rede dele. O certificado A1 fica cifrado, legível só pela conta que roda as rotinas. O sistema avisa antes do vencimento do certificado.

## Alternativas consideradas

- Nuvem pública ligada à empresa por VPN: A ligação com o ERP viraria mais um ponto de falha, sem requisito de acesso externo.

## Consequências

- O acesso ao ERP e ao storage não depende de uma VPN.
- Se o servidor parar, tudo para até ele voltar. A consulta retoma do NSU guardado.
- Backup, energia e atualizações ficam com a empresa.
- O banco precisa de backup diário com restauração testada, cópia fora do servidor e alerta de espaço em disco.
- As rotinas precisam de uma conta própria no servidor, separada das demais.
- O uso do certificado precisa ficar isolado no código, porque o ITI admite o A1 até março de 2029.

## Origem

Decisão D-07 da arquitetura.

**RF-01.** O sistema deve buscar as notas de fornecedor na SEFAZ pela Distribuição DF-e.

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

Thiago, reunião 2026-01-14-0930 `00:40`

**RF-05.** Quando chegar o resumo de uma nota, o sistema deve manifestar ciência da operação automaticamente.

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

Luciana, reunião 2026-01-14-0930 `01:46`

**RF-10.** Se o NCM de um produto na nota for diferente do NCM do cadastro do produto, então o sistema deve colocar a nota na fila do fiscal.

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

Luciana, reunião 2026-01-14-0930 `02:42`

**RNF-02.** O sistema deve guardar os XMLs no storage do ERP.

> Thiago: "Eu guardo no storage do ERP, já tem espaço pra isso."

Thiago, reunião 2026-01-14-0930 `04:36`

_Gerado pelo Lintel de adrs.yaml._
