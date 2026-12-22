# 0006. Aprovar descontos em uma página web aberta no celular do supervisor

Estado: aceita  
Data: 2026-12-22

## Contexto

Pedido com mais de 7% de desconto fica parado até o supervisor da região aprovar pelo celular (RF-03, RF-04, RN-04). Aprovar exige internet, então o supervisor não precisa do modo sem conexão. Não se sabe se ele usa o Android da empresa (PA-10), e a página atende os dois casos. O Litoral está sem supervisor. Cláudio aprova por enquanto e vai definir quem assume (PA-02). Suposição (PA-08): a recusa encerra o pedido.

## Decisão

A própria API serve uma página adaptada ao celular, com os pedidos parados da região do supervisor e os botões de aprovar e recusar. A ligação entre região e aprovador é um cadastro no PostgreSQL, e o servidor confere a região em cada decisão. Cada decisão grava quem decidiu e quando. O pedido aprovado segue para a fila do ERP. O recusado é encerrado, e o vendedor vê o status.

## Alternativas consideradas

- Uma tela de aprovação dentro do app Android: Exigiria o Android da empresa também para o supervisor, o que não está confirmado. Volta a ser boa opção se a resposta da PA-10 for sim.
- Aprovação por mensagem no WhatsApp: Acrescenta um serviço externo e dificulta conferir quem aprovou e se a região é a dele.

## Consequências

- O supervisor aprova de qualquer celular com internet.
- Trocar o aprovador do Litoral é mudar um cadastro, sem alterar o sistema.
- O supervisor precisa abrir a página para ver pedidos novos, porque aviso no celular não foi pedido e ficou de fora.
- São duas interfaces para manter, o app e a página.
- Se a resposta da PA-08 for devolver o pedido ao vendedor, o fluxo da recusa muda.

## Origem

Decisão D-06 da arquitetura.

**RF-03.** Se o desconto do pedido passar de 7%, então o sistema deve manter o pedido parado até a aprovação.

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

Cláudio, reunião 2026-01-13-1400 `02:22`

**RF-04.** O sistema deve permitir que o supervisor aprove pelo celular os pedidos com desconto acima de 7%.

> Cláudio: "Fica parado até ele aprovar. Ele aprova pelo celular mesmo."

Cláudio, reunião 2026-01-13-1400 `02:22`

**RF-10.** O sistema deve permitir que o supervisor recuse um pedido com desconto acima de 7%.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-04.** Desconto acima de 7% precisa da aprovação do supervisor da região.

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

Cláudio, reunião 2026-01-13-1400 `02:02`

_Gerado pelo Lintel de adrs.yaml._
