# Fase 1: O paciente marca uma sessão pelo link

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-montar-todas-as-telas-em-uma-unica-aplicacao-django.md), [0002](../adr/0002-impedir-no-postgresql-dois-usos-do-mesmo-horario.md), [0003](../adr/0003-calcular-saldo-da-guia-e-faltas-a-partir-das-sessoes.md), [0006](../adr/0006-identificar-o-paciente-por-um-link-pessoal-enviado-pelo.md), [0007](../adr/0007-dar-uma-conta-individual-a-cada-pessoa-da-equipe.md)

## Objetivo

A recepção registra a avaliação e gera o link. O paciente abre o link no celular e marca uma sessão com o seu fisioterapeuta.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-01.** Criar a aplicação Django 5.2 LTS ligada ao PostgreSQL, também nos testes, com os cadastros de fisioterapeuta e de paciente.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar a tabela de ocupação da agenda, com a extensão btree_gist, a exclusion constraint por fisioterapeuta e o índice único parcial de uma sessão ativa por paciente por dia. As duas restrições ignoram o que foi cancelado. (depois de T-01)
- [ ] **T-03.** Criar o login da equipe com usuário e senha, os papéis recepção e fisioterapeuta, que uma pessoa pode acumular, e o limite de tentativas. (depois de T-01)

### Onda 3 (em paralelo)

- [ ] **T-04.** Criar a tela em que a recepção cadastra o paciente, registra a avaliação e define o fisioterapeuta dele. (depois de T-03)
- [ ] **T-07.** Calcular os horários livres futuros de um fisioterapeuta, de hora em hora, dentro do horário da clínica. (depois de T-02)
- [ ] **T-08.** Criar a função única de marcação, que trava a linha do paciente, recusa quem não tem avaliação registrada e grava 60 minutos de ocupação. (depois de T-02)

### Onda 4

- [ ] **T-05.** Gerar o link pessoal ao registrar a avaliação, com código aleatório de 128 bits ou mais, gravar só o hash e mostrar o link uma vez para a recepção copiar. (depois de T-04)

### Onda 5

- [ ] **T-06.** Criar a página neutra do link, com o botão Entrar, que abre a sessão no navegador. Um código inválido não abre nada e orienta a procurar a recepção. (depois de T-05)

### Onda 6

- [ ] **T-09.** Montar as telas do link para ver os horários livres, confirmar um deles e ver as próprias sessões, com o aviso de horário ocupado. (depois de T-06, T-07, T-08)

## Fica fora

- O cancelamento e a agenda da equipe, em que a sessão marcada aparece por fisioterapeuta. São a fase 2, que completa RF-04 e RNF-01 a RNF-04.
- O envio do link pelo WhatsApp, o cancelamento do link e a hospedagem, que são a fase 3.
- O limite de faltas, que é a fase 5, e a guia do convênio, que é a fase 6.
- A marcação de avaliação pelo link, que não existe em nenhuma fase.

## Entregáveis

- O caminho da avaliação registrada até a sessão marcada, rodando numa máquina de desenvolvimento.
- Testes automáticos das restrições do banco e da função de marcação.

## Pronto quando

- [ ] De dois pacientes que confirmam o mesmo horário ao mesmo tempo, só um fica com a sessão, e o outro é avisado. **Verificar:** Teste automático com duas conexões simultâneas ao PostgreSQL. Há uma só sessão gravada, e a outra resposta traz o aviso de horário ocupado.
- [ ] O paciente de Bruno vê só horários de Bruno e não tem opção de trocar de fisioterapeuta. **Verificar:** Teste automático com horários livres de Bruno e de Carla, que confere a lista mostrada e recusa um pedido alterado com o horário de Carla.
- [ ] O paciente não consegue ter duas sessões ativas no mesmo dia. **Verificar:** Teste automático que marca na terça-feira às 9h e tenta marcar outra na mesma terça-feira. A segunda é recusada.
- [ ] A grade respeita o horário da clínica e os 60 minutos por sessão. **Verificar:** Teste automático que confere o último horário às 18h de segunda a sexta e às 11h no sábado, nenhum no domingo e, com sessão às 9h, o próximo livre às 10h.
- [ ] Quem não foi identificado não vê nem altera sessão, e quem não tem avaliação não marca. **Verificar:** Teste automático que acessa as telas sem entrar, usa um código inválido e chama a marcação para um paciente sem avaliação. Tudo é recusado, com orientação para procurar a recepção.
- [ ] O paciente marca pelo celular sem instalar nada, sem zoom e sem rolar para os lados. **Verificar:** No navegador com 360 px de largura, abrir o link, entrar e marcar uma sessão. Conferir nas ferramentas do navegador que nenhum texto tem menos de 18 px.

## Requisitos

### RF-01

