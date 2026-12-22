# Fase 2: Pedido gravado no ERP

Estado: não iniciada  
Depende de: 1  
ADRs: [0003](../adr/0003-identificar-cada-pedido-por-um-codigo-unico-criado-no.md), [0004](../adr/0004-entregar-os-pedidos-ao-erp-por-uma-fila-no-postgresql.md), [0008](../adr/0008-rodar-um-so-processo-na-nuvem-com-postgresql-gerenciado.md)

## Objetivo

O pedido enviado pelo app aparece no ERP de homologação como "pendente de faturamento", sem digitação e sem repetição.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-07.** Testar a API do ERP de homologação e registrar as respostas a quatro perguntas: se é acessível da nuvem, se aceita um código externo, se permite buscar por ele e se permite ler clientes, carteiras, preços, estoque, títulos e pedidos.
- [ ] **T-08.** Criar a tabela de fila e gravar o item na mesma transação que libera o pedido.

### Onda 2

- [ ] **T-09.** Criar a tarefa de fundo, no mesmo processo da API, que lê a fila e grava o pedido no ERP com o código único e o status "pendente de faturamento". (depois de T-07, T-08)

### Onda 3 (em paralelo)

- [ ] **T-10.** Marcar como "incerto" o item sem resposta do ERP e procurar o pedido pelo código único antes de reenviar. (depois de T-09)
- [ ] **T-11.** Repetir as tentativas com espera crescente e gerar um alerta para item parado na fila. (depois de T-09)

## Fica fora

- Pedido que espera a aprovação do supervisor (parte do RF-08), que é a fase 5. Aqui todo pedido é sem desconto e entra direto na fila.
- Leitura dos dados do ERP para o app, que são as fases 3, 4 e 6.
- Publicação do servidor na nuvem, que é a fase 7. Aqui se testa só o acesso ao ERP a partir dela.

## Entregáveis

- Pedido feito no app visível no ERP de homologação.
- Registro com as respostas da T-07.

## Pronto quando

- [ ] Um pedido enviado pelo app aparece no ERP de homologação com o status "pendente de faturamento". **Verificar:** Concluir um pedido no app e procurá-lo no ERP de homologação. Produtos, quantidades e status conferem.
- [ ] Com o ERP fora do ar, a API continua recebendo pedidos, e eles entram no ERP quando ele volta. **Verificar:** Teste automático com um ERP simulado que falha e depois volta. Os pedidos recebidos na queda chegam uma vez cada.
- [ ] Quando o ERP grava o pedido e a resposta se perde, não surge um segundo pedido. **Verificar:** Teste automático com um ERP simulado que grava e corta a resposta. O item passa por "incerto" e o ERP simulado termina com um só pedido.
- [ ] Um item parado na fila gera alerta. **Verificar:** Teste automático que mantém o ERP simulado fora do ar e confere a emissão do alerta.

## Requisitos

### RF-08

Quando um pedido for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento".

**Critérios de aceite**

- Dado um pedido aprovado, quando ele é enviado pela API do ERP, então aparece no ERP com o status "pendente de faturamento", sem digitação do escritório.

## Notas para o agente

- Esta fase depende da documentação da API e do acesso ao ambiente de homologação, que Diego ficou de enviar.
- A ADR 0008 está como proposta. Se o ERP não for acessível da nuvem, pare e volte à arquitetura antes da fase 7.
- Se o ERP não aceitar um código externo, todo pedido incerto exige conferência do escritório.
- Se o ERP não permitir ler os dados, as fases 3, 4 e 6 não podem seguir como estão.
- PA-05 em aberto. Supõe-se que pedido com até 7% de desconto entra no ERP sem aprovação do escritório.
- O tempo que um item pode ficar parado antes do alerta não foi definido. Deixe em configuração e confirme.

_Gerado pelo Lintel de roadmap.yaml._
