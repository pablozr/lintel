# 0004. Rodar um processo e um PostgreSQL em um só servidor

Estado: aceita  
Data: 2026-12-22

## Contexto

São 22 vendedores, com pico por volta das 18h (RNF-02). Receber um pedido é só gravá-lo no banco. Se o servidor parar, os pedidos esperam nos aparelhos (RF-02). O local da hospedagem não foi dito na reunião, e não há orçamento definido. Supomos uma máquina virtual em nuvem com acesso à API do ERP.

## Decisão

API, página do supervisor e tarefas do ERP rodam em um único processo. Esse processo e o PostgreSQL ficam em uma máquina virtual Linux. O PostgreSQL faz backup contínuo para um armazenamento fora dessa máquina.

## Alternativas consideradas

- PostgreSQL gerenciado, como o Amazon RDS: Cuida de backup e atualização por nós, mas é mais um serviço contratado, e não há orçamento definido. É a primeira troca a fazer se ninguém puder cuidar do servidor.
- Kubernetes com vários serviços: Exige operar um conjunto de máquinas, e nenhum requisito pede isso.

## Consequências

- Há um só servidor para instalar, atualizar e monitorar.
- Se a máquina parar, aprovações, sincronização e envio ao ERP param até ela voltar. Os vendedores seguem registrando pedidos.
- A equipe precisa atualizar o sistema e testar a restauração do backup.
- É obrigatório ter alerta de queda e de disco.
- O teste com 22 aparelhos simultâneos precisa confirmar que o servidor atende ao RNF-02.

## Origem

Decisão D-04 da arquitetura.

**RNF-02.** O sistema deve receber os pedidos dos 22 vendedores enviados ao mesmo tempo.

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

Diego, reunião 2026-01-13-1400 `06:15`

**RF-02.** Quando a conexão voltar, o sistema deve enviar os pedidos gravados no aparelho sem ação do vendedor.

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

Diego, reunião 2026-01-13-1400 `01:33`

_Gerado pelo Lintel de adrs.yaml._
