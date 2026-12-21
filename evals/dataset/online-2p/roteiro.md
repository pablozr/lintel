# online-2p: agendamento da Clínica Movimento

Reunião pelo Teams, 2 pessoas, de 10 a 15 min. É o caso mais comum: testa a separação por trilhas.

- **Rafael** (você, no microfone): quem vai fazer o sistema.
- **Marina** (pelo Teams, trilha do sistema): dona da Clínica Movimento, de fisioterapia.

## Como encenar

- Grave **com fone**, no modo online do Lintel.
- Não leia como texto. Leia a cena uma vez, depois fale do seu jeito, olhando o roteiro só para não pular nada.
- As falas em **negrito** carregam um item do gabarito (`checklist.yaml`, campo `fala`). Elas precisam ser ditas, com estas ou outras palavras, mas com o mesmo conteúdo. O resto pode mudar à vontade.
- Não acrescente fatos novos: prazo, preço, outro sistema. Um fato que não está no roteiro e aparece na ata conta como invenção do agente, mas foi você que disse.
- Depois de gravar, siga o `evals/dataset/README.md` para corrigir a transcrição e preencher a `fonte` de cada item.

## Roteiro

F01 · Rafael: Oi, Marina, tudo bem? Tá me ouvindo bem?

F02 · Marina: Oi, Rafael! Tô sim, tudo certo. Desculpa o atraso, a recepção tava cheia hoje.

**F03 · Rafael: Imagina. Então, a ideia hoje é eu entender como funciona o agendamento aí na Clínica Movimento, pra gente desenhar o sistema. Me conta como é hoje.**

**F04 · Marina: Hoje é tudo pelo WhatsApp e pelo telefone. A recepcionista, a Joana, fica o dia inteiro respondendo mensagem. Eu calculei e ela perde umas duas horas por dia só marcando e remarcando horário.**

F05 · Rafael: Duas horas por dia, nossa. E quantos fisioterapeutas vocês têm?

F06 · Marina: Somos quatro. Eu e mais três. Cada um tem a sua agenda.

F07 · Rafael: E a clínica funciona em que horário?

**F08 · Marina: De segunda a sexta, das sete da manhã às sete da noite. E sábado de manhã, das oito ao meio-dia.**

F09 · Rafael: E cada sessão dura quanto?

**F10 · Marina: Cinquenta minutos. Aí sobram dez pra arrumar a sala, trocar o lençol, essas coisas.**

F11 · Rafael: Tá. E o que você imagina? Você pensou em algum formato?

F12 · Marina: Olha, eu pensei num aplicativo, sabe? Desses que a pessoa baixa na loja do celular.

F13 · Rafael: Dá pra fazer, mas deixa eu te perguntar uma coisa. Seus pacientes, eles iam baixar um aplicativo só pra marcar fisioterapia?

F14 · Marina: Hum... É, boa pergunta. A maioria é senhora de mais idade, de sessenta, setenta anos. Elas mal usam o WhatsApp direito.

F15 · Rafael: Então o que eu sugiro é um link. A pessoa clica no link, abre no navegador do celular e marca. Sem instalar nada.

**F16 · Marina: É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link.**

**F17 · Marina: Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor.**

F18 · Rafael: Pode deixar. E como seria: o paciente entra no link e escolhe o quê?

F19 · Marina: Ele escolhe o fisioterapeuta e o horário. Simples.

F20 · Rafael: Qualquer fisioterapeuta?

F21 · Marina: Isso, qualquer um que tiver horário livre.

F22 · Rafael: Tá. E a primeira consulta, a avaliação, também vai pelo link?

**F23 · Marina: Não, não. A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões.**

F24 · Rafael: Entendi. E nas sessões...

F25 · Marina: _(interrompendo)_ Espera, espera. Volta um pouco. Isso que eu falei do paciente escolher o fisioterapeuta. Não pode ser assim, não.

F26 · Rafael: Por quê?

F27 · Marina: Porque cada fisioterapeuta tem a sua especialidade. A Carla é de pilates, o Bruno é de ortopedia. Se a pessoa com problema no joelho escolher a Carla só porque tinha horário, dá problema.

**F28 · Marina: Então, corrigindo: quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta.**

F29 · Rafael: Perfeito, anotei. O paciente fica preso ao fisioterapeuta que a recepção definiu.

F30 · Marina: Isso.

F31 · Rafael: E dá pra marcar mais de uma sessão no mesmo dia?

