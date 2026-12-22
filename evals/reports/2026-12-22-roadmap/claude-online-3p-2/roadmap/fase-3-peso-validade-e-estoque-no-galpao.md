# Fase 3: Peso, validade e estoque no galpão

Estado: não iniciada  
Depende de: 1  
ADRs: [0001](../adr/0001-usar-um-app-web-instalado-na-tela-inicial-do-celular.md), [0002](../adr/0002-guardar-os-registros-numa-fila-no-celular-ate-o-servidor.md), [0005](../adr/0005-controlar-o-estoque-por-lote-e-somar-o-saldo-das.md)

## Objetivo

No fundo do galpão, sem sinal, o voluntário lança o peso e as validades. A coordenação vê quanto há de cada categoria e de cada lote.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-18.** Criar as migrações do peso da coleta, dos lotes, com parceiro, categoria e validade opcional, e das movimentações em quilos.
- [ ] **T-21.** Guardar no celular a última cópia das coletas e dos lotes, incluindo o que ainda está na fila do próprio aparelho.

### Onda 2 (em paralelo)

- [ ] **T-19.** Criar a rota que grava o peso de uma coleta, em quilos, uma só vez por UUID. (depois de T-18)
- [ ] **T-20.** Criar a rota de separação, em que cada parte com a sua validade vira um lote com uma movimentação de entrada. (depois de T-18)
- [ ] **T-22.** Montar a tela de peso, que lista as coletas pendentes e salva os quilos na fila. (depois de T-21)
- [ ] **T-23.** Montar a tela de separação, com quilos e validade de cada parte e a opção sem etiqueta. Salvar na fila. (depois de T-21)

### Onda 3 (em paralelo)

- [ ] **T-24.** Mostrar na consulta de coletas o peso ou o estado de peso pendente. (depois de T-19)
- [ ] **T-25.** Montar a tela de estoque, com o saldo por categoria e por lote, somado das movimentações. (depois de T-20)

## Fica fora

- Descarte e aviso de vencimento, que são a fase 4.
- Baixa por retirada, que é a fase 5.
- Consulta do estoque pelas entidades, que segue em aberto (PA-03).
- Controle por produto, como arroz ou macarrão. O lote é por categoria e validade.

## Entregáveis

- Telas de peso e de separação no celular, funcionando sem sinal.
- Tela de estoque no painel da coordenação.

## Pronto quando

- [ ] Uma chegada com pão e laticínio guarda dois pesos em quilos, um por categoria. **Verificar:** Teste automático que cria uma coleta de cada categoria, lança os dois pesos e confere os valores no banco.
- [ ] Uma coleta ainda não pesada mostra as caixas e o peso como pendente. **Verificar:** Registrar uma coleta sem peso e abrir a consulta. As caixas aparecem, com o peso pendente.
- [ ] Um laticínio com validade 20/03 fica num lote com essa data. **Verificar:** Teste automático que envia a separação e confere parceiro, categoria, validade e quilos do lote.
- [ ] Coleta, peso e validade lançados em sequência sem sinal chegam ao servidor em ordem. **Verificar:** Em modo avião, registrar uma coleta, pesar e separar. Fechar e abrir o app, e o contador mostra 3. Voltar o sinal com o app aberto. O estoque mostra o lote uma única vez.
- [ ] O saldo é a soma das movimentações. **Verificar:** Teste automático com três entradas em dois lotes de uma categoria, comparando a soma com o saldo da tela de estoque.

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

- A ADR 0005 está como proposta e depende da PA-19: a retirada precisa funcionar sem internet? Lotes e movimentações nascem nesta fase. Buscar a resposta antes de começar.
- PA-14 em aberto: supõe-se que o lote é a parte de uma categoria com a mesma validade.
- PA-15 em aberto: não se sabe se a separação ocorre na chegada ou só na retirada. O que não foi separado não tem lote, validade nem aviso.
- PA-01 em aberto: o alimento sem etiqueta vira lote sem validade. Guardar a chegada do lote, que dá a ordem de saída desses casos.
- PA-07 em aberto: supõe-se que cada parceiro é pesado separado. O relatório da fase 7 depende disso.
- A arquitetura não diz o que fazer quando a soma dos quilos separados difere do peso lançado. Confirmar antes da T-20.
- As movimentações precisam aceitar retirada e descarte, usados nas fases 4 e 5.

_Gerado pelo Lintel de roadmap.yaml._
