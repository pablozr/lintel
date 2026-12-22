# Fase 1: Notas da SEFAZ na tela

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-rodar-um-unico-sistema-em-dois-processos.md), [0002](../adr/0002-guardar-tarefas-agenda-e-avisos-no-postgresql.md), [0003](../adr/0003-falar-direto-com-a-sefaz-em-java-com-a-biblioteca-wmixvideo.md), [0004](../adr/0004-gravar-o-lote-no-postgresql-e-guardar-o-xml-no-storage-do.md), [0006](../adr/0006-hospedar-tudo-em-uma-maquina-virtual-com-docker-compose.md)

## Objetivo

As notas emitidas contra a matriz e a filial de Joinville aparecem numa tela, buscadas na SEFAZ de hora em hora.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-01.** Criar o projeto Java com os dois processos, web e segundo plano, e subir os dois com o PostgreSQL por Docker Compose.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar as tabelas de notas, documentos recebidos com o XML temporário, NSU por CNPJ e serviço, tarefas e registro de consultas. (depois de T-01)
- [ ] **T-04.** Consultar a distribuição de NF-e pela biblioteca wmixvideo/nfe, em homologação, com o certificado A1 lido de um arquivo secreto. (depois de T-01)

### Onda 3 (em paralelo)

- [ ] **T-03.** Criar o executor de tarefas, que reserva com SKIP LOCKED, tenta de novo se falhar e recupera tarefa presa. (depois de T-02)
- [ ] **T-05.** Buscar os lotes seguintes até acabar, para os dois CNPJs, e gravar cada lote com o novo NSU na mesma transação. (depois de T-02, T-04)
- [ ] **T-07.** Montar a tela com a lista de notas, o CNPJ consultado e o horário da última consulta de cada CNPJ. (depois de T-02)

### Onda 4

- [ ] **T-06.** Marcar a próxima consulta de cada CNPJ para 60 minutos depois do fim da anterior, inclusive depois de uma rejeição 656. (depois de T-03, T-05)

## Fica fora

- Ciência da operação, XML completo e cópia para o storage do ERP, que são a fase 2.
- Login, que é a fase 3. Até lá o sistema roda só em ambiente de teste.
- Consulta de CT-e, que é a fase 6.
- Emissão de nota de saída e SPED, que ficam fora do projeto (RN-07).

## Entregáveis

- Os dois processos e o banco subindo com um comando do Docker Compose.
- A tela com as notas dos dois CNPJs vindas da homologação da SEFAZ.

## Pronto quando

- [ ] Uma nota emitida contra a matriz e outra contra a filial aparecem na tela depois da consulta seguinte. **Verificar:** Em homologação, com uma nota disponível para cada CNPJ, rodar a consulta e abrir a lista. As duas notas aparecem, cada uma com o seu CNPJ.
- [ ] Cada consulta parte do último NSU do seu CNPJ. **Verificar:** Teste automático com SEFAZ simulada. A matriz termina no NSU 1500, a consulta seguinte dela parte do 1500, e o NSU da filial não muda.
- [ ] O intervalo de uma hora vale mesmo depois de um reinício. **Verificar:** Teste automático com relógio controlado. Uma consulta termina às 10h02 sem documento novo, o processo reinicia, nenhuma consulta do mesmo CNPJ sai antes das 11h02, e uma sai a partir desse horário.
- [ ] Uma rejeição 656 não gera insistência. **Verificar:** Teste automático em que a SEFAZ simulada responde 656. A próxima consulta desse CNPJ fica marcada para uma hora depois.
- [ ] Uma falha no meio da gravação não perde documento. **Verificar:** Teste automático que força erro ao gravar o lote. Nem os documentos nem o NSU novo ficam no banco.
- [ ] O sistema não tem função de nota de saída nem de SPED. **Verificar:** Percorrer as telas e a lista de rotas e confirmar que nenhuma emite nota ou gera SPED.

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

### RN-07

O projeto cobre só a entrada de notas; emissão de nota de saída e SPED ficam fora.

**Critérios de aceite**

- O sistema entregue não tem função de emitir nota de saída nem de gerar SPED.

## Notas para o agente

- A ADR 0003 está como proposta. Confirme antes de começar se a equipe usa Java ou .NET e se a matriz e a filial têm o mesmo CNPJ-base, para um certificado servir às duas.
- Thiago ficou de passar o certificado A1 de homologação. Sem ele, a T-04 não termina.
- Grave todo documento do lote, mesmo de tipo ainda não tratado, como o cancelamento. O NSU avança, e o documento não será pedido de novo.
- O NSU e a agenda já nascem separados por serviço, porque a fase 6 acrescenta o CT-e.
- O critério do RF-04 pede uma consulta por hora. Com 60 minutos contados do fim da anterior (ADR 0002), um dia pode fechar com 23. O critério do requisito precisa ser ajustado.
- Nenhum outro programa pode consultar os mesmos CNPJs por NSU durante os testes.

_Gerado pelo Lintel de roadmap.yaml._
