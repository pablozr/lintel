# Fase 1: Coleta no celular, com ou sem sinal

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-usar-um-app-web-instalado-na-tela-inicial-do-celular.md), [0002](../adr/0002-guardar-os-registros-numa-fila-no-celular-ate-o-servidor.md), [0003](../adr/0003-concentrar-telas-e-regras-em-uma-aplicacao-com-um-postgresql.md), [0004](../adr/0004-criar-login-proprio-com-sessao-guardada-no-postgresql.md), [0008](../adr/0008-hospedar-a-aplicacao-e-o-banco-no-render-em-plano-pago.md)

## Objetivo

O voluntário entra com o seu login no próprio celular e registra uma coleta, mesmo sem sinal. A coordenação vê a coleta com o nome de quem registrou.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-01.** Criar a aplicação em TypeScript (Node.js) com as migrações das tabelas de contas, sessões, parceiros e coletas no PostgreSQL.
- [ ] **T-06.** Criar no IndexedDB a fila de registros, com UUID e dono de cada item, e a cópia da lista de parceiros. Pedir armazenamento persistente ao navegador.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar um comando que cadastra as contas iniciais, com perfil de coordenação ou de voluntário, e carrega os parceiros com nome, endereço e dias de coleta. (depois de T-01)
- [ ] **T-03.** Criar a entrada e a saída da conta, com senha em Argon2id, sessão no PostgreSQL, cookie HttpOnly e vencimento após 30 dias sem uso. (depois de T-01)
- [ ] **T-05.** Tornar o app instalável (PWA), abrindo do cache do aparelho quando não há sinal. (depois de T-01)
- [ ] **T-10.** Publicar a aplicação e o banco no Render, na mesma região e nos menores planos pagos, com verificação de saúde. (depois de T-01)

### Onda 3 (em paralelo)

- [ ] **T-04.** Criar a rota que recebe a coleta, confere sessão e campos obrigatórios e grava cada UUID uma só vez com ON CONFLICT. (depois de T-03)
- [ ] **T-07.** Montar a tela de coleta, com parceiro escolhido em lista, categoria e número de caixas. Mostrar o campo que falta e salvar na fila. (depois de T-05, T-06)

### Onda 4 (em paralelo)

- [ ] **T-08.** Enviar a fila em ordem ao abrir o app, quando o sinal volta e por um botão. Mostrar quantos registros faltam enviar e impedir a saída da conta com itens pendentes. (depois de T-03, T-04, T-07)
- [ ] **T-09.** Montar a consulta de coletas da coordenação, com parceiro, categoria, caixas e nome de quem registrou. (depois de T-04)

## Fica fora

- Telas para a coordenação criar contas e cadastrar parceiros, que são a fase 2. Aqui os dados entram pelo comando da T-02.
- Peso da coleta e validade, que são a fase 3.
- Portal para o supermercado cadastrar doações e rota da Kombi, descartados na reunião.
- Envio com o app fechado, que nenhum requisito pede.

## Entregáveis

- App publicado com HTTPS e instalado num celular, com login, coleta e envio da fila.
- Consulta de coletas aberta no navegador da coordenação.

## Pronto quando

- [ ] Uma coleta é registrada do login até salvar num celular pessoal, sem usar computador. **Verificar:** Em um Android e em um iPhone, abrir o endereço do Render, entrar, instalar o app e salvar uma coleta. Ela aparece na consulta da coordenação.
- [ ] Coletas salvas sem sinal sobrevivem ao fechamento do app e são enviadas sem nova digitação. **Verificar:** No celular em modo avião, salvar três coletas, fechar e abrir o app. O contador mostra 3. Desligar o modo avião com o app aberto. O contador vai a 0 e a consulta mostra as três.
- [ ] O reenvio de um registro não o duplica. **Verificar:** Teste automático que envia a mesma coleta duas vezes, com o mesmo UUID, e encontra uma só linha no banco.
- [ ] Uma coleta sem parceiro, sem categoria ou sem número de caixas não é salva. **Verificar:** Teste automático que tenta salvar com cada campo vazio e confere que a tela aponta o campo e a fila continua vazia. A rota também recusa os três casos.
- [ ] Cada coleta mostra quem a registrou, e quem não entrou não registra. **Verificar:** Teste automático com dois voluntários, uma coleta de cada um, conferindo os nomes na consulta. A mesma rota sem sessão recusa o registro.
- [ ] Não é possível sair da conta com registros pendentes. **Verificar:** Em modo avião, salvar uma coleta e tocar em sair. O app recusa e mostra que falta 1 registro.

## Requisitos

### RF-01

Quando o voluntário fizer uma coleta, o sistema deve registrar pelo celular o parceiro, a categoria e o número de caixas.

**Critérios de aceite**

- Dado um voluntário no parceiro, quando ele informa parceiro, categoria e número de caixas e salva, então a coleta fica registrada com esses três dados.
- Dado um registro sem parceiro, sem categoria ou sem número de caixas, quando o voluntário tenta salvar, então o sistema não salva e mostra o campo que falta.

### RF-03

O sistema deve identificar, pelo login individual, o voluntário que registrou cada coleta.

**Critérios de aceite**

- Dadas duas coletas registradas por voluntários diferentes, quando Heloísa consulta as coletas, então cada uma mostra o nome de quem registrou.
- Dada uma pessoa que não entrou com o seu login, quando ela tenta registrar uma coleta, então o sistema não permite o registro.

### RF-05

Quando o sinal de internet voltar, o sistema deve enviar os registros feitos sem conexão.

**Critérios de aceite**

- Dados três registros feitos sem internet, quando o celular volta a ter sinal, então os três são enviados sem que o voluntário digite nada de novo.
- Depois do envio, cada registro aparece uma única vez no sistema.

### RF-13

O sistema deve guardar o cadastro dos parceiros com nome, endereço e dias de coleta.

**Critérios de aceite**

- Dado um parceiro cadastrado, quando o voluntário registra uma coleta, então ele escolhe esse parceiro em uma lista.

### RNF-02

O sistema deve permitir o registro da coleta no celular do próprio voluntário.

**Critérios de aceite**

- No celular pessoal de um voluntário, uma coleta é registrada do login até salvar, sem usar computador.

## Notas para o agente

- A arquitetura não diz como nasce a primeira conta de coordenação. O comando da T-02 é a proposta deste roadmap e precisa ser confirmado.
- PA-12 em aberto: supõe-se que a coleta também funciona sem sinal.
- PA-13 em aberto: supõe-se que há voluntários com Android e com iPhone.
- PA-09 em aberto: supõe-se que endereço e dias de coleta ficam no sistema.
- A lista dos 18 parceiros vem de Heloísa. Sem ela, usar dados de exemplo no desenvolvimento.
- A fila precisa aceitar outros tipos de registro, porque as fases 3 e 4 acrescentam peso, validade e descarte.
- Se a sessão vencer sem sinal, os itens continuam na fila e só saem quando a mesma pessoa entrar de novo.
- O Safari pode apagar dados de sites não instalados após 7 dias sem uso. Instalar o app antes do primeiro registro.

_Gerado pelo Lintel de roadmap.yaml._
