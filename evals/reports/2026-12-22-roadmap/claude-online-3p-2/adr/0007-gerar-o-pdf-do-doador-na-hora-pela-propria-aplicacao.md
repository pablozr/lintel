# 0007. Gerar o PDF do doador na hora, pela própria aplicação

Estado: aceita  
Data: 2026-12-22

## Contexto

Os supermercados pedem um relatório mensal com os quilos doados, um PDF por doador (RF-11). O PDF de um doador não pode mostrar dados de outro. São até 18 relatórios curtos por mês, com texto e uma tabela. Suposição para a PA-07: cada parceiro é pesado separado, mesmo quando a Kombi traz doações de vários. Suposição: vale o mês da coleta.

## Decisão

A coordenação escolhe o mês e o doador. A aplicação soma os pesos das coletas daquele doador no mês e desenha o PDF com a biblioteca PDFKit. A consulta filtra um doador por arquivo. O arquivo é baixado e não fica guardado no servidor. A tela avisa quando há coletas com peso pendente.

## Alternativas consideradas

- Navegador sem tela (Puppeteer) convertendo HTML em PDF: Instala um navegador de cerca de 280 MB no servidor para um relatório de uma tabela.
- Rotina mensal que gera e arquiva todos os PDFs: Exige agendamento e guarda de arquivos que nenhum requisito pede.

## Consequências

- Não há arquivo para guardar nem rotina para agendar.
- O desenho da página é feito em código, e mudar o visual exige o desenvolvedor.
- Um peso enviado depois muda o relatório do mês. Dois PDFs do mesmo mês podem ter totais diferentes.
- O galpão precisa pesar cada parceiro separado. Se a Kombi misturar parceiros antes da balança, o total por doador fica errado.

## Origem

Decisão D-07 da arquitetura.

**RF-02.** Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso de cada categoria.

> Wagner: "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."

Wagner, reunião 2026-02-03-1500 `02:54`

**RF-11.** O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados.

> Heloísa: "Pedem. Os supermercados pedem um relatório pro balanço social deles. Eu queria tirar todo mês, um PDF por doador, com quantos quilos ele doou."

Heloísa, reunião 2026-02-03-1500 `06:19`

_Gerado pelo Lintel de adrs.yaml._
