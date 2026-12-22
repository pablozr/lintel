# Fase 6: CT-e ligado às notas

Estado: não iniciada  
Depende de: 2  
ADRs: [0002](../adr/0002-guardar-tarefas-agenda-e-avisos-no-postgresql.md), [0003](../adr/0003-falar-direto-com-a-sefaz-em-java-com-a-biblioteca-wmixvideo.md), [0004](../adr/0004-gravar-o-lote-no-postgresql-e-guardar-o-xml-no-storage-do.md)

## Objetivo

Os CT-es dos dois CNPJs aparecem no sistema, cada um ligado às notas que transporta.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-32.** Conferir na nota técnica do CT-e a espera entre consultas e registrar o que foi encontrado no repositório.

### Onda 2

- [ ] **T-33.** Consultar a distribuição de CT-e para os dois CNPJs, com NSU e agenda próprios, usando o executor da fase 1. (depois de T-32)

### Onda 3

- [ ] **T-34.** Gravar os dados do CT-e e copiar o XML para o storage do ERP com a tarefa da fase 2. (depois de T-33)

### Onda 4

- [ ] **T-35.** Ligar o CT-e a todas as NF-es cujas chaves ele traz e guardar a chave da nota que ainda não chegou. (depois de T-34)

### Onda 5 (em paralelo)

- [ ] **T-36.** Completar a ligação pendente quando a nota chegar. (depois de T-35)
- [ ] **T-37.** Mostrar a lista de CT-es, as notas de cada CT-e e os CT-es de cada nota. (depois de T-35)

## Fica fora

- Rateio do frete de uma nota com vários CT-es, que depende da PA-01.
- Lançamento do CT-e no ERP, que nenhum requisito pede.

## Entregáveis

- Tela de CT-es com as notas ligadas.

## Pronto quando

- [ ] Um CT-e disponível para um dos dois CNPJs aparece no sistema. **Verificar:** Em homologação, rodar a consulta e abrir a lista de CT-es. O documento aparece, e o XML está no storage do ERP.
- [ ] O CT-e é ligado a todas as notas que cita. **Verificar:** Teste automático com um CT-e de uma chave e outro de três chaves, todas de notas no sistema. O primeiro tem uma ligação, e o segundo tem três.
- [ ] A ligação funciona quando o CT-e chega antes da nota. **Verificar:** Teste automático que processa o CT-e e depois a nota. A ligação aparece sem ação de usuário.
- [ ] A consulta de CT-e não mexe na de NF-e. **Verificar:** Teste automático com SEFAZ simulada. Uma consulta de CT-e da matriz não muda o NSU de NF-e dela nem os NSUs da filial, e a próxima consulta de CT-e fica para 60 minutos depois.

## Requisitos

### RF-03

Quando uma consulta à SEFAZ terminar, o sistema deve guardar o último NSU recebido do CNPJ consultado.

**Critérios de aceite**

- Dada uma consulta que terminou no NSU 1500, quando a consulta seguinte do mesmo CNPJ começa, então ela parte do NSU 1500.
- Dada uma consulta da matriz, quando o NSU dela é gravado, então o NSU guardado da filial de Joinville não muda.

### RF-04

O sistema deve consultar a SEFAZ de hora em hora para cada CNPJ.

**Critérios de aceite**

- Em 24 horas de funcionamento sem falha, o registro de consultas mostra uma consulta por hora para cada um dos dois CNPJs.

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

### RNF-02

O sistema deve guardar os XMLs no storage do ERP.

**Critérios de aceite**

- Dado um XML baixado pelo sistema, quando se consulta o storage do ERP, então o arquivo está lá.

## Notas para o agente

- Esta fase só depende da 2 e pode andar em paralelo com as fases 3, 4 e 5.
- A ADR 0003 está como proposta. A resposta sobre a linguagem e o certificado vale também para o CT-e.
- A RN-01 fala em uma hora por CNPJ, e a ADR 0002 aplica por CNPJ e serviço. Se a T-32 mostrar que o limite é somado entre NF-e e CT-e, pare e leve à etapa de arquitetura.
- A PA-01 está aberta. Uma nota pode ter vários CT-es ligados, e o sistema mostra todos sem dividir valor.

_Gerado pelo Lintel de roadmap.yaml._