Quando o paciente abrir o link de agendamento, o sistema deve mostrar a tela de marcação no navegador do celular, sem pedir a instalação de aplicativo.

**Critérios de aceite**

- Dado um celular sem nenhum aplicativo da clínica, quando o paciente abre o link, então a tela de marcação aparece no navegador.

### RF-02

Quando a recepção registrar a avaliação, o sistema deve gravar o fisioterapeuta que ela definiu para o paciente.

**Critérios de aceite**

- Dado um paciente em avaliação, quando a recepção escolhe Bruno e salva, então Bruno aparece como o fisioterapeuta desse paciente.

### RF-03

Quando o paciente for marcar uma sessão pelo link, o sistema deve mostrar só os horários livres do fisioterapeuta definido para ele.

**Critérios de aceite**

- Dado um paciente de Bruno, quando ele abre a marcação, então vê só horários livres de Bruno e nenhum horário de Carla.
- Dado um paciente com fisioterapeuta definido, quando ele usa o link, então não existe opção de trocar de fisioterapeuta.

### RF-04

Quando o paciente escolher um horário livre, o sistema deve marcar a sessão nesse horário.

**Critérios de aceite**

- Dado um horário livre, quando o paciente o escolhe, então a sessão aparece na agenda do fisioterapeuta e o horário deixa de ser oferecido a outros pacientes.
- Dados dois pacientes que escolhem o mesmo horário ao mesmo tempo, quando os dois confirmam, então só um fica com a sessão e o outro é avisado de que o horário foi ocupado.

### RF-14

Quando o paciente abrir o link, o sistema deve identificar quem ele é antes de mostrar ou alterar as sessões dele.

**Critérios de aceite**

- Dada uma pessoa não identificada, quando ela abre o link, então não vê nem altera sessão de nenhum paciente.

### RN-01

A avaliação é marcada só pela recepção, e o paciente só marca sessões pelo link depois dela.

**Critérios de aceite**

- Dado um paciente sem avaliação registrada, quando ele tenta marcar uma sessão pelo link, então o sistema recusa e orienta a procurar a recepção.
- O link não oferece a opção de marcar avaliação.

### RN-02

Cada paciente pode ter no máximo uma sessão por dia.

**Critérios de aceite**

- Dado um paciente com sessão marcada na terça-feira às 09:00, quando ele tenta marcar outra na mesma terça-feira, então o sistema recusa.

### RN-07

As sessões acontecem no horário da clínica, de segunda a sexta das 7h às 19h e sábado das 8h ao meio-dia.

**Critérios de aceite**

- O link não oferece horário no domingo, nem sessão que comece antes da abertura ou termine depois do fechamento.

### RN-08

Cada sessão dura 50 minutos e é seguida de 10 minutos para arrumar a sala.

**Critérios de aceite**

- Dada uma sessão marcada às 09:00, o próximo horário do mesmo fisioterapeuta começa às 10:00.

### RN-10

O pagamento é feito na recepção, no cartão ou no Pix, fora do sistema.

**Critérios de aceite**

- Nenhuma tela do link pede pagamento ou dados de cartão.

### RN-12

O prontuário do paciente fica no outro sistema que a clínica já usa.

**Critérios de aceite**

- Nenhuma tela do sistema tem campo de prontuário.

### RNF-01

As telas do link devem funcionar no celular.

**Critérios de aceite**

- No navegador de um celular, o paciente marca e cancela uma sessão do começo ao fim, sem precisar de computador.

### RNF-02

As telas do link devem usar letra grande.

**Critérios de aceite**

- Nenhum texto das telas do link é menor que o tamanho mínimo aprovado pela clínica na PA-14.

### RNF-03

As telas do link devem caber em celular com tela de 360 px de largura.

**Critérios de aceite**

- Em uma tela de 360 px de largura, o paciente marca e cancela uma sessão sem rolar para os lados e sem dar zoom.

### RNF-04

O texto das telas do link deve ter no mínimo 18 px.

**Critérios de aceite**

- Nenhum texto das telas do link tem menos de 18 px.

## Notas para o agente

- A ADR 0006 está como proposta. A PA-10 pergunta como o paciente se identifica. Se a resposta mudar, T-05 e T-06 mudam.
- A PA-14 pergunta se 360 px e 18 px atendem. Mostre as telas à clínica nesta fase. A resposta muda só os estilos.
- A função de marcação nasce como ponto único porque as fases 5 e 6 acrescentam nela as faltas e a guia.
- A tabela de ocupação já nasce com o tipo (sessão, avaliação ou bloqueio) e com a situação, que as fases 2, 4 e 7 usam.
- A conta na Meta, o segundo número e a aprovação dos modelos dependem de terceiros. Peça à clínica durante esta fase, para não travar a fase 3.

_Gerado pelo Lintel de roadmap.yaml._
