# Fase 1: Coleta do celular ao painel, com ou sem sinal

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-usar-um-app-web-instalavel-que-grava-primeiro-no-celular.md), [0002](../adr/0002-enviar-os-registros-por-uma-fila-com-identificador-unico.md), [0003](../adr/0003-manter-um-servidor-node-js-e-um-postgresql-para-todo-o.md), [0007](../adr/0007-manter-login-proprio-com-sessao-no-postgresql.md), [0009](../adr/0009-hospedar-o-servidor-e-o-postgresql-em-planos-pagos-da-render.md)

## Objetivo

O voluntário entra com o seu login no próprio celular, registra uma coleta mesmo sem sinal, e a coordenação a vê no painel, uma única vez, com o nome de quem registrou.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-01.** Criar o projeto em Node.js com TypeScript, com um processo que entrega o app e o painel, migrações do PostgreSQL e publicação na Render com HTTPS.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar as contas com senha em Argon2id, os papéis voluntário e coordenação, a sessão no PostgreSQL com cookie HttpOnly, a tela de login e um comando que cria a primeira conta de coordenação. (depois de T-01)
- [ ] **T-05.** Tornar o app instalável e capaz de abrir sem sinal, com service worker, pedido de armazenamento persistente e cópia local das listas de parceiros e categorias. (depois de T-01)

### Onda 3 (em paralelo)

- [ ] **T-03.** Criar no painel a tela de contas, em que a coordenação cadastra pessoas, bloqueia conta, encerra sessão e redefine senha. (depois de T-02)
- [ ] **T-04.** Criar no painel o cadastro de parceiros com nome, endereço e dias de coleta, e gravar por migração as categorias hortifruti, pão, laticínio e secos. (depois de T-02)
- [ ] **T-06.** Criar a tela de coleta, que confere parceiro, categoria e número de caixas, mostra o campo que falta e grava no IndexedDB com UUID e autor. (depois de T-02, T-05)
- [ ] **T-07.** Criar a rota que recebe a coleta, confere os campos e a sessão do autor, grava com chave única no UUID e responde com confirmação ou com o motivo da recusa. (depois de T-02)

### Onda 4 (em paralelo)

- [ ] **T-08.** Enviar a fila na ordem de criação ao abrir o app, ao voltar para a frente, quando o sinal volta e por um botão, com o número de pendentes em destaque e o motivo de cada recusa na tela. (depois de T-06, T-07)
- [ ] **T-09.** Criar no painel a lista de coletas com parceiro, categoria, caixas, nome de quem registrou e peso pendente. (depois de T-07)

## Fica fora

- Lançamento de peso e de validade, que é a fase 2.
- Cópia semanal do banco fora da Render e alertas, que são a fase 2. Até lá, use só dados de teste.
- Cadastro de entidades, que é a fase 4.
- Portal de doadores, rota da Kombi, escala de voluntários e doação em dinheiro, descartados ou adiados na reunião.

## Entregáveis

- O app instalado em um celular a partir do endereço HTTPS da Render.
- O painel com contas, parceiros e lista de coletas.

## Pronto quando

- [ ] Uma coleta é registrada no celular, do login até salvar, sem usar computador, e aparece no painel com parceiro, categoria, caixas e nome de quem registrou. **Verificar:** Passo a passo em um celular com o app instalado. Entrar, registrar 5 caixas de pão de um parceiro de teste e conferir a linha no painel.
- [ ] Três coletas feitas sem internet sobem quando o sinal volta, sem nova digitação. **Verificar:** Com o app instalado e aberto uma vez com internet, ligar o modo avião, registrar três coletas, fechar e abrir o app, conferir 3 pendentes, desligar o modo avião com o app aberto e ver as três no painel e 0 pendentes no app.
- [ ] O mesmo registro enviado duas vezes aparece uma única vez. **Verificar:** Teste automático que envia duas vezes a mesma coleta à rota, recebe confirmação nas duas e encontra uma linha no banco.
- [ ] Coleta sem parceiro, sem categoria ou sem número de caixas não é salva, e a tela mostra o campo que falta. **Verificar:** Teste automático da tela e da rota, com um caso para cada campo ausente.
- [ ] Quem não entrou com o login não registra coleta, e uma conta bloqueada perde o acesso na hora. **Verificar:** Teste automático que chama a rota sem sessão e depois com a sessão de uma conta recém-bloqueada, e recebe recusa nos dois casos.
- [ ] Um registro da fila só é enviado na sessão de quem o criou. **Verificar:** Teste automático que cria um registro com a pessoa A, entra com a pessoa B no mesmo aparelho e confere que o registro continua na fila até A entrar.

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

- A ADR 0009 está como proposta. Falta o cliente confirmar o orçamento da Render antes de contratar o plano pago.
- A duração da sessão não foi decidida. A ADR 0007 só diz que ela passa do prazo sugerido pela OWASP. Deixe o valor em uma configuração e confirme antes do uso real.
- Não foi decidido o que a fila faz com os registros seguintes quando um é recusado. Resolva antes da fase 2, em que o peso depende da coleta.
- Os modelos de celular dos voluntários estão em aberto (PA-13). Teste em um Android e em um iPhone.
- No iPhone, o que foi gravado no Safari não aparece no app instalado. Oriente a instalar antes do primeiro registro.
- A coleta sem sinal é suposição da arquitetura (PA-12) e usa o mesmo caminho dos registros do galpão.
- Está em aberto se o endereço e os dias de coleta ficam no sistema (PA-09). A Heloísa ficou de mandar a lista dos 18 parceiros.
- A fila precisa aceitar outros tipos de registro, porque peso e validade entram na fase 2 e descarte na fase 3.

_Gerado pelo Lintel de roadmap.yaml._
