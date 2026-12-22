# Fase 2: Pedido dentro do ERP

Estado: não iniciada  
Depende de: 1  
ADRs: [0003](../adr/0003-identificar-cada-pedido-por-um-uuid-criado-no-aparelho.md), [0005](../adr/0005-integrar-com-o-erp-por-uma-fila-no-postgresql.md)

## Objetivo

O pedido enviado pelo app aparece no ERP de homologação como "pendente de faturamento", sem digitação.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-09.** Conferir na documentação e na homologação se a API do ERP aceita referência externa, permite consultar por ela e expõe clientes, carteiras, preços, estoque, vencimentos e pedidos anteriores. Registrar o resultado de cada item no repositório.
- [ ] **T-10.** Criar a tabela de saída e gravar nela uma linha na mesma transação em que o pedido é liberado.

### Onda 2 (em paralelo)

- [ ] **T-11.** Criar o cliente da API do ERP, que grava o pedido com o status "pendente de faturamento" e o UUID como referência, e que consulta por essa referência. (depois de T-09)
- [ ] **T-12.** Criar um ERP simulado para os testes, que sabe demorar, cair e perder a resposta depois de gravar. (depois de T-09)

### Onda 3

- [ ] **T-13.** Criar o integrador em segundo plano, no mesmo programa da API, que lê a tabela de saída com FOR UPDATE SKIP LOCKED, com limite configurável de envios simultâneos. (depois de T-10, T-11)

### Onda 4

- [ ] **T-14.** Tratar as falhas no integrador. Falha certa é tentada de novo. Resposta perdida leva a uma consulta pela referência antes de repetir. Se a consulta não for possível, o pedido fica marcado para conferência humana. (depois de T-12, T-13)

## Fica fora

- Pedido com desconto acima de 7%, que só chega ao ERP depois da aprovação, na fase 5.
- Cópia dos dados do ERP para o nosso banco, que começa na fase 3.
- Tela para a conferência humana. Nesta fase o pedido fica marcado no banco.
- ERP de produção, que entra na fase 8.

## Entregáveis

- Um pedido feito no app e visível no ERP de homologação.
- O resultado da conferência da API do ERP, item por item.

## Pronto quando

- [ ] Um pedido enviado pelo app aparece no ERP de homologação como "pendente de faturamento". **Verificar:** Concluir um pedido no app, esperar o integrador e abrir o pedido no ERP de homologação. Cliente, itens, quantidades e status conferem.
- [ ] Com o ERP fora do ar, os pedidos continuam sendo recebidos e entram no ERP quando ele volta. **Verificar:** Teste automático que derruba o ERP simulado, envia pedidos, recebe a confirmação da API, religa o simulado e encontra todos os pedidos nele.
- [ ] Uma resposta perdida do ERP não cria um segundo pedido. **Verificar:** Teste automático em que o ERP simulado grava e não responde. Depois das novas tentativas, há um só pedido com aquele UUID.
- [ ] Um envio duvidoso sem consulta possível não é repetido. **Verificar:** Teste automático com a consulta desligada no ERP simulado. O pedido fica marcado para conferência humana, e o simulado recebe um só envio.

## Requisitos

### RF-08

Quando um pedido for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento".

**Critérios de aceite**

- Dado um pedido aprovado, quando ele é enviado pela API do ERP, então aparece no ERP com o status "pendente de faturamento", sem digitação do escritório.

## Notas para o agente

- Depende da documentação da API e do acesso à homologação, que o Diego ficou de enviar. Sem eles, dá para fazer a T-10.
- Se a T-09 mostrar que falta algum item na API do ERP, pare e avise. A ADR 0005 supõe que todos existem, e as fases 3, 4, 6 e 7 dependem dos dados copiados.
- Os dados de exemplo do app precisam usar códigos de cliente e de produto que existam na homologação.
- Nesta fase todo pedido recebido é liberado na hora, porque o app ainda não tem desconto. Deixe a liberação num ponto só do código, porque as fases 4, 5 e 6 a condicionam.
- Em aberto: se o pedido com até 7% de desconto entra direto no ERP (PA-05). A arquitetura supôs que sim.
- Em aberto: em quanto tempo o pedido precisa estar no ERP (PA-06).
- Pergunte já ao Diego se a API do ERP de produção é acessível pela internet. A resposta decide a ADR 0008, usada na fase 8.

_Gerado pelo Lintel de roadmap.yaml._
