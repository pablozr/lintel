# Fase 6: Bloqueio por pendência financeira

Estado: não iniciada  
Depende de: 5  
ADRs: [0003](../adr/0003-identificar-cada-pedido-por-um-codigo-unico-criado-no.md), [0005](../adr/0005-manter-no-servidor-uma-copia-dos-dados-do-erp.md), [0007](../adr/0007-identificar-cada-pessoa-por-login-individual-com-sessao-no.md)

## Objetivo

O vendedor vê que o cliente está bloqueado, sem ver o valor, e não consegue fazer pedido para ele, mesmo sem internet.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-34.** Copiar os títulos do ERP para o PostgreSQL.

### Onda 2

- [ ] **T-35.** Calcular no servidor o bloqueio do cliente com título vencido há mais de 15 dias. (depois de T-34)

### Onda 3 (em paralelo)

- [ ] **T-36.** Incluir no retrato da carteira só o sinal de bloqueado, sem valor nem dado do título. (depois de T-35)
- [ ] **T-38.** Reter na API, fora da fila do ERP, o pedido de cliente bloqueado antes do envio, e mostrar esse status ao vendedor. (depois de T-35)

### Onda 4

- [ ] **T-37.** Mostrar no app o aviso "bloqueado por pendência financeira" e impedir pedido novo para o cliente, com ou sem internet. (depois de T-36)

## Fica fora

- Cheque devolvido e casos negociados no cálculo, que esperam a regra escrita de Patrícia (PA-03).
- Destino final do pedido retido, que depende da PA-01.

## Entregáveis

- App que barra clientes bloqueados a partir dos títulos do ambiente de homologação.

## Pronto quando

- [ ] Cliente com título vencido há 16 dias fica bloqueado, e com exatos 15 dias não. **Verificar:** Teste automático do cálculo com as duas datas.
- [ ] O app não permite pedido para um cliente bloqueado na última sincronização, mesmo sem internet. **Verificar:** Sincronizar com um cliente bloqueado, ligar o modo avião e abrir o cliente. O aviso aparece e o app não deixa iniciar o pedido.
- [ ] O valor da dívida não chega ao aparelho. **Verificar:** Teste automático que examina as respostas da API ao vendedor e confere que não há valor nem dado de título. No app, nenhuma tela do cliente bloqueado mostra valor.
- [ ] Um pedido de cliente bloqueado antes do envio é recebido, fica retido e não entra no ERP. **Verificar:** Teste automático que bloqueia o cliente depois da sincronização e envia o pedido. A API confirma o recebimento, o status é retido e não há item na fila.

## Requisitos

### RF-05

Enquanto o cliente estiver bloqueado, o sistema deve mostrar ao vendedor que há bloqueio por pendência financeira.

**Critérios de aceite**

- Dado um cliente bloqueado, quando o vendedor abre esse cliente, então vê o aviso "bloqueado por pendência financeira".

### RF-11

Enquanto o aparelho estiver sem internet, o sistema deve verificar o bloqueio do cliente pelos dados da última sincronização.

**Critérios de aceite**

- Dado um cliente bloqueado na última sincronização, quando o vendedor sem internet tenta fazer um pedido para ele, então o app não permite.

### RN-06

Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo.

**Critérios de aceite**

- Um cliente com título vencido há 16 dias não pode receber pedido novo.
- Um cliente com título vencido há exatos 15 dias pode receber pedido novo.

### RN-07

O vendedor não pode ver quanto o cliente deve.

**Critérios de aceite**

- Dado um cliente bloqueado, quando o vendedor consulta esse cliente, então nenhuma tela ou mensagem mostra o valor da dívida.

## Notas para o agente

- PA-01 em aberto entre Cláudio e Patrícia. A retenção preserva o pedido até a decisão, e os retidos precisam de destino antes do uso real.
- PA-03 em aberto. Mantenha a regra do bloqueio em um só ponto do servidor, para incluir o cheque devolvido depois.
- PA-09 em aberto. Supõe-se que o app pode decidir pelos dados da última sincronização.
- Um pagamento só desbloqueia o cliente depois da próxima cópia do ERP e da próxima sincronização.

_Gerado pelo Lintel de roadmap.yaml._
