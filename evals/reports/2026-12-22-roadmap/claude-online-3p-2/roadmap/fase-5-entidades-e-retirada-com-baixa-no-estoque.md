# Fase 5: Entidades e retirada com baixa no estoque

Estado: não iniciada  
Depende de: 3, 4  
ADRs: [0003](../adr/0003-concentrar-telas-e-regras-em-uma-aplicacao-com-um-postgresql.md), [0005](../adr/0005-controlar-o-estoque-por-lote-e-somar-o-saldo-das.md)

## Objetivo

Às terças e quintas, a entidade em dia retira os alimentos. O sistema indica o lote que vence primeiro e dá baixa no estoque.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-32.** Montar o cadastro de entidades, com o número de pessoas atendidas.
- [ ] **T-34.** Ordenar os lotes de cada categoria pela validade mais próxima, com os lotes sem validade ordenados pela chegada.

### Onda 2

- [ ] **T-33.** Registrar a renovação anual, com a confirmação de que a documentação foi apresentada, e mostrar o cadastro como em dia ou vencido. (depois de T-32)

### Onda 3

- [ ] **T-35.** Criar a rota de retirada que, numa só transação, confere dia e cadastro, trava os lotes, confere o saldo e grava as baixas. (depois de T-33, T-34)

### Onda 4

- [ ] **T-36.** Montar a tela de retirada, com entidade, categoria e quilos, os lotes indicados em ordem e a mensagem de cada bloqueio. (depois de T-34, T-35)

### Onda 5

- [ ] **T-37.** Desativar a tela de retirada quando não há sinal e explicar que ela exige conexão. (depois de T-36)

## Fica fora

- Sugestão de divisão entre as entidades, que é a fase 6.
- Retirada sem sinal, que depende da PA-19.
- Guarda dos arquivos da documentação. O sistema só registra que ela foi apresentada.
- Agendamento de retirada, que segue em aberto (PA-17).

## Entregáveis

- Cadastro de entidades com a situação da renovação.
- Tela de retirada com baixa por lote.

## Pronto quando

- [ ] O cadastro guarda o número de pessoas atendidas. **Verificar:** Cadastrar uma creche com 20 pessoas e reabrir o cadastro. Ele mostra 20.
- [ ] Uma retirada guarda entidade, data, categoria e quilos, e dá baixa no estoque. **Verificar:** Teste automático que retira 20 kg de um estoque de 50 kg de secos, confere os quatro dados gravados e encontra saldo de 30 kg.
- [ ] Só terça e quinta aceitam retirada. **Verificar:** Teste automático com o relógio fixado em cada dia da semana. A rota aceita em dois e recusa nos outros cinco.
- [ ] Cadastro vencido bloqueia a retirada até a renovação. **Verificar:** Teste automático com renovação feita há mais de um ano. O cadastro aparece vencido, e a retirada é recusada com essa mensagem. Depois de renovar, ele aparece em dia e a mesma retirada é aceita.
- [ ] O lote que vence primeiro é indicado primeiro. **Verificar:** Teste automático com lotes de leite de 20/03 e 25/03. A tela indica o de 20/03 antes, e a baixa começa por ele.
- [ ] Duas retiradas ao mesmo tempo não gastam o mesmo alimento. **Verificar:** Teste automático que dispara duas retiradas de 30 kg contra um saldo de 50 kg. Uma é gravada, a outra é recusada e o saldo fica em 20 kg.
- [ ] Um lote retirado por inteiro não gera aviso. **Verificar:** Teste automático que zera por retirada um lote que vence em dois dias e confere que ele não está no aviso.

## Requisitos

### RF-08

O sistema deve guardar, no cadastro de cada entidade, o número de pessoas que ela atende.

**Critérios de aceite**

- Dada uma creche que atende 20 crianças, quando ela é cadastrada com esse número, então o cadastro mostra 20 pessoas atendidas.

### RF-12

Quando uma entidade retirar alimentos, o sistema deve registrar a retirada.

**Critérios de aceite**

- Dada uma entidade que retira 20 kg de secos, quando a retirada é registrada, então o sistema guarda a entidade, a data, a categoria e os 20 kg.

### RF-14

Quando uma retirada for registrada, o sistema deve dar baixa da quantidade retirada no estoque do galpão.

**Critérios de aceite**

- Dados 50 kg de secos no galpão, quando é registrada uma retirada de 20 kg de secos, então o estoque passa a mostrar 30 kg de secos.
- Dado um alimento retirado por inteiro, quando faltam dois dias para ele vencer, então o sistema não emite aviso.

### RN-01

A retirada pelas entidades acontece só às terças e quintas.

**Critérios de aceite**

- Nenhuma tela do sistema permite marcar retirada em segunda, quarta, sexta, sábado ou domingo.

### RN-02

Na separação, sai primeiro o alimento que vence primeiro.

**Critérios de aceite**

- Dados dois lotes de leite, um com validade 20/03 e outro 25/03, quando a separação é feita, então o sistema indica primeiro o lote de 20/03.

### RN-03

A entidade precisa renovar o cadastro todo ano, com a documentação.

**Critérios de aceite**

- Dado um cadastro que passou do prazo anual de renovação sem ser renovado, quando ele é consultado, então aparece como vencido.
- Dado um cadastro vencido, quando a entidade apresenta a documentação e a renovação é registrada, então ele volta a aparecer como em dia.

### RN-04

Entidade com o cadastro vencido não pode retirar alimentos até renovar.

**Critérios de aceite**

- Dada uma entidade com cadastro vencido, quando alguém tenta registrar uma retirada para ela, então o sistema bloqueia e informa que o cadastro venceu.
- Dada a mesma entidade depois de renovar, quando a retirada é registrada, então o sistema aceita.

## Notas para o agente

- A ADR 0005 está como proposta e depende da PA-19. Se a retirada precisar funcionar sem internet, esta fase muda. Não começar sem a resposta.
- PA-08 em aberto: não se sabe se a retirada será registrada nem por quem. Supõe-se que sim.
- PA-10 em aberto: supõe-se que o cadastro vence um ano depois da última renovação. Faltam os documentos exigidos.
- PA-04 em aberto: ninguém ficou de montar a lista das 35 entidades com o número de pessoas. Sem ela, a fase funciona só com dados de exemplo.
- A arquitetura não diz se um lote já vencido pode ser retirado. Confirmar antes da T-34.
- A ADR 0006 fixa a data de São Paulo para o aviso. Usar a mesma no dia da retirada, para um horário em UTC não trocar o dia.

_Gerado pelo Lintel de roadmap.yaml._
