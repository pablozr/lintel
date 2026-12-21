# Ata da reunião 2026-01-14-0930

## Resumo
A reunião tratou da entrada das notas de fornecedor da Metalúrgica Fortaleza. Ficou decidido buscar as NF-e direto na SEFAZ pela Distribuição DF-e, de hora em hora, nos dois CNPJs. A ciência da operação será automática; confirmação, desconhecimento e operação não realizada dependem de pessoas. NCM divergente e CFOP fora da tabela de-para mandam a nota para a fila do fiscal, e nota cancelada gera alerta sem estorno. Ficaram para depois o rateio de frete de uma nota em vários CT-es, a tolerância de diferença de valor e o tratamento de fornecedores do Simples Nacional. O escopo é só entrada, sem nota de saída e sem SPED.

## Contexto
- **Participantes:** Rafael (Você), que conduz a reunião; Luciana; Thiago.
- **Como é hoje:** o fornecedor manda o XML da NF-e por e-mail para uma caixa do fiscal, cerca de 1.800 notas por mês. Quando o fornecedor esquece de mandar, a nota só aparece com o boleto, e notas se perdem. `00:16` Ninguém busca as notas na SEFAZ. `00:37` O sistema antigo já teve o CNPJ bloqueado pela SEFAZ por consultas demais. `01:16` O rateio de frete hoje é feito à mão, e cada um faz de um jeito. `03:59`

## Decisões
- **D1.** Buscar as notas na SEFAZ pela Distribuição DF-e, consultando os dois CNPJs (matriz e filial de Joinville), cada um com o seu último NSU guardado. Thiago `00:58`
- **D2.** Consultar de hora em hora, e não a cada cinco minutos, para evitar a rejeição 656 (consumo indevido) e o bloqueio do CNPJ. Luciana `01:34`
- **D3.** Ao chegar o resumo da nota, o sistema manifesta ciência da operação automaticamente e baixa o XML completo. Luciana `01:46`
- **D4.** A confirmação da operação só sai depois que o almoxarifado der entrada física do material. Luciana `01:59`
- **D5.** Desconhecimento e operação não realizada nunca são automáticos: alguém do fiscal analisa e manifesta. Luciana `02:10`
- **D6.** Nota com ciência e sem confirmação por mais de 30 dias gera alerta. Luciana `02:24`
- **D7.** NCM da nota diferente do NCM do cadastro do produto bloqueia o lançamento e manda a nota para a fila do fiscal. Luciana `02:42`
- **D8.** O CFOP de entrada sai da tabela de-para a partir do CFOP de saída do fornecedor; a tabela é mantida pelo fiscal. CFOP fora da tabela manda a nota para a fila do fiscal, sem chute. Thiago `03:18`
- **D9.** O CT-e também vem pela distribuição e é vinculado à NF-e pela chave de acesso que vem dentro dele. Thiago `03:33`
- **D10.** Nota cancelada pelo fornecedor depois de lançada gera alerta ao fiscal, sem estorno automático; o fiscal decide. Luciana `04:14`
- **D11.** O XML fica guardado por cinco anos, no storage do ERP. Thiago `04:36`
- **D12.** O projeto cobre só a entrada: emissão de nota de saída continua no ERP e o SPED fica fora, gerado pelo contador como hoje. Rafael `05:36`

## Pendências
- **P1.** Definir como ratear o frete quando uma nota vem em vários CT-es. Responsável: Luciana, com o contador. Prazo: não definido. `03:59`
- **P2.** Definir a tolerância para diferença de valor entre a nota e o pedido de compra. Responsável: Luciana, com o compras. Prazo: não definido. `04:47`
- **P3.** Definir o tratamento de fornecedores do Simples Nacional, que às vezes destacam o crédito de ICMS nas informações complementares e às vezes não. Responsável: não definido. Prazo: próxima reunião. `05:01`
- **P4.** Passar a Rafael o certificado A1 de homologação e o acesso ao ambiente de teste do ERP. Responsável: Thiago. Prazo: não definido. `06:10`
- **P5.** Mandar a Rafael a planilha com a tabela de-para de CFOP usada hoje. Responsável: Luciana. Prazo: não definido. `06:17`

## Quem disse o quê
- **Rafael**: conduziu as perguntas sobre consulta, manifestação, validação, frete, cancelamento e escopo, e fechou o resumo das decisões. `05:40` Pediu um ambiente de teste para começar. `06:06`
- **Luciana**: descreveu o processo atual e definiu as regras fiscais: consulta de hora em hora, manifestações, bloqueio por NCM, de-para de CFOP, alerta de cancelamento e de 30 dias. `01:16` Levou as questões de frete e de tolerância para o contador e o compras. `04:47`
- **Thiago**: propôs a Distribuição DF-e com controle de NSU e a fila para CFOP fora da tabela. `00:40` Vai guardar o XML no storage do ERP e fornecer o certificado e o ambiente de teste. `06:10`
