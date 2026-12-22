# 0001. Construir o app do vendedor como Android nativo em Kotlin

Estado: aceita  
Data: 2026-12-22

## Contexto

Na Serra o vendedor passa a manhã inteira sem sinal e precisa registrar pedidos assim mesmo (RF-01). Quando a conexão volta, o pedido precisa subir sem o vendedor apertar botão (RF-02). A empresa fornece um Android a cada vendedor, todos do mesmo modelo (RNF-01). O agendador do Android consegue enviar com o app fechado e depois de reiniciar o aparelho.

## Decisão

O vendedor usa um app Android nativo, escrito em Kotlin. A TI instala o app nos aparelhos da empresa. O app é testado no modelo que a empresa fornece.

## Alternativas consideradas

- Aplicativo web instalável (PWA): O envio em segundo plano do navegador não é padrão W3C, e o Chromium desiste depois de poucas tentativas. O armazenamento local dele também é um banco no aparelho, o que fere a C-01.

## Consequências

- O envio pode acontecer com o app fechado.
- Basta testar em um modelo de aparelho.
- O app só serve para Android.
- A TI precisa instalar cada versão nova nos aparelhos.
- O Google exige verificação do desenvolvedor e hoje isenta apps privados em aparelhos gerenciados pela empresa. É preciso confirmar com a TI se os aparelhos são gerenciados.

## Origem

Decisão D-01 da arquitetura.

**RF-01.** Enquanto o aparelho estiver sem internet, o sistema deve permitir que o vendedor registre pedidos.

> Cláudio: "Aí que tá. Na região da Serra não pega nada. O vendedor fica a manhã inteira sem sinal. Então tem que funcionar sem internet, de qualquer jeito."

Cláudio, reunião 2026-01-13-1400 `01:20`

**RF-02.** Quando a conexão voltar, o sistema deve enviar os pedidos gravados no aparelho sem ação do vendedor.

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

Diego, reunião 2026-01-13-1400 `01:33`

**RNF-01.** O app deve funcionar no modelo de aparelho Android que a empresa fornece aos vendedores.

> Diego: "A empresa dá um Android pra cada um. Tudo igual, mesmo modelo."

Diego, reunião 2026-01-13-1400 `01:10`

_Gerado pelo Lintel de adrs.yaml._
