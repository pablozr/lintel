# Ata da reunião 2026-01-14-0930

## Resumo
A reunião tratou da entrada automática das notas de fornecedor da Metalúrgica Fortaleza. Ficou decidido buscar as notas na SEFAZ pela Distribuição DF-e, de hora em hora, nos dois CNPJs. A ciência da operação será automática. Confirmação, desconhecimento e estorno de nota cancelada ficam com o fiscal. NCM divergente e CFOP fora da tabela de-para mandam a nota para a fila do fiscal. Ficaram para depois o rateio de uma nota em vários CT-es, a tolerância de diferença de valor e o tratamento de fornecedor do Simples Nacional.

## Contexto
- **Participantes:** Rafael (Você), que conduz a reunião e vai receber o ambiente de teste; Luciana, que descreve o processo atual de entrada das notas; Thiago, que cuida do ERP e propõe a solução técnica.
- **Como é hoje:** o fornecedor manda o XML da NF-e por e-mail para uma caixa do fiscal, umas 1.800 notas por mês. Quando o fornecedor esquece de mandar, a nota só aparece com o boleto, e notas se perdem `00:16`. Não há busca na SEFAZ, é tudo pelo e-mail `00:37`. O fiscal já tomou bloqueio da SEFAZ por consultas demais no sistema antigo `01:16`. O rateio de frete hoje é feito à mão, cada um de um jeito `03:59`.

## Decisões
- **D1.** Buscar as notas direto na SEFAZ pela Distribuição DF-e, consultando por CNPJ e guardando o último NSU para continuar de onde parou. Thiago `00:40`
- **D2.** Consultar os dois CNPJs, a matriz e a filial de Joinville, cada um com o seu NSU. Luciana `00:51`
- **D3.** Consultar de hora em hora, e não a cada cinco minutos, para evitar a rejeição 656 (consumo indevido) e o bloqueio do CNPJ. Luciana `01:34`
- **D4.** Ao chegar o resumo da nota, o sistema manifesta ciência da operação sozinho e baixa o XML completo. Luciana `01:46`
- **D5.** A confirmação da operação só sai depois que o almoxarifado der entrada física. Luciana `01:59`
- **D6.** Desconhecimento e operação não realizada são sempre manuais, feitos pelo fiscal. Luciana `02:10`
- **D7.** Nota com ciência e sem confirmação por mais de 30 dias gera alerta. Luciana `02:24`
- **D8.** NCM da nota diferente do NCM do cadastro do produto bloqueia o lançamento e manda a nota para a fila do fiscal. Luciana `02:42`
- **D9.** O CFOP de entrada sai de uma tabela de-para mantida pelo fiscal, a partir do CFOP de saída do fornecedor. Luciana `02:59`
- **D10.** CFOP de saída fora da tabela manda a nota para a fila do fiscal, sem chute. Thiago `03:18`
- **D11.** O CT-e vem pela distribuição e é vinculado à NF-e pela chave de acesso que vem dentro dele. Thiago `03:33`
- **D12.** Nota cancelada depois de lançada gera alerta ao fiscal, sem estorno automático. Luciana `04:14`
- **D13.** O XML é guardado por cinco anos, no storage do ERP. Luciana `04:29`, Thiago `04:36`
- **D14.** O projeto cobre só a entrada. Emissão de nota de saída continua no ERP e o SPED continua com o contador. Luciana `05:28`

## Pendências
- **P1.** Definir como ratear uma nota que vem em vários CT-es. Responsável: Luciana, com o contador. Prazo: não definido. `03:59`
- **P2.** Definir a tolerância de diferença de valor entre a nota e o pedido de compra. Responsável: Luciana, com o compras. Prazo: não definido. `04:47`
- **P3.** Definir o tratamento de fornecedor do Simples Nacional, que destaca ou não o crédito de ICMS nas informações complementares. Responsável: não definido. Prazo: próxima reunião. `05:01`
- **P4.** Passar o certificado A1 de homologação e o acesso ao ambiente de teste do ERP para Rafael. Responsável: Thiago. Prazo: não definido. `06:10`
- **P5.** Mandar para Rafael a planilha com a tabela de-para de CFOP usada hoje. Responsável: Luciana. Prazo: não definido. `06:17`

## Quem disse o quê
- **Rafael**: conduziu as perguntas sobre consulta, manifestação, validação, frete, cancelamento e escopo, e fechou o resumo das decisões. Pediu um ambiente de teste para começar. `05:36`
- **Luciana**: trouxe as regras do fiscal. Barrou a consulta a cada cinco minutos, deixou confirmação e desconhecimento fora do automático e pediu o alerta dos 30 dias. `01:11`
- **Thiago**: propôs a Distribuição DF-e com controle de NSU, explicou o vínculo do CT-e pela chave e levantou a dúvida de escopo sobre a nota de saída. `00:40`
