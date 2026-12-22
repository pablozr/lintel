# Fase 2: Ciência automática e XML completo no storage

Estado: não iniciada  
Depende de: 1  
ADRs: [0002](../adr/0002-guardar-tarefas-agenda-e-avisos-no-postgresql.md), [0003](../adr/0003-falar-direto-com-a-sefaz-em-java-com-a-biblioteca-wmixvideo.md), [0004](../adr/0004-gravar-o-lote-no-postgresql-e-guardar-o-xml-no-storage-do.md)

## Objetivo

O sistema manifesta ciência sozinho, recebe o XML completo e o deixa no storage do ERP, pronto para baixar pela tela.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-08.** Testar em homologação os quatro eventos de manifestação pela biblioteca e registrar o resultado de cada um no repositório.
- [ ] **T-10.** Reconhecer o XML completo que chega numa consulta seguinte e ligá-lo à nota do resumo.
- [ ] **T-11.** Copiar o XML para o storage do ERP por uma tarefa, conferir o hash, gravar caminho e hash e só então apagar a cópia temporária.

### Onda 2 (em paralelo)

- [ ] **T-09.** Gerar a tarefa de ciência na transação que grava o resumo da nota e enviar o evento à SEFAZ. (depois de T-08)
- [ ] **T-12.** Mostrar na tela o estado da nota (resumo, ciência enviada, XML completo) e permitir localizar e baixar o XML. (depois de T-10, T-11)

## Fica fora

- Confirmação, desconhecimento e operação não realizada pela tela, que são a fase 3. Aqui eles só são testados em homologação.
- Conferência periódica entre banco e storage, que é a fase 7.
- Leitura de NCM e CFOP do XML, que é a fase 4.

## Entregáveis

- Notas com ciência registrada e XML completo no storage do ERP.
- O registro do teste dos quatro eventos em homologação.

## Pronto quando

- [ ] O resumo de uma nota gera a ciência sem ação de usuário. **Verificar:** Em homologação, receber um resumo e conferir na tela que a ciência foi aceita pela SEFAZ, sem clicar em nada.
- [ ] A mesma ciência não é registrada duas vezes. **Verificar:** Teste automático que executa a mesma tarefa de ciência duas vezes. Fica um só evento de ciência para a nota.
- [ ] O XML completo está no storage do ERP e ligado à nota. **Verificar:** Abrir o storage no caminho gravado no banco e comparar o hash do arquivo com o do banco. Os dois são iguais.
- [ ] Uma queda do storage não perde XML. **Verificar:** Teste automático com o storage fora do ar. O NSU avança, a cópia temporária continua no banco e o arquivo é gravado quando o storage volta.
- [ ] Um XML antigo pode ser localizado e baixado. **Verificar:** Teste automático com uma nota guardada há 4 anos e 11 meses. A busca a encontra, e o download traz o mesmo hash.
- [ ] Nenhuma rotina apaga XML do storage. **Verificar:** Buscar no código as chamadas de exclusão no storage. Não há nenhuma.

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

- A ADR 0003 está como proposta. Se algum dos quatro eventos falhar na T-08, pare e leve o resultado à etapa de arquitetura.
- É preciso ter acesso de escrita e leitura ao storage do ERP. A reunião não disse como esse acesso é feito.
- A PA-10 está aberta: de quando contam os cinco anos e se valem para o CT-e. Ela não bloqueia a fase, porque nada é apagado.
- Guarde a data da ciência. A fase 3 usa essa data no alerta de 30 dias.

_Gerado pelo Lintel de roadmap.yaml._
