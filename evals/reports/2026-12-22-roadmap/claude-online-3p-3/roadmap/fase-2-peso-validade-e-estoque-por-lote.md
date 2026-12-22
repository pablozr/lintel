# Fase 2: Peso, validade e estoque por lote

Estado: não iniciada  
Depende de: 1  
ADRs: [0001](../adr/0001-usar-um-app-web-instalavel-que-grava-primeiro-no-celular.md), [0002](../adr/0002-enviar-os-registros-por-uma-fila-com-identificador-unico.md), [0003](../adr/0003-manter-um-servidor-node-js-e-um-postgresql-para-todo-o.md), [0004](../adr/0004-controlar-o-estoque-por-lote-e-somar-o-saldo-a-partir-dos.md), [0009](../adr/0009-hospedar-o-servidor-e-o-postgresql-em-planos-pagos-da-render.md)

## Objetivo

No galpão, sem sinal, o voluntário lança o peso de cada categoria e a validade do que separou. A coordenação vê o estoque por lote, com o que vence primeiro no topo.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-10.** Criar as tabelas de pesos, lotes e movimentos, com o saldo calculado pela soma dos movimentos.
- [ ] **T-11.** Criar no app a tela de peso, que lista as coletas pendentes, inclusive as que ainda estão na fila, e grava no celular os quilos de cada categoria.
- [ ] **T-12.** Criar no app a tela de separação, que grava no celular a validade e os quilos de cada lote, com a opção "sem data" para alimento sem etiqueta.
- [ ] **T-16.** Programar a cópia semanal do banco para fora da Render e escrever o passo a passo de restauração.
- [ ] **T-17.** Configurar os alertas de queda do servidor e de falta de espaço em disco no banco.

### Onda 2

- [ ] **T-13.** Receber peso e separação no servidor, com chave única no UUID, e criar o lote com o movimento de entrada. (depois de T-10)

### Onda 3 (em paralelo)

- [ ] **T-14.** Mostrar no painel o peso na lista de coletas, como pendente enquanto não for lançado. (depois de T-13)
- [ ] **T-15.** Criar no painel a tela de estoque, com o saldo por categoria, os lotes em ordem de validade e a lista própria dos lotes "sem data". (depois de T-13)

## Fica fora

- Aviso de vencimento e descarte, que são a fase 3.
- Baixa por retirada e indicação do lote que sai primeiro, que são a fase 4.
- Validade estimada para hortifruti, em aberto (PA-01).
- Controle por produto, como arroz ou leite, descartado na ADR 0004.

## Entregáveis

- As telas de peso e de separação no app.
- A tela de estoque no painel.
- A cópia semanal, o passo a passo de restauração e os alertas ativos.

## Pronto quando

- [ ] Uma chegada com pão e laticínio guarda dois pesos em quilos, um por categoria. **Verificar:** Teste automático que envia os dois pesos e lê os dois valores no banco.
- [ ] Uma coleta ainda não pesada mostra as caixas e o peso como pendente. **Verificar:** Registrar uma coleta, abrir a lista no painel e conferir. Lançar o peso, recarregar e ver os quilos.
- [ ] Um laticínio separado com validade 20/03 aparece no estoque com essa data e com os quilos informados. **Verificar:** Teste automático que envia a separação e confere o lote, o movimento de entrada e o saldo.
- [ ] Coleta, peso e validade feitos em modo avião continuam no celular depois de fechar o app e sobem sem repetição. **Verificar:** Passo a passo no celular. Ligar o modo avião, lançar os três, fechar e abrir o app, conferir 3 pendentes, voltar o sinal e ver cada um uma vez no painel.
- [ ] O banco volta a partir da cópia semanal. **Verificar:** Seguir o passo a passo em um PostgreSQL vazio e comparar o número de coletas, lotes e movimentos com o banco original.
- [ ] Os alertas chegam a quem cuida do sistema. **Verificar:** Parar o servidor de teste e baixar por um momento o limite do alerta de disco. Conferir que cada aviso chegou.

## Requisitos

### RF-02

Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso de cada categoria.

**Critérios de aceite**

- Dada uma chegada com pão e laticínio, quando o voluntário lança o peso de cada um, então o sistema guarda dois pesos em quilos, um por categoria.
- Dada uma coleta que ainda não foi pesada, quando ela é consultada, então as caixas aparecem e o peso aparece como pendente.

### RF-04

Quando um alimento com etiqueta for separado no galpão, o sistema deve registrar a data de validade dele.

**Critérios de aceite**

- Dado um laticínio com validade 20/03 na etiqueta, quando o voluntário anota a data na separação, então o alimento fica no sistema com validade 20/03.

### RF-05

Quando o sinal de internet voltar, o sistema deve enviar os registros feitos sem conexão.

**Critérios de aceite**

- Dados três registros feitos sem internet, quando o celular volta a ter sinal, então os três são enviados sem que o voluntário digite nada de novo.
- Depois do envio, cada registro aparece uma única vez no sistema.

### RNF-01

O sistema deve aceitar, sem conexão com a internet, os registros de peso, validade e descarte feitos no galpão.

**Critérios de aceite**

- Com o celular em modo avião, o voluntário lança um peso, uma validade e um descarte, e os três registros ficam salvos no aparelho.
- Dado um registro salvo sem internet, quando o aplicativo é fechado e aberto de novo ainda sem sinal, então o registro continua lá.

## Notas para o agente

- A ADR 0004 está como proposta. Confirme com o cliente o controle por lote (PA-14) e a pesagem de cada parceiro separado (PA-07) antes de começar.
- O peso fica ligado à coleta e, por ela, ao parceiro. A fase 6 soma os quilos do doador a partir daí.
- O UUID do lote nasce no celular. Assim, o descarte da fase 3 pode citar um lote que ainda está na fila.
- Quem pesa pode não ser quem coletou. A coleta de outro celular só aparece depois que ela foi enviada e a lista local foi atualizada com sinal.
- Está em aberto quando a separação acontece (PA-15). O que foi pesado e não separado ainda não tem lote, validade nem aviso.
- Não foi decidido o que fazer se a soma dos lotes separados for diferente do peso lançado. Pergunte antes de bloquear ou aceitar.
- O local da cópia semanal e quem repete o teste de restauração não foram decididos.
- A ADR 0009 está como proposta, à espera do orçamento.

_Gerado pelo Lintel de roadmap.yaml._
