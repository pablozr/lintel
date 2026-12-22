# Fase 7: Relatório mensal do doador em PDF

Estado: não iniciada  
Depende de: 3  
ADRs: [0004](../adr/0004-controlar-o-estoque-por-lote-com-historico-de-movimentacoes.md), [0007](../adr/0007-gerar-o-pdf-do-doador-na-hora-do-pedido-com-pdfkit.md)

## Objetivo

Heloísa escolhe o mês e o doador e baixa um PDF com o total de quilos doados.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-44.** Criar a consulta que soma os pesos das pesagens de um só doador em um mês.
- [ ] **T-45.** Desenhar o PDF com o PDFKit, com nome do doador, mês e total em quilos, em uma fonte que mostre os acentos.

### Onda 2

- [ ] **T-46.** Criar a rota que gera o PDF a cada pedido, só para quem entrou com login. (depois de T-44, T-45)

### Onda 3

- [ ] **T-47.** Montar no painel a tela com a escolha do mês e do doador e o botão de baixar. (depois de T-46)

## Fica fora

- Envio do PDF ao doador por e-mail ou WhatsApp.
- Um arquivo único com vários doadores.
- Doação em dinheiro, que fica com a contadora.

## Entregáveis

- A tela de relatórios no painel, com o PDF por doador e mês.

## Pronto quando

- [ ] O PDF mostra o total do doador no mês. **Verificar:** Teste automático com pesagens de 50 kg e 70 kg em março para um supermercado. O texto do PDF de março mostra 120 kg.
- [ ] O PDF não mostra dados de outro doador. **Verificar:** Teste automático com dois doadores no mesmo mês. O texto do PDF de um não traz o nome nem os quilos do outro.
- [ ] Descarte não reduz o total doado. **Verificar:** Teste automático que pesa 50 kg, baixa 10 kg do lote por uma movimentação de saída e confere 50 kg no PDF.
- [ ] Um peso que chega atrasado entra no mês em que foi pesado. **Verificar:** Teste automático com pesagem feita em 31/03 e recebida em 01/04. Ela aparece no PDF de março.
- [ ] Os acentos saem certos. **Verificar:** Gerar o PDF de um doador chamado Padaria São João e ler o nome no arquivo aberto.

## Requisitos

### RF-11

O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados.

**Critérios de aceite**

- Dado um supermercado que doou 50 kg e 70 kg em março, quando o relatório de março é gerado, então o PDF desse supermercado mostra 120 kg.
- O PDF de um doador não mostra os dados de outro doador.

## Notas para o agente

- A ADR 0004 está como proposta. Este relatório depende da PA-07: sem pesar cada parceiro separado, não há quilos por doador.
- A arquitetura não diz qual data define o mês. Esta fase usa a data da pesagem no celular. Confirme com Heloísa.
- Some o peso original da pesagem, e não o saldo do lote, que diminui com descarte e retirada.
- Um PDF refeito pode mudar se um peso daquele mês chegar depois.
- Esta fase só depende da fase 3. Ela pode ser adiantada se os doadores pedirem o relatório.

_Gerado pelo Lintel de roadmap.yaml._
