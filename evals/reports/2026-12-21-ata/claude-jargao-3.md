# Ata da reunião 2026-01-14-0930

## Resumo
A reunião tratou da entrada das notas de fornecedor da Metalúrgica Fortaleza, que hoje chegam por e-mail e às vezes se perdem. Ficou decidido buscar as notas direto na SEFAZ pela Distribuição DF-e, de hora em hora, nos dois CNPJs. A ciência da operação será automática; confirmação, desconhecimento e operação não realizada dependem de gente. NCM divergente e CFOP fora da tabela de-para mandam a nota para a fila do fiscal, e nota cancelada gera alerta sem estorno automático. O escopo é só entrada, sem nota de saída e sem SPED. Ficaram em aberto o rateio de nota em vários CT-es, a tolerância de diferença de valor e o tratamento de fornecedor do Simples Nacional.

## Contexto
- **Participantes:** Rafael (Você), que conduz a reunião e vai começar a implementação; Luciana, que descreve o processo atual do fiscal; Thiago, que cuida do ERP (storage e ambiente de teste).
- **Como é hoje:** o fornecedor manda o XML da NF-e por e-mail para uma caixa do fiscal, umas 1.800 notas por mês. Fornecedor que esquece de mandar faz a nota só aparecer quando chega o boleto, e notas se perdem. `00:16` Não há busca na SEFAZ, é tudo por e-mail. `00:37` O sistema antigo já levou a rejeição 656 (consumo indevido) por consultar demais. `01:16`

## Decisões
- **D1.** Buscar as notas na SEFAZ pela Distribuição DF-e, consultando por CNPJ e continuando do último NSU guardado. Thiago `00:40`
- **D2.** Consultar os dois CNPJs, matriz e filial de Joinville, cada um com o seu NSU. Luciana `00:51`, Thiago `00:58`
- **D3.** Consultar de hora em hora, e não a cada cinco minutos, para evitar a rejeição 656 e o bloqueio do CNPJ. Luciana `01:34`, Rafael `01:41`
- **D4.** Ao chegar o resumo da nota, o sistema manifesta ciência da operação automaticamente e baixa o XML completo. Luciana `01:46`
- **D5.** A confirmação da operação só sai depois que o almoxarifado der entrada física. Luciana `01:59`
- **D6.** Desconhecimento e operação não realizada nunca são automáticos: alguém do fiscal analisa e manifesta. Luciana `02:10`
- **D7.** Nota com ciência e sem confirmação por mais de 30 dias gera alerta. Luciana `02:24`
- **D8.** NCM da nota diferente do NCM do cadastro do produto bloqueia o lançamento e manda a nota para a fila do fiscal. Luciana `02:42`
- **D9.** O CFOP de entrada sai da tabela de-para a partir do CFOP de saída do fornecedor (5102 vira 1102, 6102 vira 2102), mantida pelo fiscal. `02:59` CFOP fora da tabela manda a nota para a fila do fiscal, sem chute. Thiago `03:18`
- **D10.** O CT-e vem pela distribuição e é vinculado à NF-e pela chave de acesso que vem dentro dele. Thiago `03:33`
- **D11.** Nota cancelada depois do lançamento gera aviso ao fiscal, sem estorno automático; o fiscal decide. Luciana `04:14`
- **D12.** O XML fica guardado por cinco anos, no storage do ERP. Luciana `04:29`, Thiago `04:36`
- **D13.** O projeto é só entrada: emissão de nota de saída continua no ERP e o SPED continua com o contador. Thiago `05:17`, Luciana `05:28`, Rafael `05:36`

## Pendências
- **P1.** Definir como ratear uma nota que vem em vários CT-es; hoje cada um faz de um jeito. Responsável: Luciana, com o contador. Prazo: não definido. `03:59`
- **P2.** Definir a tolerância para diferença entre o valor da nota e o do pedido de compra (um real? um por cento?). Responsável: Luciana, com compras. Prazo: não definido. `04:47`
- **P3.** Definir o tratamento de fornecedor do Simples Nacional, que às vezes destaca o crédito de ICMS nas informações complementares e às vezes não destaca nada. Responsável: não definido. Prazo: próxima reunião. `05:01`
- **P4.** Passar a Rafael o certificado A1 de homologação e o acesso ao ambiente de teste do ERP. Responsável: Thiago. Prazo: não definido. `06:10`
- **P5.** Mandar a Rafael a planilha com a tabela de-para de CFOP usada hoje. Responsável: Luciana. Prazo: não definido. `06:17`

## Quem disse o quê
- **Rafael**: conduziu a reunião com perguntas sobre cada etapa, fechou o escopo e resumiu as decisões no fim. Pediu um ambiente de teste para começar. `05:36`
- **Luciana**: descreveu o processo atual e definiu as regras fiscais: consulta de hora em hora, ciência automática e o resto manual, bloqueio por NCM, alerta de 30 dias e de nota cancelada. `01:16`
- **Thiago**: propôs a busca pela Distribuição DF-e com NSU e o vínculo do CT-e pela chave, aceitou a consulta de hora em hora e vai guardar o XML no storage do ERP. `00:40`
