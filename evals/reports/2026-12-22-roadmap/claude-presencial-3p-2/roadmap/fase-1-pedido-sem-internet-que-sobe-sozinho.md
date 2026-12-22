# Fase 1: Pedido sem internet que sobe sozinho

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-guardar-os-dados-offline-do-app-android-em-arquivos-json.md), [0002](../adr/0002-disparar-a-sincronizacao-pelo-jobscheduler-do-android.md), [0003](../adr/0003-identificar-cada-pedido-por-um-uuid-criado-no-aparelho.md)

## Objetivo

O vendedor registra um pedido sem internet, e o pedido aparece uma só vez no servidor quando a conexão volta.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-01.** Criar o programa do servidor ligado ao PostgreSQL, com a migração das tabelas de pedidos e de itens e uma chave única no UUID.
- [ ] **T-03.** Criar o app Android nativo com a tela de pedido (cliente, produtos e quantidades), usando clientes, produtos e preços de exemplo.
- [ ] **T-04.** Criar no app a gravação de um arquivo JSON por pedido com AtomicFile, na pasta interna fora do backup, com trava de acesso simultâneo e releitura após gravar.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar a rota que grava o pedido com INSERT ... ON CONFLICT DO NOTHING e só confirma após o commit. UUID repetido com o mesmo conteúdo recebe sucesso; com conteúdo diferente, recebe erro. (depois de T-01)
- [ ] **T-05.** Ligar o botão de concluir à gravação. O app cria o UUID, grava e só mostra "pedido gravado" se a releitura der certo; se falhar, mostra erro e mantém o pedido na tela. (depois de T-03, T-04)

### Onda 3 (em paralelo)

- [ ] **T-06.** Criar a rotina que envia os pedidos pendentes e tira cada um da pasta de pendentes só após a confirmação do servidor. (depois de T-02, T-04)
- [ ] **T-08.** Escrever o teste que simula 22 aparelhos enviando pedidos ao mesmo tempo, com parte dos envios repetida. (depois de T-02)

### Onda 4

- [ ] **T-07.** Disparar a rotina de envio pelo JobScheduler, com exigência de rede, retorno após reiniciar o aparelho e espera crescente, e também ao abrir o app. (depois de T-05, T-06)

## Fica fora

- Envio do pedido ao ERP, que é a fase 2.
- Login e clientes reais, que são a fase 3.
- Preço por região, desconto e pedido mínimo, que são a fase 4.
- Hospedagem na nuvem. O RF-02 pela internet e o RNF-02 no ambiente hospedado são provados na fase 8.

## Entregáveis

- O app instalado no modelo de aparelho da empresa, enviando pedidos a um servidor numa máquina de desenvolvimento.
- O teste de 22 envios simultâneos, que roda por comando.

## Pronto quando

- [ ] Um pedido concluído sem internet continua gravado depois de fechar e abrir o app. **Verificar:** No aparelho da empresa, ligar o modo avião, concluir um pedido, encerrar o app, abrir de novo e ver o pedido entre os pendentes.
- [ ] Três pedidos gravados sem internet sobem sem o vendedor apertar botão. **Verificar:** Concluir 3 pedidos em modo avião, sair do app, religar a rede e, sem abrir o app, esperar a tarefa rodar. Os 3 UUIDs aparecem na tabela de pedidos.
- [ ] O envio volta depois de reiniciar o aparelho. **Verificar:** Concluir um pedido em modo avião, reiniciar o aparelho, desbloquear, religar a rede e, sem abrir o app, ver o pedido no banco.
- [ ] Uma resposta perdida não causa perda nem repetição. **Verificar:** Teste automático que grava o pedido, descarta a resposta e reenvia. O banco tem uma linha, e o app tira o pedido dos pendentes.
- [ ] Um UUID repetido com conteúdo diferente é recusado. **Verificar:** Teste automático que envia o mesmo UUID com outra quantidade, recebe erro e confere que o pedido gravado não mudou.
- [ ] Com 22 envios simultâneos, todos os pedidos são recebidos uma só vez. **Verificar:** Rodar o teste da T-08 e comparar os UUIDs enviados com os do banco. As duas listas são iguais, sem repetição.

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

- É preciso ter em mãos um aparelho do modelo que a empresa fornece. A reunião não disse qual é o modelo nem a versão do Android.
- Nenhum requisito define a linguagem do servidor. A equipe escolhe a que já conhece antes da T-01.
- A API ainda não tem login. Use só dados de exemplo e rede de desenvolvimento.
- Para a tarefa voltar após reiniciar, o app precisa da permissão RECEIVE_BOOT_COMPLETED.
- Agendar de novo com o mesmo número de tarefa interrompe a que está rodando. Trate um pedido concluído no meio de um envio.
- O Android pode adiar a tarefa para poupar bateria. Uma demora no teste não é, sozinha, um defeito.
- Em aberto: a arquitetura não diz o que o app faz quando a API responde erro a um pedido. Até haver decisão, o pedido continua nos pendentes, não é apagado e não impede o envio dos outros.
- A quantidade de pedidos por vendedor não foi informada (PA-06). O teste da T-08 deve aceitar essa quantidade como parâmetro.

_Gerado pelo Lintel de roadmap.yaml._
