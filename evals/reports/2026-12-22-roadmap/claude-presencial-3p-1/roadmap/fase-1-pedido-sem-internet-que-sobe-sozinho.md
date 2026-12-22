# Fase 1: Pedido sem internet que sobe sozinho

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-guardar-os-dados-do-app-em-arquivos-no-aparelho.md), [0002](../adr/0002-enviar-os-pedidos-pelo-agendador-do-android-quando-ha-rede.md), [0003](../adr/0003-identificar-cada-pedido-por-um-codigo-unico-criado-no.md)

## Objetivo

O vendedor registra um pedido sem internet, com dados de exemplo, e o pedido chega sozinho ao PostgreSQL quando a rede volta.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-01.** Criar o servidor com a tabela de pedidos no PostgreSQL, com o código único do pedido em coluna única e uma coluna de status.
- [ ] **T-03.** Criar o app em Kotlin com a tela de pedido, usando clientes e produtos de exemplo.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar a rota que recebe o pedido e responde sucesso, sem criar outro, quando o código já existe. (depois de T-01)
- [ ] **T-04.** Gravar cada pedido em um arquivo JSON, com gravação atômica e código UUID, e reler o arquivo antes de confirmar ao vendedor. (depois de T-03)

### Onda 3

- [ ] **T-05.** Agendar o envio no JobScheduler, com a condição de haver rede e a opção de sobreviver a reinício, e tirar o pedido da fila do aparelho só depois da confirmação da API. (depois de T-02, T-04)

### Onda 4

- [ ] **T-06.** Tentar o envio assim que a rede volta quando o app está aberto. (depois de T-05)

## Fica fora

- Entrega ao ERP, que é a fase 2.
- Login e clientes reais, que são a fase 3.
- Preço por região e pedido mínimo, que são a fase 4.
- Teste com 22 aparelhos ao mesmo tempo (RNF-02), que é a fase 7. Aqui entra só a proteção contra repetição.

## Entregáveis

- App instalado em um aparelho do modelo da empresa, enviando pedidos a um servidor de desenvolvimento.

## Pronto quando

- [ ] O pedido gravado sem internet continua no aparelho depois de fechar e abrir o app. **Verificar:** No aparelho em modo avião, concluir um pedido, encerrar o app pela lista de recentes e abrir de novo. O pedido aparece na lista.
- [ ] Três pedidos gravados sem internet sobem sem o vendedor apertar botão. **Verificar:** Gravar 3 pedidos em modo avião, fechar o app e religar a rede. Consultar a tabela de pedidos até os 3 códigos aparecerem. O Android pode atrasar o envio.
- [ ] O envio agendado sobrevive a um reinício do aparelho. **Verificar:** Gravar um pedido em modo avião, reiniciar o aparelho e ligar a rede sem abrir o app. O pedido aparece na tabela.
- [ ] O mesmo pedido enviado duas vezes vira um só registro. **Verificar:** Teste automático que envia o mesmo código duas vezes, inclusive em paralelo, e confere duas respostas de sucesso e uma linha no banco.
- [ ] Se a gravação do arquivo falha, o app não diz que o pedido foi gravado. **Verificar:** Teste automático que simula a falha de gravação e confere que a tela mostra erro.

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

- A arquitetura não define a linguagem do servidor. Confirme com o responsável antes da T-01.
- Use só dados de exemplo, porque ainda não há login. Não exponha este servidor na internet.
- É preciso ter um aparelho do modelo que a empresa fornece. O modelo não está escrito nos requisitos; peça a Diego.
- A opção "forçar parada" do Android suspende o envio até o app ser aberto. É um limite conhecido, não um defeito.
- Não use WorkManager nem Room, porque os dois dependem de um banco proibido pela regra C-01.

_Gerado pelo Lintel de roadmap.yaml._
