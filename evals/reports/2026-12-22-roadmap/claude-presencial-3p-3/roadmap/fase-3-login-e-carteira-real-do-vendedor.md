# Fase 3: Login e carteira real do vendedor

Estado: não iniciada  
Depende de: 1  
ADRs: [0002](../adr/0002-guardar-os-dados-do-aparelho-em-arquivos-json.md), [0003](../adr/0003-enviar-pedidos-pelo-jobscheduler-com-um-codigo-unico-por.md), [0006](../adr/0006-copiar-os-dados-do-erp-por-leitura-periodica.md), [0009](../adr/0009-identificar-cada-pessoa-por-login-proprio-com-sessao-no.md)

## Objetivo

O vendedor entra com o próprio usuário e vê, mesmo sem internet, só os clientes da carteira dele, lidos do ERP.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-14.** Criar as tabelas de usuários e sessões, com senha em Argon2id, e um meio de a TI criar usuário, trocar senha e encerrar sessão.
- [ ] **T-16.** Criar a tarefa que lê clientes e carteiras do ERP em intervalo configurável e troca a cópia no PostgreSQL só quando a leitura termina completa.

### Onda 2 (em paralelo)

- [ ] **T-15.** Criar as rotas de entrar e sair, e exigir sessão válida em todas as outras rotas, inclusive a que recebe pedidos. (depois de T-14)
- [ ] **T-20.** Alertar a TI quando a leitura do ERP falhar, mantendo a última cópia completa. (depois de T-16)

### Onda 3 (em paralelo)

- [ ] **T-17.** Criar a rota de sincronização, que devolve só a carteira do vendedor da sessão. (depois de T-15, T-16)
- [ ] **T-18.** Criar a tela de login do app. O primeiro acesso pede internet, e depois a sessão vale também sem internet. (depois de T-15)

### Onda 4

- [ ] **T-19.** Baixar a carteira no mesmo envio que sobe os pedidos, gravá-la no arquivo de consulta do usuário e mostrá-la com lista e busca. (depois de T-17, T-18)

## Fica fora

- Preço, estoque e últimos pedidos, que são a fase 4.
- Títulos e bloqueio, que são a fase 5.
- Entrada do supervisor pela página web, que é a fase 6.

## Entregáveis

- App com login e carteira lida da homologação do ERP.
- Leitura periódica do ERP em funcionamento.

## Pronto quando

- [ ] Nenhum cliente ou pedido aparece antes do login. **Verificar:** Instalar o app do zero e abri-lo. Só a tela de login aparece.
- [ ] Um vendedor não vê nem recebe clientes de outra carteira. **Verificar:** Teste automático com os vendedores A e B. A resposta da API para B não traz nenhum cliente de A, e a busca no app de B não o encontra.
- [ ] A carteira abre sem internet depois do primeiro acesso. **Verificar:** Entrar com internet, ligar o modo avião, fechar e abrir o app e buscar um cliente da carteira.
- [ ] Encerrar a sessão corta o acesso à API. **Verificar:** Teste automático que encerra a sessão no servidor e recebe recusa na chamada seguinte.
- [ ] Uma leitura do ERP que falha não estraga a cópia. **Verificar:** Teste automático que interrompe a leitura no meio. A carteira anterior continua inteira, e o alerta é gerado.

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

- A ADR 0006 está como proposta: depende de a API do ERP permitir leitura. Confira o resultado da T-07 antes da T-16.
- A ADR 0009 está como proposta: depende da PA-07, se a identificação pode ser por login individual.
- PA-11 em aberto: supomos que a carteira, os preços e os últimos pedidos precisam abrir sem internet.
- A duração da sessão não foi definida. Precisa passar das horas que o vendedor fica sem sinal. Deixe-a configurável e peça o valor.
- Se a sessão for encerrada com pedidos por subir, os arquivos ficam no aparelho até o servidor confirmar.
- Encerrar a sessão no servidor não apaga a carteira já copiada no aparelho.

_Gerado pelo Lintel de roadmap.yaml._
