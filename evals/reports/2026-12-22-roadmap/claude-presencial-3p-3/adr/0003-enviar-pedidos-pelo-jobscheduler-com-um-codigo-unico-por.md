# 0003. Enviar pedidos pelo JobScheduler com um código único por pedido

Estado: aceita  
Data: 2026-12-22

## Contexto

Os pedidos precisam subir sozinhos quando a conexão voltar (RF-02). Com os 22 vendedores enviando juntos, nenhum pedido pode se perder nem se repetir (RNF-02). A conexão pode cair depois de o servidor gravar e antes de o aparelho receber a confirmação. A C-01 impede bibliotecas que guardam os envios em outro banco dentro do app.

## Decisão

O JobScheduler, do próprio Android, dispara o envio quando há rede. O app também tenta enviar ao ser aberto. Cada pedido nasce no aparelho com um código único (UUID), que vai em toda tentativa de envio. O PostgreSQL aceita cada código uma só vez, com restrição de unicidade e ON CONFLICT. Se o código já existir, a API devolve a mesma confirmação e não cria outro pedido. O app apaga o arquivo do pedido só depois da confirmação do servidor. O mesmo envio baixa os dados de consulta novos.

## Alternativas consideradas

- WorkManager: É a biblioteca mais comum para isso, mas guarda os trabalhos em SQLite dentro do app, o que a C-01 proíbe.
- Serviço permanente com notificação fixa: Ficaria ligado o dia todo para esperar um evento que o sistema já avisa.

## Consequências

- O app pode repetir o envio sem criar pedido duplicado.
- O Android decide o minuto exato do envio e pode atrasá-lo para economizar bateria.
- É obrigatório testar no modelo da empresa com o app fechado, depois de horas sem rede e depois de reiniciar. Se o envio atrasar, o app deve ser isento da economia de bateria.
- Depois de "Forçar parada", o envio só volta quando o app for aberto.
- É obrigatório testar 22 aparelhos enviando juntos, com conexões cortadas no meio.

## Origem

Decisão D-03 da arquitetura.

**RF-02.** Quando a conexão voltar, o sistema deve enviar os pedidos gravados no aparelho sem ação do vendedor.

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

Diego, reunião 2026-01-13-1400 `01:33`

**RF-07.** O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora dela.

> Diego: "Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado."

Diego, reunião 2026-01-13-1400 `05:38`

**RNF-01.** O app deve funcionar no modelo de aparelho Android que a empresa fornece aos vendedores.

> Diego: "A empresa dá um Android pra cada um. Tudo igual, mesmo modelo."

Diego, reunião 2026-01-13-1400 `01:10`

**RNF-02.** O sistema deve receber os pedidos dos 22 vendedores enviados ao mesmo tempo.

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

Diego, reunião 2026-01-13-1400 `06:15`

_Gerado pelo Lintel de adrs.yaml._
