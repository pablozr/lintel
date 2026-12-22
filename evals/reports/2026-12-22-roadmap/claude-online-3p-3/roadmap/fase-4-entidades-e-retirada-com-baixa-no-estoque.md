# Fase 4: Entidades e retirada com baixa no estoque

Estado: não iniciada  
Depende de: 2, 3  
ADRs: [0003](../adr/0003-manter-um-servidor-node-js-e-um-postgresql-para-todo-o.md), [0004](../adr/0004-controlar-o-estoque-por-lote-e-somar-o-saldo-a-partir-dos.md), [0005](../adr/0005-registrar-a-retirada-com-internet-e-conferir-as-regras-no.md)

## Objetivo

A coordenação cadastra as entidades e registra a retirada de terça ou quinta. O sistema bloqueia cadastro vencido, indica o lote que vence primeiro e dá baixa.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-24.** Criar no painel o cadastro de entidades com nome, número de pessoas atendidas e data da última renovação.

### Onda 2 (em paralelo)

- [ ] **T-25.** Registrar a renovação no painel e mostrar cada cadastro como em dia ou vencido, com prazo de um ano após a última renovação. (depois de T-24)
- [ ] **T-26.** Criar a tabela de retiradas, com entidade, data, categoria e quilos, e a restrição do banco que só aceita terça e quinta. (depois de T-24)

### Onda 3

- [ ] **T-27.** Criar a rota de retirada, que recusa dia errado, cadastro vencido e falta de saldo, trava os lotes e dá baixa em uma só transação, do que vence primeiro ao "sem data". (depois de T-25, T-26)

### Onda 4

- [ ] **T-28.** Criar no painel a tela de retirada, que só oferece terças e quintas, mostra os lotes na ordem de saída e informa o motivo da recusa. (depois de T-27)

## Fica fora

- Sugestão de divisão entre as entidades, que é a fase 5.
- Retirada sem internet, descartada na ADR 0005.
- Consulta do estoque pelas entidades, em aberto (PA-03).
- Agendamento de retirada pela entidade, em aberto (PA-17).

## Entregáveis

- O cadastro de entidades com renovação.
- A tela de retirada com baixa no estoque.

## Pronto quando

- [ ] Uma creche cadastrada com 20 crianças mostra 20 pessoas atendidas. **Verificar:** Cadastrar a creche no painel, reabrir o cadastro e conferir o número.
- [ ] Com 50 kg de secos, uma retirada de 20 kg fica gravada com entidade, data, categoria e quilos, e o estoque mostra 30 kg. **Verificar:** Teste automático que registra a retirada e compara a linha gravada e o saldo.
- [ ] Entre dois lotes de leite, com validade 20/03 e 25/03, o sistema indica e baixa primeiro o de 20/03. **Verificar:** Teste automático que retira menos que o primeiro lote e confere que só ele mudou.
- [ ] Retirada em segunda, quarta, sexta, sábado ou domingo não é aceita pela tela, pela rota nem pelo banco. **Verificar:** Teste automático com os sete dias da semana na rota e com inserção direta no banco. Na tela, conferir que os cinco dias não podem ser escolhidos.
- [ ] Entidade com cadastro vencido é bloqueada com a mensagem de cadastro vencido e volta a retirar depois da renovação. **Verificar:** Teste automático que tenta a retirada, recebe a recusa, registra a renovação e repete com sucesso.
- [ ] Duas retiradas ao mesmo tempo não passam do saldo. **Verificar:** Teste automático que dispara duas retiradas de 30 kg sobre 50 kg e confere uma aceita, uma recusada e saldo de 20 kg.
- [ ] Um alimento retirado por inteiro não aparece no aviso de vencimento. **Verificar:** Teste automático que retira todo o lote e roda a consulta do aviso com a data de dois dias antes da validade.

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

- A ADR 0005 está como proposta. Confirme se a retirada é registrada no sistema e por quem (PA-08) e se precisa funcionar sem internet (PA-19).
- A ADR 0004 também está como proposta, e a baixa por lote depende dela (PA-14).
- Está em aberto se o prazo conta da última renovação ou de uma data única, e quais documentos são exigidos (PA-10).
- Ninguém foi definido para montar a lista das 35 entidades com o número de pessoas (PA-04). Sem ela, a fase funciona só com dados de teste.
- O dia da retirada é conferido no fuso de São Paulo. Um servidor em outro fuso pode trocar o dia perto da meia-noite.

_Gerado pelo Lintel de roadmap.yaml._
