# 0007. Gerar o PDF do doador na hora do pedido com PDFKit

Estado: aceita  
Data: 2026-12-22

## Contexto

Os supermercados pedem um relatório para o balanço social. Heloísa quer um PDF por doador, todo mês, com o total de quilos doados. O PDF de um doador não pode mostrar dados de outro. Pesos lançados sem sinal podem chegar atrasados ao servidor. A soma por doador depende de pesar cada parceiro separado (PA-07, tratada na ADR 0004).

## Decisão

Heloísa escolhe o mês e o doador no painel. O servidor soma os pesos daquele doador no mês e desenha o PDF com a biblioteca PDFKit. Cada arquivo é montado com uma consulta filtrada por um só doador. O arquivo é gerado a cada pedido.

## Alternativas consideradas

- Converter uma página web em PDF com Puppeteer: Baixa um Chrome de cerca de 282 MB no Linux e exige bibliotecas do sistema para um documento simples.

## Consequências

- O relatório inclui os pesos que chegaram atrasados dos celulares.
- O servidor não precisa de um navegador instalado.
- Um PDF refeito pode mudar se um peso daquele mês chegar depois.
- O layout é escrito em código, o que dá mais trabalho se o relatório ficar elaborado.
- Os acentos precisam ser testados com a fonte escolhida.
- Os dados de dois doadores nunca podem entrar na mesma consulta do PDF.

## Origem

Decisão D-07 da arquitetura.

**RF-11.** O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados.

> Heloísa: "Pedem. Os supermercados pedem um relatório pro balanço social deles. Eu queria tirar todo mês, um PDF por doador, com quantos quilos ele doou."

Heloísa, reunião 2026-02-03-1500 `06:19`

_Gerado pelo Lintel de adrs.yaml._
