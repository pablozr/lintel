# Fase 5: Entidades e divisão dos alimentos

Estado: não iniciada  
Depende de: 3  
ADRs: [0001](../adr/0001-concentrar-todas-as-regras-em-um-servidor-web-unico.md), [0004](../adr/0004-controlar-o-estoque-por-lote-com-historico-de-movimentacoes.md)

## Objetivo

Heloísa cadastra as entidades, recebe uma sugestão de divisão proporcional às pessoas atendidas, ajusta e fecha.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-33.** Criar a migração das tabelas de entidades, renovações e divisões.

### Onda 2 (em paralelo)

- [ ] **T-34.** Montar no painel o cadastro de entidades, com nome e número de pessoas atendidas. (depois de T-33)
- [ ] **T-35.** Registrar a renovação do cadastro com a data e mostrar se a entidade está em dia ou vencida. (depois de T-33)

### Onda 3

- [ ] **T-36.** Calcular a sugestão de cada categoria a partir do saldo dos lotes, em proporção às pessoas atendidas. Entidade vencida fica fora. (depois de T-33, T-35)

### Onda 4

- [ ] **T-37.** Montar no painel a tela da divisão, com ajuste das quantidades e o fechamento. (depois de T-36)

## Fica fora

- Registro da retirada e bloqueio da entidade vencida, que são a fase 6.
- Baixa do estoque. Fechar a divisão não muda o saldo.
- Arquivos dos documentos da entidade. O sistema guarda só a data da renovação.
- Consulta do estoque pelas entidades (PA-03), ainda sem resposta.

## Entregáveis

- O cadastro de entidades com a situação de cada uma.
- A tela da divisão, da sugestão até o fechamento.

## Pronto quando

- [ ] O cadastro mostra quantas pessoas a entidade atende. **Verificar:** Cadastrar uma creche com 20 pessoas e reabrir o cadastro. O número 20 aparece.
- [ ] A sugestão é proporcional às pessoas atendidas. **Verificar:** Teste automático com 140 kg de pão, uma creche com 20 pessoas e uma casa de acolhida com 120. A sugestão é 20 kg e 120 kg.
- [ ] Entidade vencida não entra na sugestão. **Verificar:** Teste automático com uma entidade em dia e uma vencida. A sugestão traz só a que está em dia.
- [ ] A divisão fechada guarda o ajuste de Heloísa. **Verificar:** Teste automático que muda uma sugestão de 20 kg para 30 kg e fecha. A divisão fechada mostra 30 kg, e uma nova mudança é recusada.
- [ ] Um cadastro vencido volta a ficar em dia depois da renovação. **Verificar:** Teste automático que passa a data do prazo, confere a situação vencida, registra a renovação e confere a situação em dia.

## Requisitos

### RF-08

O sistema deve guardar, no cadastro de cada entidade, o número de pessoas que ela atende.

**Critérios de aceite**

- Dada uma creche que atende 20 crianças, quando ela é cadastrada com esse número, então o cadastro mostra 20 pessoas atendidas.

### RF-09

Quando a distribuição for preparada, o sistema deve sugerir a divisão dos alimentos proporcional ao número de pessoas atendidas por entidade.

**Critérios de aceite**

- Dados 140 kg de pão, única categoria disponível, para dividir entre uma creche com 20 pessoas e uma casa de acolhida com 120, quando a sugestão é gerada, então ela indica 20 kg para a creche e 120 kg para a casa de acolhida.

### RF-10

Enquanto a divisão não estiver fechada, o sistema deve permitir que Heloísa ajuste as quantidades sugeridas.

**Critérios de aceite**

- Dada uma sugestão de 20 kg para uma entidade, quando Heloísa muda para 30 kg e fecha a divisão, então a divisão fechada mostra 30 kg para essa entidade.

### RN-03

A entidade precisa renovar o cadastro todo ano, com a documentação.

**Critérios de aceite**

- Dado um cadastro que passou do prazo anual de renovação sem ser renovado, quando ele é consultado, então aparece como vencido.
- Dado um cadastro vencido, quando a entidade apresenta a documentação e a renovação é registrada, então ele volta a aparecer como em dia.

## Notas para o agente

- PA-10 em aberto: o cadastro vence um ano após a renovação ou em uma data única para todas? Quais documentos são exigidos? Pergunte antes da T-35 e deixe a conta do prazo em um lugar só, porque a fase 6 a usa.
- PA-11 em aberto: a arquitetura supôs que a entidade vencida fica fora da sugestão.
- PA-16 em aberto: a arquitetura supôs que a divisão é feita por categoria.
- PA-02 em aberto: não se sabe quem ajusta a divisão nas férias de Heloísa.
- PA-04 em aberto: ninguém foi escolhido para montar a lista das 35 entidades com o número de pessoas. Sem ela, a sugestão não serve para uso real.
- A ADR 0004 está como proposta. O saldo por categoria vem da soma dos lotes.
- A arquitetura não define o arredondamento dos quilos. Confirme com Heloísa e confira que a soma da sugestão não passa do saldo.
- Esta fase e a fase 4 não dependem uma da outra.

_Gerado pelo Lintel de roadmap.yaml._
