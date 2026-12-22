# Fase 3: Login e carteira do vendedor

Estado: não iniciada  
Depende de: 1, 2  
ADRs: [0001](../adr/0001-guardar-os-dados-offline-do-app-android-em-arquivos-json.md), [0004](../adr/0004-conferir-as-regras-e-filtrar-os-dados-no-servidor.md), [0005](../adr/0005-integrar-com-o-erp-por-uma-fila-no-postgresql.md), [0006](../adr/0006-usar-login-individual-com-sessao-guardada-no-servidor.md)

## Objetivo

O vendedor entra com o próprio usuário e vê só os clientes da sua carteira, vindos do ERP, também sem internet.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-15.** Criar as tabelas de usuários e de sessões, com senha guardada em Argon2id e o vínculo entre o usuário e o vendedor do ERP.
- [ ] **T-18.** Copiar do ERP os clientes, com a região, e as carteiras, em intervalo configurável, guardando a data e a hora da cópia.

### Onda 2 (em paralelo)

- [ ] **T-16.** Criar comandos de administração para cadastrar usuário, trocar senha, bloquear usuário e cancelar a sessão de um aparelho. (depois de T-15)
- [ ] **T-17.** Criar as rotas de entrar e sair e exigir sessão válida em todas as outras rotas, inclusive a que recebe pedidos. (depois de T-15)

### Onda 3 (em paralelo)

- [ ] **T-19.** Criar a rota que entrega ao app só os clientes da carteira de quem está na sessão, com a data e a hora da cópia. A rota de pedidos passa a recusar cliente de outra carteira. (depois de T-17, T-18)
- [ ] **T-20.** Criar a tela de login no app, com o código da sessão cifrado por uma chave do Keystore, abertura offline após o primeiro login e novo login quando a sessão vence, sem perder os pendentes. (depois de T-17)

### Onda 4

- [ ] **T-21.** Baixar a carteira na rotina de sincronização, trocar inteiro o arquivo de dados e usá-lo na lista e na busca de clientes, no lugar dos clientes de exemplo. (depois de T-19, T-20)

## Fica fora

- Login do supervisor na página web, que é a fase 5 e usa as mesmas tabelas.
- Produtos e preços do ERP, que são a fase 4. Até lá, o app usa os de exemplo.
- Aviso de cliente bloqueado, que é a fase 6.
- Tela para administrar usuários. Nenhum requisito pede; os comandos da T-16 atendem.

## Entregáveis

- O app com login e a carteira real da homologação.
- Os comandos de administração de usuários e sessões.

## Pronto quando

- [ ] Nenhum cliente ou pedido aparece antes do login. **Verificar:** Instalar o app num aparelho sem usuário e abrir. Só a tela de login aparece. Chamar cada rota sem sessão e receber recusa.
- [ ] O vendedor B não vê nem usa um cliente da carteira do vendedor A. **Verificar:** Teste automático que lista clientes com a sessão de B, não encontra o cliente de A e tem recusado um pedido de B para ele. No app, a busca de B pelo nome não traz resultado.
- [ ] Depois do primeiro login, o app abre sem internet com a carteira do usuário. **Verificar:** Entrar, sincronizar, ligar o modo avião, encerrar e abrir o app. A lista de clientes aparece.
- [ ] Uma sessão cancelada perde o acesso ao servidor, e os pedidos pendentes não se perdem. **Verificar:** Concluir um pedido em modo avião, cancelar a sessão pelo comando e religar a rede. O app pede login; após entrar de novo, o pedido sobe.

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

- A ADR 0006 está como proposta: falta o cliente confirmar o login individual (PA-07). Obtenha a resposta antes da T-15.
- Em aberto: a duração da sessão do vendedor. Deixe configurável e defina antes da fase 8. Ela precisa cobrir horas sem sinal.
- Em aberto: o intervalo da cópia dos dados do ERP. Deixe configurável.
- Em aberto: o que o vendedor precisa consultar sem internet (PA-11). A arquitetura supôs carteira, preços e últimos pedidos.
- Em aberto: o que fazer com um pedido se o cliente trocar de carteira antes do envio. A arquitetura não trata o caso; o pedido fica nos pendentes, como qualquer pedido recusado.
- A hora entregue ao app é a da cópia feita do ERP, não a do download. A fase 7 mostra essa hora ao vendedor.
- Cancelar a sessão não apaga os dados de um aparelho que continua offline.

_Gerado pelo Lintel de roadmap.yaml._
