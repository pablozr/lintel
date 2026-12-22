# Fase 6: Relatório mensal do doador em PDF

Estado: não iniciada  
Depende de: 2  
ADRs: [0004](../adr/0004-controlar-o-estoque-por-lote-e-somar-o-saldo-a-partir-dos.md), [0008](../adr/0008-gerar-o-pdf-do-doador-na-hora-no-servidor.md)

## Objetivo

A coordenação escolhe o mês e o doador e baixa um PDF com o total de quilos doados.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-33.** Criar a consulta que soma os quilos pesados de um único parceiro em um mês.
- [ ] **T-34.** Montar o PDF com PDFKit, com o nome do doador, o mês e o total em quilos, sem guardar o arquivo.

### Onda 2

- [ ] **T-35.** Criar a rota, só para a coordenação, e a tela do painel em que se escolhe o mês e o doador e se baixa o PDF. (depois de T-33, T-34)

## Fica fora

- Envio do PDF ao doador por e-mail ou WhatsApp, que nenhum requisito pede.
- Guardar os PDFs já gerados, descartado na ADR 0008.
- Portal para os doadores, descartado na reunião.

## Entregáveis

- A tela de relatórios no painel e o PDF de um doador.

## Pronto quando

- [ ] Um supermercado com 50 kg e 70 kg em março tem um PDF de março com 120 kg. **Verificar:** Teste automático que grava os dois pesos, gera o PDF e lê o total no texto do arquivo.
- [ ] O PDF de um doador não mostra dados de outro. **Verificar:** Teste automático com dois doadores no mesmo mês, que confere no texto do PDF só o nome e os quilos do escolhido.
- [ ] Uma conta de voluntário não gera o relatório. **Verificar:** Teste automático que chama a rota com o papel voluntário e recebe recusa.

## Requisitos

### RF-11

O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados.

**Critérios de aceite**

- Dado um supermercado que doou 50 kg e 70 kg em março, quando o relatório de março é gerado, então o PDF desse supermercado mostra 120 kg.
- O PDF de um doador não mostra os dados de outro doador.

## Notas para o agente

- A ADR 0004 está como proposta. Sem a pesagem de cada parceiro separado (PA-07), esta fase não tem como somar os quilos do doador.
- Não foi decidido se o mês conta pela data da coleta ou pela da pesagem. Pergunte, porque uma coleta do último dia do mês pode ser pesada no seguinte.
- Se um peso for corrigido depois, o PDF refeito sai diferente do que foi entregue.
- Esta fase depende só da fase 2 e pode ser feita antes das fases 3, 4 e 5.

_Gerado pelo Lintel de roadmap.yaml._
