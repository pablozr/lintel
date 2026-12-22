# Fase 1: Paciente marca uma sessão pelo link

Estado: próxima  
Depende de: nada  
ADRs: [0001](../adr/0001-construir-uma-aplicacao-so-com-paginas-montadas-no-servidor.md), [0002](../adr/0002-garantir-um-so-ocupante-por-horario-com-indice-unico-no.md), [0003](../adr/0003-conferir-saldo-da-guia-e-faltas-na-mesma-transacao-da.md), [0006](../adr/0006-identificar-o-paciente-por-um-link-pessoal.md), [0007](../adr/0007-dar-a-cada-pessoa-da-equipe-uma-conta-individual-com-papel.md)

## Objetivo

A recepção registra a avaliação e gera o link. O paciente abre o link, marca um horário do fisioterapeuta dele, e a sessão aparece na agenda da recepção.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-01.** Criar a aplicação e as tabelas de fisioterapeutas, pacientes e agenda no PostgreSQL, com os dois índices únicos parciais da ADR 0002.

### Onda 2 (em paralelo)

- [ ] **T-02.** Criar a entrada da equipe com e-mail, senha em hash Argon2id e papel conferido no servidor, com contas de exemplo para a recepção e os quatro fisioterapeutas. (depois de T-01)
- [ ] **T-07.** Calcular os horários livres de um fisioterapeuta, só em horas cheias futuras dentro do funcionamento da clínica. (depois de T-01)
- [ ] **T-08.** Criar a transação de marcação, que trava a linha do paciente, confere a avaliação, grava a sessão e trata a recusa dos índices únicos. (depois de T-01)

### Onda 3 (em paralelo)

- [ ] **T-03.** Criar as telas em que a recepção cadastra o paciente e marca a avaliação num horário livre. (depois de T-02)
- [ ] **T-10.** Montar a agenda do dia da recepção, com os quatro fisioterapeutas lado a lado. (depois de T-02)

### Onda 4

- [ ] **T-04.** Criar a ação da recepção que registra a avaliação feita e grava o fisioterapeuta definido para o paciente. (depois de T-03)

### Onda 5

- [ ] **T-05.** Gerar o link pessoal com código aleatório de 128 bits, mostrá-lo à recepção uma única vez para copiar e permitir anulá-lo e gerar outro. (depois de T-04)

### Onda 6

- [ ] **T-06.** Tratar a abertura do link, trocando o código por um cookie de sessão, tirando-o do endereço e recusando código inválido ou anulado. (depois de T-05)

### Onda 7

- [ ] **T-09.** Montar as telas do link, em que o paciente vê as sessões dele e os horários livres, escolhe um e confirma, com aviso quando o horário acabou de ser ocupado. (depois de T-06, T-07, T-08)

## Fica fora

- Publicação na internet e envio do link pelo WhatsApp, que são a fase 2.
- Cancelamento, faltas e marcação de sessão pela recepção, que são a fase 3.
- Guia de convênio e saldo, que são a fase 5.
- Bloqueio de horários, que é a fase 6.

## Entregáveis

- A aplicação rodando numa máquina de desenvolvimento, com dados de exemplo.
- As telas da recepção e do link ligadas ao mesmo banco.

## Pronto quando

- [ ] O paciente marca uma sessão pelo link e ela aparece na agenda da recepção. **Verificar:** Passo a passo na tela: entrar como recepção, cadastrar um paciente, marcar e registrar a avaliação com Bruno, copiar o link, abri-lo em outro navegador, marcar um horário e recarregar a agenda. A sessão aparece na coluna de Bruno.
- [ ] Dois pacientes que confirmam o mesmo horário ao mesmo tempo não ficam os dois com ele. **Verificar:** Teste automático que dispara duas marcações simultâneas e espera uma sessão gravada e um aviso de horário ocupado.
- [ ] O sistema recusa a segunda sessão do paciente no mesmo dia e a sessão de paciente sem avaliação registrada. **Verificar:** Teste automático que chama a marcação do link nos dois casos e confere que nada foi gravado. No caso sem avaliação, a mensagem orienta a procurar a recepção.
- [ ] O link só oferece horários do fisioterapeuta do paciente, dentro do funcionamento da clínica. **Verificar:** Teste automático que espera de 7h a 18h na segunda-feira, de 8h a 11h no sábado, nada no domingo e nenhum horário de Carla para paciente de Bruno.
- [ ] Quem não é identificado não vê nem altera sessão. **Verificar:** Teste automático que acessa as telas e a marcação sem cookie, com código inventado e com código anulado, e espera recusa em todos.
- [ ] Um fisioterapeuta não executa ação da recepção. **Verificar:** Teste automático que envia o cadastro de paciente com a conta de um fisioterapeuta e espera recusa do servidor.
- [ ] As telas do link cabem em 360 px e não têm texto menor que 18 px. **Verificar:** Teste em navegador com 360 px de largura que marca uma sessão, confere que não há rolagem lateral e mede o tamanho dos textos.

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

### RF-13

O sistema deve mostrar à recepção a agenda dos quatro fisioterapeutas no mesmo dia, em uma única tela.

**Critérios de aceite**

- Dado um dia escolhido, quando a recepção abre a agenda, então vê os horários dos quatro fisioterapeutas sem trocar de tela.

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

- A arquitetura não escolheu linguagem nem framework. Confirme a escolha com o responsável antes da T-01. O processo precisa poder ficar sempre ligado.
- A ADR 0006 está como proposta. A PA-10 pergunta como o paciente se identifica. Confirme antes da T-05, porque outra resposta muda a T-05 e a T-06.
- A PA-14 pergunta se 360 px e 18 px atendem. Deixe o tamanho da letra num lugar só, para mudar fácil.
- A PA-11 pergunta se a recepção marca as avaliações no sistema. A suposição é que sim, e que cada uma ocupa uma hora.
- A duração do cookie do paciente e até quantos dias à frente ele pode marcar não foram definidos. Pergunte antes de fixar.
- A avaliação não entra no índice de uma sessão por dia, que vale só para sessões.
- A linha da agenda já nasce com a situação ativa ou cancelada, que a fase 3 usa.
- A transação de marcação recebe o limite de faltas na fase 3 e o saldo da guia na fase 5. Deixe as conferências num lugar só.

_Gerado pelo Lintel de roadmap.yaml._
