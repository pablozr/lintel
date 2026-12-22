# Fase 1: Marcação pelo link, do celular ao banco

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-construir-uma-aplicacao-web-unica-com-paginas-montadas-no.md), [0002](../adr/0002-impedir-horarios-sobrepostos-com-uma-restricao-de-exclusao.md), [0004](../adr/0004-identificar-o-paciente-por-um-link-pessoal.md), [0008](../adr/0008-hospedar-a-aplicacao-e-o-banco-no-amazon-lightsail-em-sao.md)

## Objetivo

Um paciente de exemplo abre o link pessoal no celular, vê os horários livres do fisioterapeuta dele e marca uma sessão, com a aplicação já publicada no Lightsail.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-01.** Criar o PostgreSQL gerenciado no Lightsail, em São Paulo, e rodar nele "CREATE EXTENSION btree_gist;", registrando o resultado.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar as tabelas de fisioterapeutas, pacientes e ocupações, com a restrição de exclusão por fisioterapeuta e período e o índice único que limita o paciente a uma sessão por dia. As duas travas ignoram ocupações canceladas. (depois de T-01)
- [ ] **T-08.** Publicar a aplicação num contêiner do Lightsail, com HTTPS, ligada ao banco gerenciado. (depois de T-01)

### Onda 3 (em paralelo)

- [ ] **T-03.** Criar dados de exemplo com quatro fisioterapeutas e pacientes já ligados a um deles. (depois de T-02)
- [ ] **T-04.** Criar o link pessoal com código aleatório de pelo menos 128 bits, gerado por um comando, que troca o código por um cookie de sessão e leva a um endereço sem o código. (depois de T-02)
- [ ] **T-05.** Calcular os horários livres de um fisioterapeuta em blocos de 60 minutos, de segunda a sexta das 7h às 19h e sábado das 8h às 12h, sem horários passados ou ocupados. (depois de T-02)

### Onda 4

- [ ] **T-06.** Montar a tela do link com o primeiro nome do paciente, as sessões dele e os horários livres do fisioterapeuta definido para ele. (depois de T-04, T-05)

### Onda 5

- [ ] **T-07.** Gravar a sessão quando o paciente confirma no botão e avisar quando o horário foi ocupado ou quando ele já tem sessão no dia. (depois de T-06)

## Fica fora

- Telas da equipe, cadastro de pacientes e exigência de avaliação, que são a fase 2. Aqui os pacientes são de exemplo.
- A sessão aparecer na agenda do fisioterapeuta (parte do RF-04), que é a fase 2.
- Cancelar pelo link (parte da RNF-01 e da RNF-03) e limite de faltas, que são a fase 3.
- Conferência da guia do convênio, que é a fase 5.

## Entregáveis

- Endereço no Lightsail em que um paciente de exemplo marca uma sessão pelo celular.
- Resultado do teste da extensão btree_gist.

## Pronto quando

- [ ] O banco do Lightsail aceita a extensão e recusa dois períodos sobrepostos do mesmo fisioterapeuta. **Verificar:** Rodar as migrações nesse banco e inserir duas ocupações sobrepostas. A segunda dá erro. Com a primeira cancelada, a segunda entra.
- [ ] Dois pacientes que confirmam o mesmo horário juntos resultam em uma sessão só, e o outro é avisado. **Verificar:** Teste automático com dois pedidos simultâneos, que confere uma sessão gravada e a mensagem de horário ocupado na outra resposta.
- [ ] O paciente não marca duas sessões no mesmo dia. **Verificar:** Teste automático que marca terça-feira às 09:00 e tenta outra na mesma terça-feira. A segunda é recusada.
- [ ] Só aparecem horários do fisioterapeuta do paciente, dentro do funcionamento da clínica. **Verificar:** Teste automático com um paciente de Bruno. Num dia útil vazio, o primeiro início é 07:00 e o último é 18:00. No sábado, 08:00 e 11:00. No domingo, nenhum. Não há horário de Carla.
- [ ] Quem não tem um link válido não vê nem altera sessão. **Verificar:** Teste automático que chama a tela e a marcação sem cookie e com um código inventado. Nenhuma resposta traz dados de paciente.
- [ ] O paciente marca pelo celular sem instalar nada e sem dar zoom. **Verificar:** Abrir o endereço publicado com 360 px de largura e marcar uma sessão. A página não rola para os lados, e nenhum texto calculado pelo navegador tem menos de 18 px.

## Requisitos

### RF-01

Quando o paciente abrir o link de agendamento, o sistema deve mostrar a tela de marcação no navegador do celular, sem pedir a instalação de aplicativo.

**Critérios de aceite**

- Dado um celular sem nenhum aplicativo da clínica, quando o paciente abre o link, então a tela de marcação aparece no navegador.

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

- A ADR 0004 está como proposta. Se a clínica escolher outra forma de identificação (PA-10), as tarefas T-04 e T-06 mudam.
- A linguagem da aplicação está em aberto na ADR 0001 e precisa ser escolhida antes do primeiro código.
- Comece pela T-01. Se a extensão falhar, pare e avise, porque o plano B da ADR 0008 é o Fly.io e pede uma ADR nova.
- A PA-14 ainda precisa confirmar os 360 px e os 18 px.
- As ADRs não dizem quanto tempo valem o link e o cookie, nem com quanta antecedência o paciente pode marcar. Pergunte antes de fixar esses valores.
- Nenhum documento informa o fuso horário da clínica. Confirme e deixe num único lugar da configuração, porque o dia da sessão e a regra de 24 horas dependem dele.
- Peça já o número dedicado do WhatsApp e a aprovação do texto do lembrete. Os dois dependem de terceiros e são necessários na fase 4.

_Gerado pelo Lintel de roadmap.yaml._
