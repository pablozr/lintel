# 0008. Gerar o PDF do doador na hora, no servidor

Estado: aceita  
Data: 2026-12-22

## Contexto

Os supermercados pedem um relatório mensal com os quilos que doaram (RF-11). O PDF de um doador não pode mostrar dados de outro. O relatório tem poucos dados e pode ser refeito a qualquer momento. A soma por doador depende de pesar cada parceiro separado, ponto em aberto (PA-07) tratado na ADR 0004.

## Decisão

A coordenação escolhe no painel o mês e o doador. O servidor soma os quilos pesados daquele parceiro no mês e monta o PDF com a biblioteca PDFKit. A consulta filtra um único doador. O arquivo não é guardado.

## Alternativas consideradas

- Converter uma página em PDF com um navegador no servidor (Puppeteer): Baixa cerca de 282 MB de Chrome para montar uma página simples.

## Consequências

- O PDF não leva dado de outro doador, e não há arquivos para guardar.
- O desenho da página é feito por código, e mudar o visual exige programar.
- Se um peso for corrigido depois, o PDF refeito sai diferente do que foi entregue.

## Origem

Decisão D-08 da arquitetura.

**RF-11.** O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados.

> Heloísa: "Pedem. Os supermercados pedem um relatório pro balanço social deles. Eu queria tirar todo mês, um PDF por doador, com quantos quilos ele doou."

Heloísa, reunião 2026-02-03-1500 `06:19`

_Gerado pelo Lintel de adrs.yaml._
