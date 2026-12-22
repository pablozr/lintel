# Fase 1: Notas da SEFAZ na tela

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-construir-uma-aplicacao-so-com-telas-e-rotinas-de-fundo.md), [0002](../adr/0002-integrar-direto-com-os-servicos-da-sefaz-por-uma-biblioteca.md), [0003](../adr/0003-guardar-a-agenda-de-consultas-no-postgresql-uma-por-cnpj-e.md), [0007](../adr/0007-hospedar-a-aplicacao-e-o-banco-em-um-servidor-na-rede-do-erp.md)

## Objetivo

As notas emitidas contra a matriz e a filial de Joinville aparecem em uma tela, sem depender de e-mail do fornecedor.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-01.** Criar a aplicação com uma tela inicial e um processo de rotinas, que sobem juntos e usam o mesmo PostgreSQL.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar as tabelas de agenda, documentos recebidos, notas e registro de consultas, com uma linha de agenda de NF-e para cada um dos dois CNPJs. (depois de T-01)
- [ ] **T-03.** Carregar o certificado A1 de um arquivo cifrado, em um módulo isolado do resto do código. (depois de T-01)

### Onda 3 (em paralelo)

- [ ] **T-04.** Chamar a distribuição da NF-e pela biblioteca de código aberto, com um simulador da SEFAZ para os testes. (depois de T-03)
- [ ] **T-08.** Montar a tela com a lista de notas dos dois CNPJs, com a chave de acesso e os dados do resumo ou do XML. (depois de T-02)
- [ ] **T-09.** Mostrar na tela um aviso quando um CNPJ ficar duas horas sem consulta. (depois de T-02)

### Onda 4

- [ ] **T-05.** Implementar a rodada, que busca lotes seguidos desde o último NSU até o maior NSU e grava cada lote com o NSU novo na mesma transação. (depois de T-02, T-04)

### Onda 5 (em paralelo)

- [ ] **T-06.** Marcar a próxima rodada de cada CNPJ para uma hora depois da última resposta, inclusive após a rejeição 656 e após um reinício. (depois de T-05)
- [ ] **T-07.** Recuperar a sequência depois de uma queda, acertando o NSU pelo valor que a SEFAZ devolve e buscando por NSU o que faltou, até 20 consultas por hora. (depois de T-05)

## Fica fora

- Ciência da operação e guarda do XML no storage do ERP, que são a fase 2.
- Contas de usuário e instalação no servidor da empresa, que são a fase 3.
- CT-e, que é a fase 6.
- Tratamento de cancelamento, que é a fase 7. Nesta fase o evento só é gravado.

## Entregáveis

- A tela de notas e a consulta de hora em hora funcionando em uma máquina de desenvolvimento, com o ambiente de homologação da SEFAZ.
- O simulador da SEFAZ usado pelos testes.

## Pronto quando

- [ ] Uma nota emitida contra a matriz e outra contra a filial de Joinville aparecem na tela depois da consulta. **Verificar:** Teste automático em que o simulador devolve uma nota por CNPJ. Depois, uma rodada em homologação, conferindo a tela e o registro de consultas.
- [ ] A consulta seguinte parte do último NSU guardado, e o NSU de um CNPJ não altera o do outro. **Verificar:** Teste automático que termina a consulta da matriz no NSU 1500 e confere que a próxima parte de 1500 e que o NSU de Joinville não mudou.
- [ ] Depois de uma consulta às 10:00 sem documento novo, nada sai para o mesmo CNPJ antes das 11:00, mesmo com reinício no meio. **Verificar:** Teste automático com relógio simulado que reinicia as rotinas às 10:30 e conta as chamadas recebidas pelo simulador.
- [ ] Em 24 horas sem falha, cada CNPJ tem uma rodada por hora no registro de consultas. **Verificar:** Teste automático com relógio simulado que avança 24 horas e confere uma rodada por hora para cada CNPJ.
- [ ] Uma falha na gravação de um lote não avança o NSU nem deixa documento pela metade. **Verificar:** Teste automático que força um erro no meio da transação e confere que o NSU e a tabela de documentos ficaram como antes.

## Requisitos

### RF-01

O sistema deve buscar as notas de fornecedor na SEFAZ pela Distribuição DF-e.

**Critérios de aceite**

- Dada uma NF-e emitida contra um CNPJ consultado e disponível na Distribuição DF-e, quando a consulta seguinte termina, então a nota aparece no sistema sem que o fornecedor tenha mandado e-mail.

### RF-02

O sistema deve consultar o CNPJ da matriz e o CNPJ da filial de Joinville.

**Critérios de aceite**

- Dada uma nota emitida contra a matriz e outra contra a filial de Joinville, quando os dois CNPJs são consultados, então as duas notas aparecem no sistema.

### RF-03

Quando uma consulta à SEFAZ terminar, o sistema deve guardar o último NSU recebido do CNPJ consultado.

**Critérios de aceite**

- Dada uma consulta que terminou no NSU 1500, quando a consulta seguinte do mesmo CNPJ começa, então ela parte do NSU 1500.
- Dada uma consulta da matriz, quando o NSU dela é gravado, então o NSU guardado da filial de Joinville não muda.

### RF-04

O sistema deve consultar a SEFAZ de hora em hora para cada CNPJ.

**Critérios de aceite**

- Em 24 horas de funcionamento sem falha, o registro de consultas mostra uma consulta por hora para cada um dos dois CNPJs.

### RN-01

Depois de uma consulta sem documento novo, o mesmo CNPJ só pode ser consultado de novo após uma hora, para evitar a rejeição 656 (consumo indevido).

**Critérios de aceite**

- Dada uma consulta às 10:00 sem documento novo, nenhuma outra consulta do mesmo CNPJ sai antes das 11:00.

## Notas para o agente

- A linguagem ainda não foi escolhida. Decida com o cliente antes da T-01. A biblioteca dela precisa cobrir a distribuição da NF-e, a do CT-e e a manifestação.
- Leia as notas técnicas vigentes da NF-e no portal oficial antes da T-04. A arquitetura usou uma cópia de terceiro.
- O certificado A1 de homologação e o acesso ao ambiente de teste do ERP foram prometidos por Thiago na reunião. Confirme se chegaram.
- Antes da primeira consulta em produção, confirme que nem o ERP nem o contador usam a distribuição dos dois CNPJs.
- Se um CNPJ nunca usou a distribuição da NF-e, as notas anteriores à primeira consulta não vêm por NSU.
- Grave todo documento recebido, inclusive eventos e tipos que o sistema ainda não trata. A fase 7 usa os cancelamentos.
- A agenda já nasce com uma coluna de serviço (NF-e ou CT-e). A fase 6 cria as linhas de CT-e.
- A fase 4 depende de respostas do cliente sobre o ERP. Peça essas respostas já nesta fase.

_Gerado pelo Lintel de roadmap.yaml._
