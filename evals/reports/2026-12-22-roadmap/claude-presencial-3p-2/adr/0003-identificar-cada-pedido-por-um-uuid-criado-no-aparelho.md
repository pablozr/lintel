# 0003. Identificar cada pedido por um UUID criado no aparelho

Estado: aceita  
Data: 2026-12-22

## Contexto

A conexão pode cair depois que o servidor gravou o pedido e antes de a resposta chegar ao aparelho. O app então reenvia, e o pedido não pode se perder nem se repetir (RF-02, RNF-02). Os 22 vendedores enviam juntos no fim da tarde. A quantidade de pedidos por vendedor não foi informada (PA-06). Suposição: os 22 envios simultâneos cabem num só processo do servidor.

## Decisão

O app cria um UUID (identificador único) ao concluir o pedido e repete o mesmo UUID em todo reenvio. A API grava com INSERT ... ON CONFLICT DO NOTHING sobre uma chave única no UUID. Ela só confirma o recebimento depois do commit. Se o UUID já existir com o mesmo conteúdo, a API responde sucesso. Com conteúdo diferente, responde erro.

## Alternativas consideradas

- Número do pedido criado pelo servidor: Sem internet não há número, e um reenvio pareceria um pedido novo.
- Comparar cliente, itens e horário para achar repetidos: Dois pedidos iguais e legítimos seriam tratados como um só.

## Consequências

- Reenviar é seguro. O app pode repetir o envio até receber a confirmação.
- O UUID é ruim de ditar por telefone. A tela precisa mostrar também um número curto.
- O conteúdo de um pedido não pode mudar depois que ele recebe o UUID.
- O teste do RNF-02, com 22 aparelhos enviando ao mesmo tempo, passa a ser obrigatório para confirmar a suposição.

## Origem

Decisão D-03 da arquitetura.

**RF-02.** Quando a conexão voltar, o sistema deve enviar os pedidos gravados no aparelho sem ação do vendedor.

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

Diego, reunião 2026-01-13-1400 `01:33`

**RNF-02.** O sistema deve receber os pedidos dos 22 vendedores enviados ao mesmo tempo.

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

Diego, reunião 2026-01-13-1400 `06:15`

_Gerado pelo Lintel de adrs.yaml._
