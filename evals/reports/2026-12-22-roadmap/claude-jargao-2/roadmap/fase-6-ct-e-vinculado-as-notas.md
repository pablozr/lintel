# Fase 6: CT-e vinculado às notas

Estado: não iniciada  
Depende de: 2  
ADRs: [0002](../adr/0002-integrar-direto-com-a-sefaz-usando-java-nfe-e-java-cte.md), [0003](../adr/0003-guardar-a-agenda-de-consultas-e-o-nsu-no-postgresql.md), [0005](../adr/0005-guardar-os-xmls-no-storage-do-erp-e-o-indice-no-postgresql.md)

## Objetivo

O fiscal vê os CT-es dos dois CNPJs e a quais notas cada frete pertence.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-33.** Chamar a distribuição de CT-e com a biblioteca Java_CTe e guardar respostas de exemplo para os testes.
- [ ] **T-35.** Criar a tabela de CT-es e gravar os dados de cada um, enviando o XML ao storage do ERP pela tarefa que já existe.

### Onda 2 (em paralelo)

- [ ] **T-34.** Incluir na agenda uma linha de CT-e para cada CNPJ, com NSU e espera de uma hora próprios, e gravar o lote com o NSU na mesma transação. (depois de T-33)
- [ ] **T-36.** Vincular o CT-e às NF-es pelas chaves de acesso que vêm nele e guardar a chave da nota que ainda não chegou, para vincular quando ela chegar. (depois de T-35)

### Onda 3

- [ ] **T-37.** Mostrar a lista de CT-es com as notas vinculadas e, na tela da nota, os CT-es dela. (depois de T-36)

## Fica fora

- Rateio do frete quando uma nota vem em vários CT-es, sem fase até a PA-01 ser respondida.
- Lançamento do CT-e no ERP, que nenhum requisito pede.

## Entregáveis

- Lista de CT-es com o vínculo às notas.

## Pronto quando

- [ ] Um CT-e disponível para qualquer um dos dois CNPJs aparece no sistema após a consulta seguinte. **Verificar:** Teste automático com um lote de exemplo para cada CNPJ. Depois, fazer uma consulta em homologação e conferir a resposta no registro.
- [ ] Um CT-e com as chaves de três notas do sistema aparece vinculado às três. **Verificar:** Teste automático com três notas e um CT-e, conferindo os três vínculos na tela.
- [ ] Um CT-e que chega antes da nota é vinculado quando ela chega. **Verificar:** Teste automático que processa o CT-e, depois a nota, e confere o vínculo.
- [ ] A consulta de CT-e respeita a espera de uma hora e não muda o NSU da NF-e. **Verificar:** Teste automático com relógio simulado, que também compara o NSU de NF-e antes e depois.

## Requisitos

### RF-13

O sistema deve buscar os CT-es pela distribuição da SEFAZ.

**Critérios de aceite**

- Dado um CT-e disponível na distribuição para um dos dois CNPJs, quando a consulta seguinte termina, então o CT-e aparece no sistema.

### RF-14

Quando receber um CT-e, o sistema deve vinculá-lo às NF-es pelas chaves de acesso que vêm dentro dele.

**Critérios de aceite**

- Dado um CT-e com a chave de uma NF-e que está no sistema, quando ele é processado, então o CT-e aparece vinculado a essa NF-e.
- Dado um CT-e com as chaves de três NF-es que estão no sistema, quando ele é processado, então o CT-e aparece vinculado às três.

### RN-01

Depois de uma consulta sem documento novo, o mesmo CNPJ só pode ser consultado de novo após uma hora, para evitar a rejeição 656 (consumo indevido).

**Critérios de aceite**

- Dada uma consulta às 10:00 sem documento novo, nenhuma outra consulta do mesmo CNPJ sai antes das 11:00.

## Notas para o agente

- PA-01 está aberta. Um CT-e pode ter várias notas, e uma nota pode ter vários CT-es. Grave o vínculo sem valor de rateio.
- PA-10 está aberta. Falta saber se os cinco anos valem para o CT-e. O sistema guarda o XML dele do mesmo modo e não o apaga.
- Confira a NT 2015.002 antes da T-33.

_Gerado pelo Lintel de roadmap.yaml._
