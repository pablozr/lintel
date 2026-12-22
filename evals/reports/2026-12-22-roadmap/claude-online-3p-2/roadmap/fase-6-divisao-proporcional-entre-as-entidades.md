# Fase 6: Divisão proporcional entre as entidades

Estado: não iniciada  
Depende de: 5  
ADRs: [0003](../adr/0003-concentrar-telas-e-regras-em-uma-aplicacao-com-um-postgresql.md), [0005](../adr/0005-controlar-o-estoque-por-lote-e-somar-o-saldo-das.md)

## Objetivo

A coordenação recebe uma sugestão de quilos por entidade, ajusta o que quiser e fecha a divisão.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-38.** Calcular a sugestão de cada categoria com saldo, na proporção das pessoas atendidas pelas entidades com cadastro em dia.
- [ ] **T-39.** Criar as migrações e as rotas para guardar a divisão aberta, ajustar quantidades e fechar, só para o perfil de coordenação.

### Onda 2 (em paralelo)

- [ ] **T-40.** Montar a tela da divisão, com quilos por entidade e categoria, edição enquanto aberta e a diferença entre o total distribuído e o saldo. (depois de T-38, T-39)
- [ ] **T-41.** Recusar no servidor qualquer ajuste numa divisão já fechada. (depois de T-39)

## Fica fora

- Baixa no estoque ao fechar a divisão. A baixa só ocorre na retirada, feita na fase 5.
- Limite da retirada pelo que a divisão prevê, que a arquitetura não definiu.
- Consulta da divisão pelas entidades.

## Entregáveis

- Tela da divisão, da sugestão ao fechamento.

## Pronto quando

- [ ] A sugestão é proporcional às pessoas atendidas. **Verificar:** Teste automático com 140 kg de pão, uma creche com 20 pessoas e uma casa de acolhida com 120. A sugestão é de 20 kg e 120 kg.
- [ ] O ajuste da coordenação vale na divisão fechada. **Verificar:** Na tela, mudar uma sugestão de 20 kg para 30 kg e fechar. A divisão fechada mostra 30 kg para essa entidade.
- [ ] Uma divisão fechada não muda. **Verificar:** Teste automático que tenta ajustar uma divisão fechada e confere a recusa e as quantidades iguais.
- [ ] Entidade com cadastro vencido fica fora da sugestão. **Verificar:** Teste automático com uma entidade em dia e outra vencida. Só a primeira recebe quilos.
- [ ] Um voluntário não ajusta nem fecha a divisão. **Verificar:** Teste automático que chama as duas rotas com perfil de voluntário e confere a recusa.

## Requisitos

### RF-09

Quando a distribuição for preparada, o sistema deve sugerir a divisão dos alimentos proporcional ao número de pessoas atendidas por entidade.

**Critérios de aceite**

- Dados 140 kg de pão, única categoria disponível, para dividir entre uma creche com 20 pessoas e uma casa de acolhida com 120, quando a sugestão é gerada, então ela indica 20 kg para a creche e 120 kg para a casa de acolhida.

### RF-10

Enquanto a divisão não estiver fechada, o sistema deve permitir que Heloísa ajuste as quantidades sugeridas.

**Critérios de aceite**

- Dada uma sugestão de 20 kg para uma entidade, quando Heloísa muda para 30 kg e fecha a divisão, então a divisão fechada mostra 30 kg para essa entidade.

## Notas para o agente

- A ADR 0005 está como proposta e depende da PA-19. A sugestão usa o saldo definido por ela.
- PA-02 em aberto: qualquer conta com perfil de coordenação pode ajustar.
- PA-11 em aberto: supõe-se que a entidade vencida fica fora até renovar.
- PA-16 em aberto: supõe-se que a proporção vale para cada categoria.
- A arquitetura não diz como arredondar os quilos. Confirmar antes da T-38, e testar que a soma não passa do saldo.

_Gerado pelo Lintel de roadmap.yaml._
