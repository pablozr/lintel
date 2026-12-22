# Fase 6: CT-e vinculado às notas

Estado: não iniciada  
Depende de: 2  
ADRs: [0002](../adr/0002-integrar-direto-com-os-servicos-da-sefaz-por-uma-biblioteca.md), [0003](../adr/0003-guardar-a-agenda-de-consultas-no-postgresql-uma-por-cnpj-e.md), [0005](../adr/0005-guardar-o-xml-no-storage-do-erp-com-indice-no-postgresql.md)

## Objetivo

Os CT-es dos dois CNPJs aparecem no sistema, ligados às NF-es que transportam.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-36.** Chamar a distribuição do CT-e pela biblioteca e acrescentar esse serviço ao simulador da SEFAZ.
- [ ] **T-38.** Criar o vínculo entre CT-e e NF-e pelas chaves de acesso que vêm dentro do CT-e, com uma linha por chave.

### Onda 2 (em paralelo)

- [ ] **T-37.** Criar as linhas de agenda de CT-e para os dois CNPJs, com NSU e espera próprios, e gravar os CT-es recebidos. (depois de T-36)
- [ ] **T-39.** Completar o vínculo pendente quando a NF-e chegar depois do CT-e. (depois de T-38)
- [ ] **T-41.** Mostrar a lista de CT-es, as notas de cada CT-e e os CT-es de cada nota. (depois de T-38)

### Onda 3

- [ ] **T-40.** Copiar o XML do CT-e para o storage do ERP com a mesma rotina da NF-e. (depois de T-37)

## Fica fora

- Rateio do frete quando uma nota vem em vários CT-es, que depende da PA-01.
- Lançamento do CT-e no ERP. Nenhum requisito pede.

## Entregáveis

- A tela de CT-es, com os vínculos visíveis dos dois lados.

## Pronto quando

- [ ] Um CT-e disponível para qualquer um dos dois CNPJs aparece na tela depois da consulta. **Verificar:** Teste automático com um CT-e por CNPJ no simulador. Depois, uma rodada em homologação.
- [ ] Um CT-e com as chaves de três NF-es que estão no sistema aparece vinculado às três. **Verificar:** Teste automático que processa esse CT-e e conta três vínculos. Repetir com uma chave só.
- [ ] Um CT-e que chega antes da NF-e fica vinculado quando ela chega. **Verificar:** Teste automático que processa o CT-e, depois a NF-e, e confere o vínculo.
- [ ] A consulta de CT-e não altera o NSU nem o horário da consulta de NF-e. **Verificar:** Teste automático que roda o CT-e da matriz e compara a linha de agenda de NF-e antes e depois.
- [ ] O XML do CT-e está no storage do ERP. **Verificar:** Teste automático que confere o arquivo, o hash e a linha do índice.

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

### RNF-02

O sistema deve guardar os XMLs no storage do ERP.

**Critérios de aceite**

- Dado um XML baixado pelo sistema, quando se consulta o storage do ERP, então o arquivo está lá.

## Notas para o agente

- Leia a nota técnica vigente do CT-e antes da T-36. A arquitetura leu a versão de 2016.
- A PA-01 está aberta. O vínculo aceita uma nota em vários CT-es, mas nada calcula rateio.
- A PA-10 está aberta. A arquitetura supõe que o CT-e segue a mesma guarda da NF-e.
- A SEFAZ guarda os CT-es por até três meses. Os mais antigos não vêm pela distribuição.

_Gerado pelo Lintel de roadmap.yaml._
