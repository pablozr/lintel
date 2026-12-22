# Fase 3: Login e carteira real do vendedor

Estado: não iniciada  
Depende de: 2  
ADRs: [0001](../adr/0001-guardar-os-dados-do-app-em-arquivos-no-aparelho.md), [0005](../adr/0005-manter-no-servidor-uma-copia-dos-dados-do-erp.md), [0007](../adr/0007-identificar-cada-pessoa-por-login-individual-com-sessao-no.md)

## Objetivo

O vendedor entra com o próprio usuário e vê, mesmo sem internet, só os clientes da carteira dele, vindos do ERP.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-12.** Criar as tabelas de pessoas e sessões e o login com senha em hash Argon2id e token aleatório por aparelho.
- [ ] **T-14.** Criar a tarefa de fundo que copia clientes e carteiras do ERP para o PostgreSQL, com o intervalo em configuração.

### Onda 2 (em paralelo)

- [ ] **T-13.** Criar um meio de cadastrar pessoa, redefinir senha e cancelar a sessão de um aparelho. (depois de T-12)
- [ ] **T-15.** Criar a rota de sincronização que devolve o retrato completo da carteira do vendedor identificado. (depois de T-12, T-14)
- [ ] **T-16.** Exigir sessão válida no envio de pedidos e conferir se o cliente é da carteira do vendedor. (depois de T-12, T-14)
- [ ] **T-17.** Criar a tela de login do app e bloquear clientes e pedidos antes dela. (depois de T-12)

### Onda 3

- [ ] **T-18.** Guardar o retrato em um arquivo trocado por completo a cada sincronização, com os arquivos separados por usuário, e mostrar a lista e a busca de clientes a partir dele. (depois de T-15, T-17)

## Fica fora

- Preços, estoque e últimos pedidos no retrato, que são a fase 4.
- Acesso do supervisor à página de aprovação, que é a fase 5.
- Aviso de cliente bloqueado, que é a fase 6.

## Entregáveis

- App com login e a carteira real do ambiente de homologação.

## Pronto quando

- [ ] Sem login, nenhum cliente ou pedido aparece. **Verificar:** Abrir o app recém-instalado. Só a tela de login aparece. Um teste automático confere que a API recusa chamadas sem sessão válida.
- [ ] O vendedor B não encontra um cliente da carteira do vendedor A. **Verificar:** Teste automático que sincroniza como B e confere que o cliente de A não vem na resposta. No app, a busca de B pelo nome não traz resultado.
- [ ] A sessão e a carteira continuam disponíveis sem internet. **Verificar:** Entrar e sincronizar com rede, ligar o modo avião, fechar e abrir o app. A lista de clientes aparece sem novo login.
- [ ] Um aparelho com a sessão cancelada perde o acesso ao se conectar. **Verificar:** Teste automático que cancela a sessão e confere que a próxima chamada com o mesmo token é recusada.
- [ ] Pedido para cliente de outra carteira não chega ao ERP. **Verificar:** Teste automático que envia o pedido e confere que não há item na fila.

## Requisitos

### RF-09

O sistema deve identificar o usuário por login antes de mostrar clientes ou pedidos.

**Critérios de aceite**

- Dado um aparelho sem usuário identificado, quando o app é aberto, então nenhum cliente ou pedido aparece antes do login.

### RN-08

Cada vendedor vê só os clientes da própria carteira.

**Critérios de aceite**

- Dado um cliente da carteira do vendedor A, quando o vendedor B lista ou busca clientes, então esse cliente não aparece.

## Notas para o agente

- A ADR 0007 está como proposta e depende da PA-07, se a empresa aceita login individual. Confirme antes de começar.
- Falta decidir se o pedido reprovado na conferência da carteira é recusado ou retido. Resolva na arquitetura antes da T-16.
- A duração da sessão não foi definida. Ela precisa ser maior que o maior período sem internet. Deixe em configuração.
- A arquitetura não define o que inicia a sincronização dos dados no app nem a tela do cadastro de pessoas. Confirme antes da T-18 e da T-13.
- Trocar de usuário não pode apagar pedidos ainda não enviados do usuário anterior.
- PA-11 em aberto. Supõe-se que a carteira pode ser consultada sem internet.

_Gerado pelo Lintel de roadmap.yaml._
