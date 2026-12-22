# Fase 2: XML completo guardado no storage do ERP

Estado: não iniciada  
Depende de: 1  
ADRs: [0004](../adr/0004-enviar-manifestacoes-e-lancamentos-por-uma-fila-no.md), [0005](../adr/0005-guardar-o-xml-no-storage-do-erp-com-indice-no-postgresql.md)

## Objetivo

O sistema dá ciência sozinho, baixa o XML completo e o guarda no storage do ERP, de onde ele pode ser baixado pela tela.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-10.** Criar a tabela de fila de envios, com chave única por envio, estado, tentativas e resposta recebida.
- [ ] **T-13.** Ligar à nota o XML completo que chega em uma consulta seguinte, com um NSU novo.

### Onda 2 (em paralelo)

- [ ] **T-11.** Criar a rotina que lê a fila com SKIP LOCKED, envia a manifestação à SEFAZ, tenta de novo se falhar e trata evento já registrado como sucesso. (depois de T-10)
- [ ] **T-12.** Pôr a ciência na fila na mesma transação que grava o resumo da nota. (depois de T-10)
- [ ] **T-14.** Copiar o XML para o storage do ERP com a chave de acesso no nome, conferir o hash, gravar chave, caminho e hash no banco e só então apagar a cópia temporária. (depois de T-13)

### Onda 3 (em paralelo)

- [ ] **T-15.** Criar a rotina diária que compara o índice do banco com o storage e mostra na tela os arquivos que faltam. (depois de T-14)
- [ ] **T-16.** Mostrar na tela da nota o estado da ciência, com "envio pendente" até a resposta, e o download do XML. (depois de T-10, T-14)

## Fica fora

- Confirmação, desconhecimento e operação não realizada, que são a fase 5.
- Lançamento no ERP pela fila, que é a fase 4.
- XML do CT-e, que é a fase 6.
- Exclusão de XML antigo. O sistema não apaga nada até a PA-10 ser respondida.

## Entregáveis

- A nota passa de resumo a XML completo sem ação de usuário.
- A pasta no storage do ERP com os XMLs, e o download pela tela.

## Pronto quando

- [ ] O resumo recebido gera o envio da ciência à SEFAZ sem ação de usuário. **Verificar:** Teste automático que entrega um resumo pelo simulador e confere que ele recebeu uma ciência com a chave da nota. Repetir em homologação.
- [ ] Com o XML liberado, ele fica no storage do ERP e ligado à nota depois da consulta seguinte. **Verificar:** Teste automático que confere o arquivo na pasta, o hash e a linha do índice. No ambiente de teste do ERP, abrir o arquivo pela pasta.
- [ ] Com o storage fora do ar, a consulta continua e o XML é copiado quando ele volta. **Verificar:** Teste automático que deixa a pasta indisponível, roda uma consulta, confere que o NSU avançou, devolve a pasta e confere o arquivo.
- [ ] Com a SEFAZ fora do ar, a ciência espera na fila. Se o envio se repete, a resposta de evento já registrado conta como sucesso. **Verificar:** Teste automático com o simulador recusando a primeira tentativa. Em homologação, enviar a mesma ciência duas vezes e conferir o estado da linha.
- [ ] Um XML guardado há 4 anos e 11 meses é localizado e baixado pela tela. **Verificar:** Teste automático com uma nota de data de guarda antiga que baixa o arquivo e compara o hash.
- [ ] Um arquivo que sumiu do storage aparece como aviso na tela. **Verificar:** Apagar à mão um arquivo do storage de teste, rodar a comparação e ver o aviso com a chave da nota.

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

- A PA-10 está aberta. Falta saber de quando contam os cinco anos e se valem para o CT-e. Guarde a data de recebimento e a de emissão.
- Combine com quem cuida do ERP uma pasta exclusiva, sem limpeza automática e com backup.
- A ciência tem prazo de 10 dias na SEFAZ. Uma linha parada na fila precisa ficar visível na tela.
- A tabela de fila recebe outros tipos nas fases 4 e 5. Deixe o tipo do envio em uma coluna.

_Gerado pelo Lintel de roadmap.yaml._
