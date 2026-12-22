# Fase 5: Desconto, mínimo e bloqueio no pedido

Estado: não iniciada  
Depende de: 2, 4  
ADRs: [0005](../adr/0005-enviar-pedidos-ao-erp-por-uma-fila-no-postgresql.md), [0006](../adr/0006-copiar-os-dados-do-erp-por-leitura-periodica.md), [0007](../adr/0007-aplicar-as-regras-no-app-e-conferi-las-no-servidor.md), [0009](../adr/0009-identificar-cada-pessoa-por-login-proprio-com-sessao-no.md)

## Objetivo

O vendedor dá desconto e é avisado na hora sobre mínimo e bloqueio, e só o pedido dentro da regra segue para o ERP.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-28.** Escrever a lista única de casos de teste das regras, com os limites dos requisitos, em um formato que o app e o servidor leem.
- [ ] **T-29.** Ler os títulos do ERP e calcular no servidor se o cliente está bloqueado, com título vencido há mais de 15 dias.

### Onda 2 (em paralelo)

- [ ] **T-30.** Incluir o bloqueio na sincronização, só como sim ou não. (depois de T-29)
- [ ] **T-32.** Permitir desconto no pedido do app, calcular o percentual sobre o total e avisar quando passar de 7% que o pedido vai esperar aprovação. (depois de T-28)
- [ ] **T-33.** Impedir no app a conclusão de pedido abaixo de R$ 300. (depois de T-28)
- [ ] **T-34.** Refazer as contas no servidor, com a tabela de preço que o vendedor viu, e gravar o pedido como liberado, aguardando aprovação ou em conferência. Só o liberado entra na fila do ERP. (depois de T-28, T-29)

### Onda 3

- [ ] **T-31.** Mostrar no app o aviso "bloqueado por pendência financeira" e impedir pedido para cliente bloqueado na última sincronização. (depois de T-30)

## Fica fora

- Aprovar ou recusar o pedido parado, que é a fase 6. Aqui ele só fica aguardando.
- Decidir o destino do pedido em conferência, que depende da PA-01.
- Cheque devolvido e casos negociados, que dependem da PA-03.

## Entregáveis

- App com desconto, mínimo e bloqueio, funcionando sem internet.
- Servidor que separa os pedidos em três estados.
- Lista única de casos de teste, executada nos dois lados.

## Pronto quando

- [ ] O app e o servidor dão o mesmo resultado para as mesmas regras. **Verificar:** Os testes dos dois lados leem a mesma lista e passam. Ela inclui 7% e 7,01% de desconto, R$ 299,99 e R$ 300,00, e R$ 50 de desconto em um item de um pedido de R$ 1.000, que dá 5%.
- [ ] Título vencido há 16 dias bloqueia o cliente, e há 15 dias não bloqueia. **Verificar:** Teste automático no servidor com os dois casos.
- [ ] O pedido com desconto acima de 7% fica parado. **Verificar:** Enviar um pedido com 7,01% de desconto. Ele fica aguardando aprovação e não aparece na fila nem no ERP.
- [ ] Sem internet, o app não aceita pedido para cliente bloqueado na última sincronização. **Verificar:** Sincronizar com um cliente bloqueado, ligar o modo avião e tentar o pedido. O app mostra o aviso e não deixa continuar.
- [ ] O cliente bloqueado entre a venda e o envio deixa o pedido em conferência. **Verificar:** Teste automático que bloqueia o cliente depois da venda sem internet. O pedido fica gravado em conferência e fora da fila.
- [ ] O valor da dívida não chega ao aparelho. **Verificar:** Teste automático que confere as respostas da API ao vendedor para um cliente bloqueado. Só o sim ou não do bloqueio aparece.

## Requisitos

### RF-03

Se o desconto do pedido passar de 7%, então o sistema deve manter o pedido parado até a aprovação.

**Critérios de aceite**

- Dado um pedido com 7,01% de desconto, quando ele é enviado, então fica aguardando aprovação e não entra no ERP.
- Dado um pedido parado por desconto, quando ele é aprovado, então segue para o ERP.

### RF-05

Enquanto o cliente estiver bloqueado, o sistema deve mostrar ao vendedor que há bloqueio por pendência financeira.

**Critérios de aceite**

- Dado um cliente bloqueado, quando o vendedor abre esse cliente, então vê o aviso "bloqueado por pendência financeira".

### RF-11

Enquanto o aparelho estiver sem internet, o sistema deve verificar o bloqueio do cliente pelos dados da última sincronização.

**Critérios de aceite**

- Dado um cliente bloqueado na última sincronização, quando o vendedor sem internet tenta fazer um pedido para ele, então o app não permite.

### RN-01

O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital.

**Critérios de aceite**

- Dado um cliente da Serra, quando o vendedor inclui um produto no pedido, então o preço é o da tabela da Serra.
- Um mesmo produto com preços diferentes nas 3 tabelas aparece com o preço da região de cada cliente.

### RN-02

O vendedor pode dar até 7% de desconto sem aprovação.

**Critérios de aceite**

- Um pedido com exatos 7% de desconto não precisa de aprovação do supervisor.

### RN-03

O limite de 7% de desconto vale para o total do pedido, não para cada item.

**Critérios de aceite**

- Um pedido de R$ 1.000 com R$ 50 de desconto em um único item de R$ 100 tem 5% de desconto e não precisa de aprovação.

### RN-05

O valor mínimo do pedido é de R$ 300.

**Critérios de aceite**

- Um pedido de R$ 299,99 não pode ser concluído.
- Um pedido de R$ 300,00 pode ser concluído.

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

- PA-01 em aberto: Cláudio quer aceitar o pedido em conferência, e Patrícia quer recusar. Até a resposta, ele espera.
- PA-03 em aberto: a Patrícia ficou de enviar a regra do cheque devolvido e dos casos negociados. Até lá, só o título vencido bloqueia.
- PA-04 em aberto: supomos que o mínimo de R$ 300 vale depois do desconto.
- PA-05 em aberto: supomos que o pedido com até 7% de desconto é liberado sem conferência do escritório.
- PA-09 em aberto: supomos que o app pode decidir o bloqueio pelos dados da última sincronização.
- A ADR 0006 está como proposta: o bloqueio depende de a API do ERP permitir ler os títulos.
- A ADR 0009 está como proposta: depende da PA-07. Dela vem a regra de enviar ao aparelho só o sim ou não do bloqueio.
- A arquitetura não diz o destino de dois casos. O primeiro é o pedido que o servidor calcula abaixo de R$ 300 ou com preço diferente. O segundo é o cliente bloqueado com desconto acima de 7%. Peça a decisão antes da T-34. Nenhum deles pode entrar no ERP até lá.

_Gerado pelo Lintel de roadmap.yaml._
