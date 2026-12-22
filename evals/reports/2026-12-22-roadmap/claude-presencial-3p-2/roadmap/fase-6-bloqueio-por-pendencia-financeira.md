# Fase 6: Bloqueio por pendência financeira

Estado: não iniciada  
Depende de: 4  
ADRs: [0001](../adr/0001-guardar-os-dados-offline-do-app-android-em-arquivos-json.md), [0004](../adr/0004-conferir-as-regras-e-filtrar-os-dados-no-servidor.md), [0005](../adr/0005-integrar-com-o-erp-por-uma-fila-no-postgresql.md)

## Objetivo

O vendedor vê que o cliente está bloqueado, sem ver a dívida, e não consegue vender para ele, nem sem internet.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-34.** Copiar do ERP o vencimento dos títulos em aberto de cada cliente, sem ler o valor para o nosso banco nem para o log.

### Onda 2

- [ ] **T-35.** Calcular no servidor o bloqueio do cliente com título vencido há mais de 15 dias, com casos de teste para 15 e 16 dias. (depois de T-34)

### Onda 3 (em paralelo)

- [ ] **T-36.** Incluir nos dados do app só o campo "bloqueado", sim ou não, por cliente. (depois de T-35)
- [ ] **T-38.** Reter na API o pedido de cliente que está bloqueado quando o pedido chega, com o motivo gravado, sem mandar ao ERP nem descartar. (depois de T-35)

### Onda 4

- [ ] **T-37.** Mostrar no cliente o aviso "bloqueado por pendência financeira" e impedir o pedido novo, com ou sem internet, pelos dados da última sincronização. (depois de T-36)

## Fica fora

- Cheque devolvido e casos negociados, até a regra escrita chegar (PA-03).
- Tela para liberar ou descartar pedido retido, até a empresa decidir a PA-01.

## Entregáveis

- O app com o aviso e o impedimento de venda para cliente bloqueado.
- Os pedidos retidos, com o motivo, no banco.

## Pronto quando

- [ ] Cliente com título vencido há 16 dias fica bloqueado, e há exatos 15 dias não fica. **Verificar:** Teste automático dos dois casos com a data de hoje fixada.
- [ ] Sem internet, o app não permite pedido para cliente bloqueado na última sincronização. **Verificar:** Sincronizar com um cliente bloqueado, ligar o modo avião e abrir o cliente. O aviso aparece, e não é possível iniciar o pedido.
- [ ] O valor da dívida não sai do ERP. **Verificar:** Teste automático que põe um valor reconhecível no título do ERP simulado e o procura no banco, na resposta da API e no log. Nada é encontrado.
- [ ] Pedido feito antes do bloqueio e enviado depois fica retido. **Verificar:** Concluir um pedido em modo avião, bloquear o cliente no ERP simulado, rodar a cópia e religar a rede. A API confirma o recebimento, e o pedido fica retido, sem linha na tabela de saída.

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

- Em aberto: o que fazer com o pedido feito antes de o cliente ser bloqueado (PA-01). Cláudio quer aceitar e Patrícia quer recusar. Até a resposta, o pedido retido se acumula.
- Em aberto: cheque devolvido e casos negociados (PA-03). A Patrícia ficou de enviar a regra. Deixe o cálculo do bloqueio num ponto só do servidor.
- Em aberto: se o app pode decidir o bloqueio com dados desatualizados (PA-09). A arquitetura supôs que sim.
- Um pedido com desconto acima de 7% pode ser de cliente bloqueado. Retido vale primeiro, e ele não aparece para o supervisor. A arquitetura não trata essa combinação; confirme.
- Se a API do ERP só devolver o título com o valor junto, descarte o valor na leitura.

_Gerado pelo Lintel de roadmap.yaml._
