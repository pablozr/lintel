# Fase 7: Operação em produção

Estado: não iniciada  
Depende de: 5, 6  
ADRs: [0001](../adr/0001-rodar-um-unico-sistema-em-dois-processos.md), [0002](../adr/0002-guardar-tarefas-agenda-e-avisos-no-postgresql.md), [0003](../adr/0003-falar-direto-com-a-sefaz-em-java-com-a-biblioteca-wmixvideo.md), [0004](../adr/0004-gravar-o-lote-no-postgresql-e-guardar-o-xml-no-storage-do.md), [0006](../adr/0006-hospedar-tudo-em-uma-maquina-virtual-com-docker-compose.md)

## Objetivo

O sistema roda no servidor da empresa, avisa quando algo para e pode ser recuperado de um backup.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-38.** Preparar o Docker Compose de produção, com reinício automático e o certificado A1 como arquivo secreto só no processo de segundo plano.
- [ ] **T-41.** Mostrar na tela um aviso quando um CNPJ passar de duas horas sem consulta concluída, calculado pela aplicação web.
- [ ] **T-42.** Avisar na tela, com antecedência configurável, que o certificado A1 vai vencer.
- [ ] **T-43.** Criar a tarefa periódica que confere se cada XML existe no storage e se o hash bate, e avisa quando não bate.

### Onda 2 (em paralelo)

- [ ] **T-39.** Criar o backup diário do banco, com cópia fora da máquina. (depois de T-38)
- [ ] **T-44.** Criar o alerta de espaço em disco da máquina do banco. (depois de T-38)

### Onda 3

- [ ] **T-40.** Escrever e testar o procedimento de restauração, com a recuperação dos documentos do intervalo sem causar a rejeição 656. (depois de T-39)

## Fica fora

- Alta disponibilidade. A máquina é um ponto único de falha aceito na ADR 0006.
- Backup do storage do ERP, que é de quem cuida do ERP.
- Aviso por e-mail, que depende da PA-05.

## Entregáveis

- O sistema no ar na máquina virtual da empresa.
- Procedimento de restauração escrito e testado.

## Pronto quando

- [ ] Os processos voltam sozinhos depois de uma falha. **Verificar:** Encerrar à força o programa dentro do contêiner do processo de segundo plano e reiniciar a máquina virtual. Nos dois casos os contêineres voltam, e a consulta seguinte acontece no horário marcado.
- [ ] A parada do processo de segundo plano aparece na tela. **Verificar:** Parar o processo de segundo plano e simular a passagem de mais de duas horas. O aviso aparece para os dois CNPJs com esse processo ainda parado.
- [ ] O backup do dia pode ser restaurado. **Verificar:** Seguir o procedimento numa máquina de teste com a cópia guardada fora do servidor. As notas aparecem, e os documentos do intervalo são recuperados sem rejeição 656.
- [ ] Um XML perdido ou alterado no storage gera aviso. **Verificar:** Num ambiente de teste, remover um arquivo e alterar outro. A tarefa periódica cria um aviso para cada um.
- [ ] Os avisos de certificado e de disco funcionam. **Verificar:** Usar um certificado de teste perto do vencimento e um limite de disco abaixo do uso atual. Os dois avisos aparecem.
- [ ] As consultas saem de hora em hora por um dia inteiro. **Verificar:** Ler o registro de consultas de 24 horas sem falha. Para cada CNPJ e serviço, a próxima começa logo depois de completar 60 minutos do fim da anterior.

## Requisitos

### RF-04

O sistema deve consultar a SEFAZ de hora em hora para cada CNPJ.

**Critérios de aceite**

- Em 24 horas de funcionamento sem falha, o registro de consultas mostra uma consulta por hora para cada um dos dois CNPJs.

### RNF-01

O sistema deve guardar o XML das notas por cinco anos.

**Critérios de aceite**

- Um XML guardado há 4 anos e 11 meses pode ser localizado e baixado.
- Nenhuma rotina do sistema apaga um XML com menos de cinco anos de guarda.

### RNF-02

O sistema deve guardar os XMLs no storage do ERP.

**Critérios de aceite**

- Dado um XML baixado pelo sistema, quando se consulta o storage do ERP, então o arquivo está lá.

## Notas para o agente

- Confirme com o cliente se perder até um dia de registros num desastre é aceitável. Se não for, o backup diário não basta, e a ADR 0006 volta para a arquitetura.
- As ADRs 0003, 0005 e 0007 precisam estar aceitas antes da entrada em produção.
- A produção precisa do certificado A1 de produção. A reunião só tratou do de homologação.
- Não se sabe quem cuida do servidor nem com quantos dias de antecedência o aviso do certificado deve sair. Pergunte ao cliente.
- A guarda de cinco anos depende do backup do storage do ERP. Confirme com Thiago que ele existe.
- Confirme que nenhum outro programa consulta os mesmos CNPJs por NSU. O sistema antigo já causou bloqueio.

_Gerado pelo Lintel de roadmap.yaml._