**F32 · Marina: Não. Uma sessão por dia por paciente, no máximo. Fisioterapia não adianta fazer duas seguidas.**

F33 · Rafael: Tá. Agora, cancelamento. Como funciona hoje?

**F34 · Marina: Hoje a gente pede pra avisar com vinte e quatro horas de antecedência. Se cancelar antes disso, tudo bem, não cobra nada. Se cancelar com menos de vinte e quatro horas, ou não vier, conta como falta.**

F35 · Rafael: E a falta, ela é cobrada?

F36 · Marina: No particular, é. No convênio, conta como sessão usada. Mas isso a recepção resolve, não precisa ficar no sistema agora.

**F37 · Rafael: E quando o paciente cancela pelo link, o horário volta a ficar livre pra outra pessoa, né?**

F38 · Marina: Isso, isso é importante. Hoje a gente perde horário porque a pessoa cancela e a Joana esquece de liberar.

F39 · Rafael: E se a pessoa falta muito? Vocês bloqueiam?

F40 · Marina: Ai, isso é um problema. Tem paciente que falta toda semana. Eu queria que depois de umas... sei lá, três faltas? Quatro? Ela não pudesse mais marcar pelo link, só pela recepção.

F41 · Rafael: Três ou quatro?

**F42 · Marina: Deixa eu pensar nisso com a Joana, ela sabe melhor quem falta. Depois te falo.**

F43 · Rafael: Combinado. Lembrete: vocês mandam lembrete hoje?

**F44 · Marina: A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo.**

F45 · Rafael: Dá pra fazer. Agora, convênio. Como funciona?

**F46 · Marina: O convênio autoriza um número de sessões, vem na guia. Por exemplo, dez sessões. O paciente de convênio só pode marcar se ainda tiver sessão autorizada. E eu queria que o sistema mostrasse quantas sessões ainda faltam.**

F47 · Rafael: E a guia, como entra no sistema? Vocês querem integrar com o sistema do convênio?

**F48 · Marina: Não, não, isso nem pensar, cada convênio é um sistema diferente. A recepção digita a guia, como já faz hoje.**

F49 · Rafael: E se a guia vencer e o paciente quiser continuar? Ele pode marcar como particular?

F50 · Marina: Hum. Boa pergunta. Às vezes sim, às vezes a pessoa prefere esperar a nova guia. Não sei te dizer agora.

F51 · Rafael: Fica em aberto então. Outra coisa: o fisioterapeuta tira férias, vai pra curso. Como bloqueia a agenda?

**F52 · Marina: O próprio fisioterapeuta tem que poder bloquear os horários dele. Férias, curso, médico, o que for.**

F53 · Rafael: E ele pode mexer em mais coisa na agenda? Remarcar paciente, por exemplo? Ou isso é só a recepção?

F54 · Marina: Ah, aí não sei. A Carla vive remarcando paciente dela, e às vezes dá confusão com a Joana. Preciso conversar com eles.

**F55 · Marina: Ah, e a Joana precisa ver a agenda dos quatro no mesmo dia, numa tela só. Hoje ela tem quatro cadernos abertos.**

F56 · Rafael: Quatro cadernos! Tá, isso é fácil. E pagamento? Você quer que o paciente pague pelo link?

**F57 · Marina: Pensei nisso, mas não. O pagamento continua na recepção, no cartão ou no Pix, como é hoje. Não quero mexer nisso agora.**

F58 · Rafael: Tá. E prontuário, ficha do paciente?

F59 · Marina: Prontuário a gente já tem outro sistema, não precisa.

F60 · Rafael: Ótimo. Então deixa eu resumir: link no celular, paciente só escolhe horário do fisioterapeuta dele, avaliação fica com a recepção, cancelamento com vinte e quatro horas, lembrete no WhatsApp, controle das sessões do convênio e o fisioterapeuta bloqueia a própria agenda.

F61 · Marina: Isso. É isso.

F62 · Rafael: Pra eu fechar as regras do convênio, você me manda a lista dos convênios que vocês atendem e como funciona cada um?

**F63 · Marina: Mando. Até sexta te mando a lista dos convênios e as regras de cada um.**

**F64 · Rafael: E eu te mando um protótipo das telas na semana que vem, pra você ver se é isso.**

F65 · Marina: Perfeito. Obrigada, Rafael!

F66 · Rafael: Eu que agradeço. Até mais!
