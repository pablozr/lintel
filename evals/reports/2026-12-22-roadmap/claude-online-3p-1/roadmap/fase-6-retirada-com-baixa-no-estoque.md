# Fase 6: Retirada com baixa no estoque

Estado: não iniciada  
Depende de: 4, 5  
ADRs: [0001](../adr/0001-concentrar-todas-as-regras-em-um-servidor-web-unico.md), [0004](../adr/0004-controlar-o-estoque-por-lote-com-historico-de-movimentacoes.md)

## Objetivo

Na terça ou na quinta, o voluntário registra o que a entidade levou. O sistema confere o cadastro, indica o que sai primeiro e baixa o estoque.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-38.** Criar a migração da tabela de retiradas, com entidade, data, categoria e quilos, ligada às movimentações dos lotes.

### Onda 2

- [ ] **T-39.** Criar a rota de retirada, que grava a retirada e baixa os lotes na mesma transação, com as linhas bloqueadas. Ela recusa quilos acima do saldo. (depois de T-38)

### Onda 3 (em paralelo)

- [ ] **T-40.** Recusar no servidor a retirada fora de terça e quinta, pela data de São Paulo. (depois de T-39)
- [ ] **T-41.** Recusar no servidor a retirada de entidade com cadastro vencido e informar que o cadastro venceu. (depois de T-39)
- [ ] **T-42.** Montar a tela de retirada no app, com os lotes da categoria em ordem de validade. Sem internet, ela avisa que a retirada precisa de sinal e não grava. (depois de T-39)
- [ ] **T-43.** Mostrar no painel as retiradas registradas e o saldo por categoria. (depois de T-39)

## Fica fora

- Retirada sem internet, descartada na ADR 0004.
- Agendamento de retirada (PA-17), ainda sem resposta.
- Consulta do estoque pelas entidades (PA-03), ainda sem resposta.

## Entregáveis

- A tela de retirada no app.
- A lista de retiradas e o saldo por categoria no painel.

## Pronto quando

- [ ] A retirada guarda os dados e baixa o estoque. **Verificar:** Teste automático com 50 kg de secos e uma retirada de 20 kg. Ficam gravados entidade, data, categoria e 20 kg, e o saldo é 30 kg.
- [ ] Só há retirada na terça e na quinta. **Verificar:** Teste automático que tenta uma retirada em cada dia da semana. Só terça e quinta são aceitas. Na tela, em outro dia, não dá para registrar.
- [ ] Entidade vencida é bloqueada até renovar. **Verificar:** Teste automático que tenta a retirada com o cadastro vencido e recebe o aviso de que ele venceu. Depois da renovação, a mesma retirada é aceita.
- [ ] O lote que vence primeiro é indicado primeiro. **Verificar:** Abrir a retirada de laticínio com lotes de leite de 20/03 e 25/03. O de 20/03 aparece no topo.
- [ ] Alimento retirado por inteiro não gera aviso. **Verificar:** Teste automático que retira todo o lote de 20/03 e consulta o aviso em 18/03. O lote não aparece.
- [ ] Duas retiradas ao mesmo tempo não usam o mesmo saldo. **Verificar:** Teste automático com um lote de 20 kg e duas retiradas simultâneas de 15 kg. Uma é aceita, a outra é recusada e o saldo é 5 kg.
- [ ] Sem internet, a retirada não é gravada. **Verificar:** Em modo avião, abrir a tela de retirada. Ela avisa que precisa de sinal, e a fila de envio não ganha nenhum item.

## Requisitos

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

### RN-04

Entidade com o cadastro vencido não pode retirar alimentos até renovar.

**Critérios de aceite**

- Dada uma entidade com cadastro vencido, quando alguém tenta registrar uma retirada para ela, então o sistema bloqueia e informa que o cadastro venceu.
- Dada a mesma entidade depois de renovar, quando a retirada é registrada, então o sistema aceita.

## Notas para o agente

- A ADR 0004 está como proposta. Confirme antes de começar a PA-19 (a retirada pode depender de internet) e a PA-08 (quem registra a retirada).
- Em aberto: a ADR 0004 permite anotar a retirada sem sinal e lançar depois, mas a RN-01 barra o lançamento fora de terça e quinta. Pergunte o que fazer com a anotação que ficou para o dia seguinte.
- Em aberto: um lote já vencido fica no topo da ordem de validade. A arquitetura não diz se ele pode ser retirado. Pergunte antes da T-39.
- Em aberto: a arquitetura não diz se a retirada pode passar do que a divisão fechada deu à entidade.
- Use a mesma conta de prazo do cadastro criada na fase 5.

_Gerado pelo Lintel de roadmap.yaml._
