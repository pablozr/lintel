# Fase 8: Sistema no ar para os 22 vendedores

Estado: não iniciada  
Depende de: 5, 6, 7  
ADRs: [0002](../adr/0002-disparar-a-sincronizacao-pelo-jobscheduler-do-android.md), [0003](../adr/0003-identificar-cada-pedido-por-um-uuid-criado-no-aparelho.md), [0005](../adr/0005-integrar-com-o-erp-por-uma-fila-no-postgresql.md), [0006](../adr/0006-usar-login-individual-com-sessao-guardada-no-servidor.md), [0008](../adr/0008-hospedar-o-sistema-em-uma-maquina-na-aws-com-postgresql.md)

## Objetivo

Os vendedores usam o app na rota, pela internet, e os pedidos entram no ERP da empresa.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-44.** Criar em São Paulo a máquina EC2 e o RDS for PostgreSQL em uma zona, com o banco fechado para a internet, backup automático e recuperação a um ponto no tempo.

### Onda 2 (em paralelo)

- [ ] **T-45.** Publicar o programa da API e do integrador na máquina, com HTTPS e reinício automático. (depois de T-44)
- [ ] **T-48.** Restaurar o banco a um ponto no tempo num banco separado e escrever o passo a passo. (depois de T-44)

### Onda 3 (em paralelo)

- [ ] **T-46.** Ligar o integrador ao ERP, por VPN site a site se o ERP só for acessível pela rede interna. (depois de T-45)
- [ ] **T-47.** Criar alertas de queda do programa, de disco do banco e de pedido parado na fila do ERP. (depois de T-45)
- [ ] **T-50.** Cadastrar os vendedores, os supervisores e os aprovadores de cada região e instalar o app nos aparelhos. (depois de T-45)

### Onda 4

- [ ] **T-49.** Rodar o teste de 22 envios simultâneos contra o ambiente hospedado, com o ERP de homologação ou o simulado. (depois de T-46)

### Onda 5

- [ ] **T-51.** Trocar a homologação pelo ERP de produção, depois do aval do Diego, e acompanhar o primeiro pedido real até o ERP. (depois de T-47, T-48, T-49, T-50)

## Fica fora

- Banco em duas zonas (Multi-AZ). Nenhum requisito define disponibilidade.
- Loja online e troca do ERP, descartadas na reunião.

## Entregáveis

- O sistema publicado, com o app nos aparelhos dos vendedores.
- O passo a passo de restauração do banco, já testado.

## Pronto quando

- [ ] Um pedido feito sem sinal sobe pela internet do celular e entra no ERP. **Verificar:** No aparelho da empresa, concluir um pedido em modo avião e religar só os dados móveis. O pedido aparece no ERP ligado ao ambiente como "pendente de faturamento".
- [ ] Com 22 envios simultâneos no ambiente hospedado, não há perda nem repetição. **Verificar:** Rodar o teste da T-49 e comparar os UUIDs enviados com os do banco e os do ERP usado no teste. As listas são iguais.
- [ ] O programa volta sozinho depois de uma queda. **Verificar:** Encerrar o processo e, em outro teste, reiniciar a máquina, com pedidos na fila. O programa volta sem ação manual, e a fila é retomada.
- [ ] O banco pode ser restaurado. **Verificar:** Seguir o passo a passo da T-48 e encontrar no banco restaurado um pedido gravado antes do ponto escolhido.
- [ ] Os alertas chegam a quem cuida do sistema. **Verificar:** Provocar no ambiente de teste a parada do programa, um pedido parado na fila e o limite do alerta de disco. Os três avisos chegam.

## Requisitos

### RF-02

Quando a conexão voltar, o sistema deve enviar os pedidos gravados no aparelho sem ação do vendedor.

**Critérios de aceite**

- Dados 3 pedidos gravados sem internet, quando a conexão volta, então os 3 são enviados sem o vendedor apertar botão.

### RF-08

Quando um pedido for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento".

**Critérios de aceite**

- Dado um pedido aprovado, quando ele é enviado pela API do ERP, então aparece no ERP com o status "pendente de faturamento", sem digitação do escritório.

### RNF-01

O app deve funcionar no modelo de aparelho Android que a empresa fornece aos vendedores.

**Critérios de aceite**

- No modelo fornecido pela empresa, o app abre, registra um pedido sem internet e o envia quando a conexão volta.

### RNF-02

O sistema deve receber os pedidos dos 22 vendedores enviados ao mesmo tempo.

**Critérios de aceite**

- Com 22 aparelhos enviando pedidos ao mesmo tempo, 100% dos pedidos são recebidos, sem perda e sem repetição.

## Notas para o agente

- A ADR 0008 está como proposta: falta saber se a empresa aceita nuvem, com conta mensal, e se a API do ERP é acessível pela internet. Obtenha as respostas antes da T-44. Se o ERP só for acessível por dentro, a opção de servidor na empresa volta à mesa.
- A T-44 gera custo, que não foi estimado. Peça autorização a quem paga antes de criar os recursos.
- A ADR 0006 também está como proposta. A PA-07 precisa estar respondida antes da T-50.
- Antes da T-51, a empresa precisa responder à PA-01 e dizer quem cuida dos pedidos retidos e dos marcados para conferência humana. Sem isso, eles ficam parados sem responsável.
- Em aberto: quem recebe os alertas e como o app é instalado e atualizado nos aparelhos.
- Em aberto: o prazo para o pedido chegar ao ERP no pico das 18h (PA-06). Ele define o limite do alerta de pedido parado e do teste da T-49.
- Não use dados nem pedidos de teste no ERP de produção.

_Gerado pelo Lintel de roadmap.yaml._
