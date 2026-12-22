# Fase 7: Sistema na nuvem para os 22 vendedores

Estado: não iniciada  
Depende de: 6  
ADRs: [0002](../adr/0002-enviar-os-pedidos-pelo-agendador-do-android-quando-ha-rede.md), [0004](../adr/0004-entregar-os-pedidos-ao-erp-por-uma-fila-no-postgresql.md), [0008](../adr/0008-rodar-um-so-processo-na-nuvem-com-postgresql-gerenciado.md)

## Objetivo

O sistema roda na nuvem, recebe os pedidos dos 22 vendedores ao mesmo tempo e pode ser recuperado depois de uma falha.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-39.** Criar o PostgreSQL no Amazon RDS, na região de São Paulo, com backup automático e retenção definida.

### Onda 2 (em paralelo)

- [ ] **T-40.** Publicar o programa em uma máquina virtual em São Paulo, com conexão cifrada e reinício automático. (depois de T-39)
- [ ] **T-42.** Testar a restauração do backup em um banco separado e escrever o passo a passo. (depois de T-39)

### Onda 3 (em paralelo)

- [ ] **T-41.** Configurar os alertas de queda da API, de espaço em disco do banco e de item parado na fila. (depois de T-40)
- [ ] **T-43.** Criar e rodar o teste que simula 22 aparelhos enviando pedidos ao mesmo tempo, com respostas perdidas e reenvios. (depois de T-40)
- [ ] **T-44.** Instalar o app em um aparelho do modelo da empresa e repetir o caminho completo, do pedido sem internet ao ERP de homologação. (depois de T-40)

## Fica fora

- Segunda máquina para a API. A ADR 0008 aceita que o envio espere se a máquina parar.
- Loja online e troca do ERP, descartadas na reunião.
- Troca do ERP de homologação pelo de produção, que precisa de autorização da empresa.

## Entregáveis

- Sistema publicado na nuvem e ligado ao ERP de homologação.
- Passo a passo de restauração do banco.

## Pronto quando

- [ ] Com 22 aparelhos enviando ao mesmo tempo, todos os pedidos são recebidos, sem perda e sem repetição. **Verificar:** Rodar o teste da T-43 contra o servidor na nuvem e comparar os códigos enviados com os gravados. As duas listas são iguais, com uma linha por código.
- [ ] O programa volta sozinho depois de cair, e a queda gera alerta. **Verificar:** Encerrar o processo à força na máquina virtual. A API volta a responder sem intervenção, e o alerta chega.
- [ ] O banco pode ser recuperado a partir do backup. **Verificar:** Seguir o passo a passo da T-42 e comparar a contagem de pedidos do banco restaurado com a do original no ponto escolhido.
- [ ] No modelo de aparelho da empresa, o caminho completo funciona. **Verificar:** Em modo avião, gravar um pedido. Religar a rede e conferir que ele aparece no ERP de homologação como "pendente de faturamento".

## Requisitos

### RNF-01

O app deve funcionar no modelo de aparelho Android que a empresa fornece aos vendedores.

**Critérios de aceite**

- No modelo fornecido pela empresa, o app abre, registra um pedido sem internet e o envia quando a conexão volta.

### RNF-02

O sistema deve receber os pedidos dos 22 vendedores enviados ao mesmo tempo.

**Critérios de aceite**

- Com 22 aparelhos enviando pedidos ao mesmo tempo, 100% dos pedidos são recebidos, sem perda e sem repetição.

## Notas para o agente

- A ADR 0008 está como proposta. Só comece se a T-07 mostrou que o ERP é acessível da nuvem.
- Hospedagem e custo mensal não foram discutidos em reunião. Peça a aprovação antes de contratar.
- A retenção do backup não foi definida. Confirme antes da T-39.
- PA-06 em aberto. Sem o volume diário e o prazo até o ERP, o teste comprova recebimento sem perda, não tempo.
- A forma de instalar o app nos 22 aparelhos não foi definida. Confirme se há sistema de gestão dos aparelhos e o que a verificação de desenvolvedor do Google exige.
- Antes do uso real, resolva as perguntas em aberto que afetam pedidos, sobretudo a PA-01.

_Gerado pelo Lintel de roadmap.yaml._
