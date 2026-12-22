# 0008. Rodar um só processo na nuvem com PostgreSQL gerenciado

Estado: proposta  
Data: 2026-12-22

## Contexto

O sistema atende 22 vendedores, que enviam ao mesmo tempo no fim da tarde (RNF-02), e isso não pede mais de um processo. O envio dos aparelhos e a entrega ao ERP dependem de o servidor estar no ar (RF-02, RF-08). Nenhuma reunião falou de hospedagem ou orçamento. Esta ADR depende de uma resposta de Diego, da TI: a API do ERP pode ser acessada da nuvem? Se não puder, a melhor opção passa a ser um servidor dentro da empresa.

## Decisão

A API, a página do supervisor e as tarefas de fundo são um só programa, em uma máquina virtual em São Paulo. O PostgreSQL é o serviço gerenciado Amazon RDS, na mesma região, com backup automático e retenção definida. O programa reinicia sozinho se cair e gera um alerta de queda.

## Alternativas consideradas

- Separar API, aprovação e integração em microsserviços: Multiplica o que publicar e monitorar, sem requisito que peça essa separação.
- PostgreSQL instalado na mesma máquina virtual: Custaria uma peça a menos, mas alguém teria de montar, vigiar e testar o backup.
- Servidor dentro da empresa, ao lado do ERP: Os aparelhos dependeriam da internet e da energia do escritório. Vira a melhor opção se o ERP não puder ser acessado de fora.

## Consequências

- Há um só programa para publicar e monitorar, e o banco pode voltar a um ponto no tempo.
- Se a máquina parar, o envio e a aprovação esperam, mas o vendedor continua gravando pedidos no aparelho.
- Uma tarefa de fundo pesada disputa a mesma máquina com a API.
- Há custo mensal de nuvem, que não foi estimado.
- É obrigatório testar a restauração do backup e ter alerta de espaço em disco no banco.

## Origem

Decisão D-08 da arquitetura.

**RNF-02.** O sistema deve receber os pedidos dos 22 vendedores enviados ao mesmo tempo.

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

Diego, reunião 2026-01-13-1400 `06:15`

**RF-02.** Quando a conexão voltar, o sistema deve enviar os pedidos gravados no aparelho sem ação do vendedor.

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

Diego, reunião 2026-01-13-1400 `01:33`

**RF-08.** Quando um pedido for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento".

> Diego: "O pedido aprovado entra no ERP com o status "pendente de faturamento". Daí pra frente é o processo normal do escritório."

Diego, reunião 2026-01-13-1400 `06:02`

_Gerado pelo Lintel de adrs.yaml._
