# Fase 5: Divisão proporcional entre as entidades

Estado: não iniciada  
Depende de: 4  
ADRs: [0003](../adr/0003-manter-um-servidor-node-js-e-um-postgresql-para-todo-o.md), [0005](../adr/0005-registrar-a-retirada-com-internet-e-conferir-as-regras-no.md), [0007](../adr/0007-manter-login-proprio-com-sessao-no-postgresql.md)

## Objetivo

A coordenação recebe uma sugestão de divisão pelo número de pessoas atendidas, ajusta as quantidades e fecha.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-29.** Criar as tabelas de divisão, com estado aberta ou fechada e os quilos por entidade e categoria.
- [ ] **T-30.** Calcular a sugestão de cada categoria a partir do saldo e do número de pessoas atendidas, sem as entidades com cadastro vencido.

### Onda 2

- [ ] **T-31.** Criar as rotas que geram, ajustam e fecham a divisão, só para o papel de coordenação e sem ajuste depois de fechada. (depois de T-29, T-30)

### Onda 3

- [ ] **T-32.** Criar no painel a tela de divisão, com a sugestão, o ajuste por entidade, a soma comparada ao saldo e o botão de fechar. (depois de T-31)

## Fica fora

- Preencher a retirada a partir da divisão fechada, que nenhum requisito pede.
- Reabrir uma divisão fechada, que nenhum requisito pede.
- Mostrar a divisão ou o estoque às entidades, em aberto (PA-03).

## Entregáveis

- A tela de divisão no painel, da sugestão ao fechamento.

## Pronto quando

- [ ] Com 140 kg de pão, uma creche de 20 pessoas e uma casa de acolhida de 120, a sugestão indica 20 kg e 120 kg. **Verificar:** Teste automático do cálculo com esses valores.
- [ ] Uma sugestão de 20 kg mudada para 30 kg aparece com 30 kg na divisão fechada. **Verificar:** Passo a passo no painel. Gerar a sugestão, mudar o valor, fechar, recarregar e conferir 30 kg.
- [ ] Uma divisão fechada não aceita ajuste. **Verificar:** Teste automático que tenta mudar uma quantidade depois do fechamento e recebe recusa.
- [ ] Entidade com cadastro vencido não entra na sugestão e volta a entrar depois de renovar. **Verificar:** Teste automático que gera a sugestão antes e depois da renovação.
- [ ] Uma conta de voluntário não ajusta a divisão. **Verificar:** Teste automático que chama a rota de ajuste com o papel voluntário e recebe recusa.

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

- A divisão por categoria é suposição da arquitetura (PA-16). Confirme antes de começar.
- Está em aberto quem ajusta nas férias da Heloísa (PA-02). Por enquanto, qualquer conta de coordenação ajusta.
- A ADR 0005 está como proposta. A exclusão da entidade vencida é suposição (PA-11).
- O arredondamento dos quilos não foi decidido. Pergunte antes de programar, porque a soma das partes não pode passar do saldo.
- Não foi decidido o que a tela faz se o ajuste passar do saldo.
- Fechar a divisão não dá baixa no estoque. A baixa acontece só na retirada.

_Gerado pelo Lintel de roadmap.yaml._
