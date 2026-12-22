# Fase 2: Ciência automática e XML guardado

Estado: não iniciada  
Depende de: 1  
ADRs: [0004](../adr/0004-enviar-manifestacoes-e-lancamentos-por-uma-fila-no.md), [0005](../adr/0005-guardar-os-xmls-no-storage-do-erp-e-o-indice-no-postgresql.md)

## Objetivo

A nota recebe ciência sem ação de ninguém, e o fiscal baixa o XML completo pela tela.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-10.** Criar a tabela de tarefas e o executor, que reserva cada tarefa com SKIP LOCKED, envia e tenta de novo se falhar.

### Onda 2 (em paralelo)

- [ ] **T-11.** Gravar a tarefa de ciência na mesma transação que grava o resumo da nota. (depois de T-10)
- [ ] **T-12.** Enviar a ciência ao serviço de eventos da SEFAZ com a Java_NFe e tratar a resposta de evento já registrado como sucesso. (depois de T-10)
- [ ] **T-13.** Copiar cada XML para o storage do ERP por uma tarefa, conferir o hash SHA-256 e só então apagar a cópia temporária do banco. O banco guarda o caminho e o hash. (depois de T-10)

### Onda 3 (em paralelo)

- [ ] **T-14.** Mostrar na tela da nota a situação da ciência (pendente, enviada ou falhando) e o botão que baixa o XML completo. (depois de T-13)
- [ ] **T-15.** Criar a conferência diária que procura arquivo faltando ou com hash diferente no storage e mostra um aviso na tela. (depois de T-13)

## Fica fora

- Confirmação, desconhecimento e operação não realizada, que são a fase 4.
- Rotina que apague XML antigo. Ela não existe em nenhuma fase.

## Entregáveis

- Fila de tarefas funcionando com o envio da ciência.
- XMLs no storage do ERP, com download pela tela.

## Pronto quando

- [ ] O resumo de uma nota gera o envio da ciência sem ação de usuário. **Verificar:** Teste automático que recebe um resumo e confere uma única tarefa de ciência e o envio ao serviço de eventos simulado. Depois, repetir em homologação com uma nota de teste.
- [ ] Com a SEFAZ fora do ar, a ciência fica pendente e sai quando o serviço volta. **Verificar:** Teste automático em que o serviço simulado falha e depois responde. A tarefa termina como enviada.
- [ ] O XML completo liberado fica guardado no storage do ERP e ligado à nota. **Verificar:** Processar uma consulta com o XML completo, conferir o arquivo no storage de teste e baixar o mesmo conteúdo pela tela.
- [ ] Com o storage fora do ar, nenhum XML se perde e a SEFAZ não é consultada de novo. **Verificar:** Teste automático que derruba o storage simulado, confere a cópia no banco e, com o storage de volta, confere o arquivo e o hash.
- [ ] Um XML guardado há 4 anos e 11 meses pode ser localizado e baixado. **Verificar:** Teste automático com uma nota de data antiga. Revisar também o código e conferir que nenhuma rotina apaga arquivo do storage.
- [ ] Um arquivo removido ou alterado no storage gera aviso. **Verificar:** Apagar um arquivo e alterar outro no storage de teste, rodar a conferência diária e ver os dois avisos na tela.

## Requisitos

### RF-05

Quando chegar o resumo de uma nota, o sistema deve manifestar ciência da operação automaticamente.

**Critérios de aceite**

- Dado o resumo de uma nota recebido da SEFAZ, quando o sistema o processa, então a ciência da operação é enviada à SEFAZ sem ação de usuário.

### RF-06

Quando a SEFAZ liberar o XML completo de uma nota, o sistema deve baixar esse XML.

**Critérios de aceite**

- Dada uma nota com ciência registrada e XML completo liberado, quando a consulta seguinte termina, então o XML completo está guardado e ligado à nota.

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

- A forma de acesso ao storage do ERP não está nos requisitos. Peça a Thiago o endereço, o protocolo e as permissões antes da T-13.
- A ciência tem prazo de 10 dias desde a autorização da nota. Na primeira consulta podem vir notas mais antigas, e os requisitos não dizem o que fazer com elas. Mostre a recusa da SEFAZ como falha na tela.
- PA-10 está aberta. Falta saber de qual data contam os cinco anos e se eles valem para o CT-e. Como nada é apagado, isso não bloqueia a fase.
- Confirme que o ERP não apaga esses arquivos por conta própria.
- As fases 4 e 5 usam a mesma tabela de tarefas. O tipo da tarefa precisa aceitar as outras manifestações e o lançamento.

_Gerado pelo Lintel de roadmap.yaml._
