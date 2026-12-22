# Fase 1: Pedido sem internet que sobe sozinho

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-construir-o-app-do-vendedor-como-android-nativo-em-kotlin.md), [0002](../adr/0002-guardar-os-dados-do-aparelho-em-arquivos-json.md), [0003](../adr/0003-enviar-pedidos-pelo-jobscheduler-com-um-codigo-unico-por.md), [0004](../adr/0004-rodar-um-processo-e-um-postgresql-em-um-so-servidor.md)

## Objetivo

O vendedor registra um pedido sem internet, fecha o app, e o pedido aparece no PostgreSQL quando a conexão volta. Usa clientes e produtos de exemplo.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-01.** Criar o processo do servidor, ligado ao PostgreSQL, com a migração da tabela de pedidos e itens. O código único do pedido tem restrição de unicidade.
- [ ] **T-03.** Criar o app Android em Kotlin com uma tela que monta e conclui um pedido, usando clientes e produtos de exemplo.
- [ ] **T-07.** Conferir na documentação e na homologação do ERP se a API lê clientes, carteiras, preços, estoque, títulos e últimos pedidos, e se busca um pedido pelo nosso código. Registrar o resultado de cada item.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar a rota que recebe um pedido e o grava com ON CONFLICT. Um código repetido recebe a mesma confirmação, sem novo registro. (depois de T-01)
- [ ] **T-04.** Gravar cada pedido concluído em um arquivo JSON próprio, com escrita atômica, e mostrar quantos pedidos faltam subir. (depois de T-03)

### Onda 3

- [ ] **T-05.** Enviar os pedidos pendentes pelo JobScheduler quando há rede, e também ao abrir o app. O arquivo é apagado só depois da confirmação. (depois de T-02, T-04)

### Onda 4

- [ ] **T-06.** Testar o envio no modelo de aparelho da empresa, com o app fechado, depois de horas sem rede e depois de reiniciar, e registrar o atraso observado. (depois de T-05)

## Fica fora

- Gravar o pedido no ERP, que é a fase 2.
- Login e carteira real, que são a fase 3.
- Preço por região, estoque e últimos pedidos, que são a fase 4.
- Desconto, mínimo e bloqueio, que são a fase 5.
- O teste de pico com 22 aparelhos no servidor definitivo, que é a fase 7. Aqui o RNF-02 cobre só a não repetição.

## Entregáveis

- App instalado em um aparelho da empresa, enviando pedidos a um servidor de desenvolvimento.
- Registro do teste de envio no aparelho da empresa.
- Registro do que a API do ERP permite ler e buscar.

## Pronto quando

- [ ] Um pedido gravado sem internet continua no aparelho depois de fechar e abrir o app. **Verificar:** No modo avião, concluir um pedido, encerrar o app, abrir de novo e ver a contagem de 1 pedido por subir.
- [ ] Três pedidos feitos sem internet sobem sem o vendedor apertar botão. **Verificar:** No modo avião, concluir 3 pedidos, fechar o app e religar a rede. Os 3 aparecem no PostgreSQL sem abrir o app, e a contagem do app volta a zero.
- [ ] O mesmo pedido enviado de novo não cria outro registro. **Verificar:** Teste automático que envia o mesmo código duas vezes, inclusive ao mesmo tempo, e encontra 1 registro e a mesma confirmação.
- [ ] Sem a confirmação do servidor, o pedido continua no aparelho. **Verificar:** Teste automático que corta a conexão depois de o servidor gravar. O arquivo permanece, o envio seguinte recebe a confirmação, e há 1 registro no banco.
- [ ] O comportamento do envio no aparelho da empresa é conhecido. **Verificar:** Ler o registro da T-06, com o resultado das três situações no modelo da empresa.
- [ ] Sabe-se o que a API do ERP permite. **Verificar:** Ler o registro da T-07, com sim ou não para cada leitura e para a busca pelo código, e a chamada que provou cada resposta.

## Requisitos

### RF-01

Enquanto o aparelho estiver sem internet, o sistema deve permitir que o vendedor registre pedidos.

**Critérios de aceite**

- Dado um aparelho sem internet, quando o vendedor conclui um pedido, então o pedido fica gravado no aparelho.
- Dado um pedido gravado sem internet, quando o vendedor fecha e abre o app, então o pedido continua gravado.

### RF-02

Quando a conexão voltar, o sistema deve enviar os pedidos gravados no aparelho sem ação do vendedor.

**Critérios de aceite**

- Dados 3 pedidos gravados sem internet, quando a conexão volta, então os 3 são enviados sem o vendedor apertar botão.

### RNF-01

O app deve funcionar no modelo de aparelho Android que a empresa fornece aos vendedores.

**Critérios de aceite**

- No modelo fornecido pela empresa, o app abre, registra um pedido sem internet e o envia quando a conexão volta.

### RNF-02

O sistema deve receber os pedidos dos 22 vendedores enviados ao mesmo tempo.

**Critérios de aceite**

- Com 22 aparelhos enviando pedidos ao mesmo tempo, 100% dos pedidos são recebidos, sem perda e sem repetição.

## Notas para o agente

- A arquitetura não define a linguagem nem o framework do servidor. Isso precisa ser decidido antes da T-01.
- Não há login nesta fase. Use só dados de exemplo e não exponha o servidor na internet.
- A T-07 depende da documentação e do acesso à homologação que o Diego ficou de enviar.
- Se a API do ERP não ler os dados, a ADR 0006 precisa mudar, e com ela as fases 3, 4 e 5. Avise antes de seguir.
- Se o Android atrasar o envio, o app deve ser isento da economia de bateria. Depois de Forçar parada, o envio só volta quando o app for aberto.
- Não use WorkManager nem Room. Os dois guardam dados em um banco que a constituição proíbe.
- A tabela de pedidos já nasce com a coluna de estado, usada nas fases 2, 5 e 6.

_Gerado pelo Lintel de roadmap.yaml._
