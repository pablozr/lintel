# Fase 1: Notas da SEFAZ na tela

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-rodar-uma-unica-aplicacao-em-dois-processos.md), [0002](../adr/0002-integrar-direto-com-a-sefaz-usando-java-nfe-e-java-cte.md), [0003](../adr/0003-guardar-a-agenda-de-consultas-e-o-nsu-no-postgresql.md), [0005](../adr/0005-guardar-os-xmls-no-storage-do-erp-e-o-indice-no-postgresql.md), [0007](../adr/0007-hospedar-o-sistema-em-um-servidor-linux-na-rede-do-erp.md), [0008](../adr/0008-usar-contas-proprias-com-os-papeis-fiscal-e-almoxarifado.md)

## Objetivo

O fiscal entra no sistema e vê as notas emitidas contra a matriz e a filial de Joinville, sem depender de e-mail.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-01.** Criar o projeto Java com uma base de código que inicia como aplicação web ou como processo de segundo plano, ligada ao PostgreSQL e com migrações.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar as tabelas de notas, de documentos recebidos, de registro de consultas e de agenda. A agenda tem uma linha por CNPJ e por serviço, com o último NSU e a hora da próxima consulta. (depois de T-01)
- [ ] **T-03.** Criar o módulo separado de certificado e assinatura, que lê o A1 e a senha de arquivos de fora do repositório. (depois de T-01)
- [ ] **T-08.** Criar contas com os papéis fiscal e almoxarifado, senha em Argon2id, sessão no servidor e uma forma de criar e desativar contas. (depois de T-01)

### Onda 3 (em paralelo)

- [ ] **T-04.** Chamar a distribuição de NF-e com a biblioteca Java_NFe e guardar respostas de exemplo para os testes, incluindo lote com documentos, consulta sem documento novo e rejeição 656. (depois de T-03)
- [ ] **T-05.** Gravar o lote recebido e o novo NSU na mesma transação do PostgreSQL. (depois de T-02)
- [ ] **T-09.** Montar a tela com a lista de notas dos dois CNPJs e a hora da última consulta de cada um, só para quem entrou no sistema. (depois de T-02, T-08)

### Onda 4 (em paralelo)

- [ ] **T-06.** Ler os documentos do lote e criar ou atualizar a nota pela chave de acesso, a partir do resumo ou do XML completo. (depois de T-05)
- [ ] **T-07.** Executar a agenda no processo de segundo plano. Ele pede lotes até não haver documento novo e marca a próxima consulta para uma hora após a última resposta, com alguns segundos de folga. Após a rejeição 656, também espera uma hora. (depois de T-04, T-05)

## Fica fora

- Ciência da operação e guarda do XML no storage, que são a fase 2.
- Consulta de CT-e e a espera de uma hora desse serviço, que são a fase 6.
- Instalação no servidor da empresa e a prova de 24 horas de consultas, que são a fase 7.

## Entregáveis

- Os dois processos e o banco rodando numa máquina de desenvolvimento, com a consulta ao ambiente de homologação da SEFAZ.
- A tela de notas com login.

## Pronto quando

- [ ] Uma nota emitida contra a matriz e outra contra a filial de Joinville aparecem na tela após a consulta seguinte. **Verificar:** Teste automático com um lote de exemplo para cada CNPJ, que confere as duas notas na lista. Depois, repetir uma consulta real no ambiente de homologação e conferir a resposta no registro de consultas.
- [ ] A consulta seguinte parte do último NSU, e o NSU de um CNPJ não muda o do outro. **Verificar:** Teste automático que termina uma consulta da matriz no NSU 1500 e confere que a próxima parte de 1500 e que o NSU da filial continua igual.
- [ ] Nenhuma consulta do mesmo CNPJ sai antes de uma hora depois de uma resposta sem documento novo ou de uma rejeição 656. **Verificar:** Teste automático com relógio simulado. Após a resposta das 10:00, não há consulta às 10:59, e há uma logo depois das 11:00.
- [ ] Uma falha ao gravar o lote não avança o NSU. **Verificar:** Teste automático que força um erro na transação e confere que nem o lote nem o NSU novo foram gravados.
- [ ] Quem não entrou no sistema não vê as notas. **Verificar:** Abrir o endereço da lista sem sessão e conferir que o sistema pede login.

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

- Thiago ficou de passar o certificado A1 de homologação. Sem ele, a chamada real da T-04 não pode ser provada.
- A arquitetura define Java, mas não define a tecnologia das telas. Confirme com a equipe antes da T-08 e da T-09.
- A escolha de Java é uma suposição da ADR 0002. Confirme que a equipe pode mantê-lo antes da T-01.
- Confira as notas técnicas 2014.002 e 2020.001 no portal oficial, porque a arquitetura leu cópias de terceiros.
- Guarde também os documentos que esta fase não trata, como o evento de cancelamento. A fase 5 usa esses documentos.
- Não consulte um CNPJ que outro sistema também consulte, porque os dois podem ser bloqueados pela rejeição 656.

_Gerado pelo Lintel de roadmap.yaml._
