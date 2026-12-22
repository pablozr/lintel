# 0008. Hospedar o sistema em uma máquina na AWS com PostgreSQL gerenciado em São Paulo

Estado: proposta  
Data: 2026-12-22

## Contexto

Esta ADR depende de respostas do cliente que ainda não têm pergunta registrada nos requisitos. A empresa aceita hospedar em nuvem, com uma conta mensal e uma parada ocasional? A arquitetura supôs que sim. A API do ERP é acessível pela internet ou só pela rede interna? O local do ERP não foi informado. Os aparelhos precisam alcançar a API pela internet (RF-02). O integrador precisa ficar ligado o tempo todo para levar os pedidos ao ERP (RF-08). Os pedidos precisam de backup, e nenhum requisito define a disponibilidade.

## Decisão

O programa da API e do integrador roda numa máquina EC2 na região de São Paulo, com reinício automático. O banco é um RDS for PostgreSQL em uma zona, na mesma região. Ele tem backup automático e recuperação a um ponto no tempo. Se o ERP estiver na rede interna, uma VPN site a site liga essa rede à nuvem.

## Alternativas consideradas

- Aplicação e PostgreSQL na mesma máquina: Backup contínuo, monitoramento e restauração do banco ficariam por nossa conta.
- Servidor dentro da empresa: Energia, internet e backup externo ficariam por conta da empresa. Volta à mesa se o ERP só for acessível por lá.
- Cloud Run: Uma instância ociosa pode ser encerrada a qualquer momento, o que atrapalha o integrador sempre ativo.
- RDS em duas zonas (Multi-AZ): Nenhum requisito define disponibilidade, e os aparelhos guardam os pedidos durante uma parada.

## Consequências

- O serviço gerenciado cuida do backup dos pedidos. A restauração precisa ser testada.
- Uma falha da máquina ou da zona para a sincronização e as aprovações até o reinício ou a restauração.
- A máquina ainda precisa de atualização do sistema operacional.
- É obrigatório ter alerta de queda da máquina e de disco do banco.
- Há uma conta mensal de nuvem, que não foi estimada.

## Origem

Decisão D-08 da arquitetura.

**RF-02.** Quando a conexão voltar, o sistema deve enviar os pedidos gravados no aparelho sem ação do vendedor.

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

Diego, reunião 2026-01-13-1400 `01:33`

**RF-08.** Quando um pedido for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento".

> Diego: "O pedido aprovado entra no ERP com o status "pendente de faturamento". Daí pra frente é o processo normal do escritório."

Diego, reunião 2026-01-13-1400 `06:02`

**RNF-02.** O sistema deve receber os pedidos dos 22 vendedores enviados ao mesmo tempo.

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

Diego, reunião 2026-01-13-1400 `06:15`

_Gerado pelo Lintel de adrs.yaml._
