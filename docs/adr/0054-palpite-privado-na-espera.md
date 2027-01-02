# 0054. O palpite de quem decide é privado e vem antes da arquitetura

Estado: aceita
Data: 2027-01-01
Atualizada: 2027-01-02, por decisão do dono: a IA liga cada pergunta à decisão que a responde e recebe só as perguntas, nunca o palpite.

Complementa as ADRs 0005, 0017, 0033, 0052 e 0053.

## Contexto
Quem vê primeiro a proposta da IA tende a partir dela. A ADR-0052 já adia a escolha do arquiteto na tela da decisão, mas a pessoa ainda não registra o que pensava. Enquanto a arquitetura é gerada há uma espera de minutos sem uso. Os estudos de "decidir antes de ver a IA" mostram menos dependência dela, mas também custo de tempo, e nenhum foi feito com arquitetura de software. Perguntar na espera é sugestão de autores, não resultado medido.

Um teste prévio comparou 15 perguntas, escritas só com os requisitos de 5 projetos sintéticos, com 15 arquiteturas já geradas: 12 perguntas (80%) correspondiam a uma decisão na maioria das execuções. As perguntas não vieram da chamada real, e uma só leitura julgou a correspondência.

## Decisão
- Na primeira geração da arquitetura, um cartão mostra até 3 perguntas, uma por vez, com 2 ou 3 opções, "Não sei" e "Pular". Ele não bloqueia, não toma o foco, não conta quantas faltam e some quando a geração acaba. O que foi pulado não volta na mesma geração.
- As perguntas vêm de uma chamada `ask` (ADR-0053) só com os requisitos aprovados, no provedor e modelo da própria geração. O pedido desiste em 45 s. Se falhar, demorar ou vier inválido, o cartão não aparece, e a mesma geração não tenta de novo.
- O código filtra as perguntas antes de mostrar, primeiro pela forma: a pergunta é uma frase só, que começa perguntando e não tem pontuação no meio; a opção é um nome de até 6 palavras, sem pontuação nem explicação. Depois caem as de sim ou não, as que comparam, elogiam ou criticam, e as que citam uma opção e não a outra. As opções vão em ordem alfabética, como na ADR-0052.
- O filtro **reduz** as perguntas que induzem, não garante que nenhuma passe. Na dúvida ele descarta: perder uma pergunta boa custa pouco, e mostrar uma que induz custa caro. As 15 perguntas do teste prévio passam.
- **Vem desligado.** A chamada gasta da assinatura sem um clique, e por isso a pessoa liga nas Configurações, onde o custo das duas chamadas está escrito. Valem também o consentimento por provedor (ADR-0017) e a ocultação de dados (ADR-0033). O aviso de consentimento não muda: o texto é o mesmo que o arquiteto já recebe, no mesmo provedor.
- As respostas ficam só no SQLite do app. Não vão para o repositório, commit, evento, log, servidor MCP nem pedido à IA. É uma exceção consciente à ADR-0005: o palpite é uma nota pessoal, não uma decisão do projeto.
- "Não perguntar neste projeto" vale como a opção desligada só ali: não há pergunta nem ligação nova, mesmo se a pessoa já respondeu. As ligações já feitas continuam à vista. Ligar a opção de novo desfaz. "Apagar palpites" limpa os de todos os projetos, com as ligações, inclusive as sobras no arquivo do banco. Se outro programa estiver lendo o banco, o app tenta por pouco mais de um segundo e, sem conseguir, diz que uma cópia pode ter ficado no disco.

- Ao abrir a decisão que corresponde, na etapa Arquitetura, aparece a linha "Seu palpite: X", com a pergunta que a pessoa respondeu, entre as opções e a escolha do arquiteto: é a ordem em que as coisas aconteceram, e a escolha continua vindo depois. A linha não diz quem acertou, não pontua, não tem cor e não pede nada. A pergunta fica à vista porque a ligação pode errar, e assim a pessoa percebe.
- Quem diz qual decisão responde a cada pergunta é a IA, numa segunda chamada `ask` (ADR-0053), quando a última execução da etapa termina, no provedor e modelo dela.
  - **Sai da máquina:** o texto de todas as perguntas mostradas naquela geração e, de cada decisão, o ID, o título e a pergunta que ela responde. A ocultação de dados vale aqui também.
  - **Não sai:** a resposta, "Não sei", "Pular", as opções e quais perguntas foram respondidas. O pedido é igual byte a byte, qualquer que seja a resposta.
  - Um sinal indireto sobra: a chamada só existe se a pessoa respondeu ao menos uma pergunta. Ela nunca diz o que foi respondido; só quando a geração teve uma pergunta dá para deduzir que foi aquela. Se o projeto teve perguntas em mais de uma geração, vão as da primeira com resposta, e isso diz que as anteriores ficaram sem.
  - As perguntas vão todas ou não há chamada. O app guarda quantas mostrou e só liga a rodada que ainda tem esse número. As gravadas pela v0.2.3 não têm a conta, porque ali "Pular" apagava as perguntas sem resposta, e a falta delas contaria ao provedor o que foi pulado: ficam guardadas, mas nunca são ligadas.
- Sem nenhuma resposta, com a opção desligada, com o projeto silenciado ou sem consentimento, não há chamada. Há no máximo uma por mudança das decisões (ID, título e pergunta), e voltar a uma versão anterior também é mudança. Uma execução que não mexe nelas não gasta outra, e uma falha não é repetida.
- A resposta da IA é dado não confiável. O código só aceita pergunta conhecida, citada uma vez, e decisão que existe uma vez só no arquivo. Resposta inválida, grande demais, erro, 45 s sem resposta, ou duas respostas diferentes da pessoa na mesma decisão: a linha não aparece. A arquitetura não espera pela ligação.
- A ligação vale só para a versão das decisões que a gerou. Se alguém edita uma decisão à mão, a linha some até a próxima execução da etapa.
- Só a tela da Arquitetura lê o palpite, pelo `window.api`. Com a opção desligada, a leitura vem vazia; se falhar, a arquitetura aparece sem a linha.

## Alternativas consideradas
- Ligado de início: gastaria a assinatura sem a pessoa saber.
- Exigir a resposta antes de mostrar a arquitetura: os desenhos que obrigam a pensar são os mais mal avaliados, e pergunta obrigatória vira carimbo.
- Ligar pela comparação de palavras, sem IA: foi a primeira versão. Não mandava nada a mais, mas só reconhecia 5 de 54 perguntas escritas com outras palavras. Apertar contra erros a fazia sumir, e afrouxar a fazia errar.
- Mandar também as opções: a pergunta já bastou na medição, e o pedido fica menor. Mandar o palpite está fora: ele deixaria de ser privado.
- Pedir a ligação ao próprio arquiteto, na skill dele: gastaria uma chamada a menos, mas ele veria as perguntas antes de decidir.
- Pedir as perguntas ao arquiteto: mudaria a skill (ADR-0014), e quem decide escreveria a pergunta já sabendo a resposta.
- Guardar o palpite no repositório: outras pessoas e os agentes o leriam.

## Consequências
- O pedido da ligação leva ao provedor o ID, o título e a pergunta de cada decisão da arquitetura, além das perguntas mostradas. É texto que o mesmo provedor acabou de escrever, mas pode ter sido editado à mão depois.
- Duas respostas diferentes da pessoa na mesma decisão escondem a linha: o app não escolhe entre elas.
- Quem respondeu ao palpite na v0.2.3 não vê a linha naquele projeto.
- Um elogio ou uma crítica com palavra fora da lista do filtro ainda chega ao cartão, mesmo que seja evidente para quem lê.
- O filtro ainda recusa nomes legítimos que parecem elogio, como "Entrega rápida" e o regime tributário "Simples" sozinho. Aceitá-los deixaria passar "Nuvem rápida" e "simples".
- Medido em 2027-01-02 com o Claude, no modelo padrão do CLI, nas 9 arquiteturas sintéticas dos evals. Foram 9 chamadas, cada uma com todas as perguntas do projeto misturadas às armadilhas. As perguntas foram escritas à mão, e quem escreveu o código julgou o acerto:

  | Perguntas | Por palavras | Pela IA |
  |---|---|---|
  | Do teste prévio, ligadas | 4 de 27 | 19 de 27, 1 duvidosa |
  | 1ª amostra, mesmo assunto | 41 de 90 | 74 de 90, 1 duvidosa |
  | 2ª amostra, com outras palavras | 5 de 54 | 48 de 54 |
  | Outras perguntas da revisão | não comparado | 52 de 96 |
  | Armadilhas das duas amostras | 0 de 162 | 3 de 162, que a decisão responde |
  | Armadilhas da revisão | 1 de 111 | 13 de 111: 9 que a decisão responde e 4 duvidosas |

  De 209 ligações, 203 foram julgadas certas, 6 duvidosas e nenhuma claramente errada. Faltaram 7 em que havia decisão correspondente. Nas outras sem ligação, a arquitetura não tinha decisão clara para a pergunta. Mais 23 pares quase iguais ("com desconto" e "sem desconto") não geraram ligação.
- O cartão real manda até 3 perguntas por chamada, não cerca de 60. Três chamadas desse tamanho acertaram as 9 perguntas, 6 delas armadilhas, em menos de 5 s cada. É pouco para garantir o mesmo resultado no uso real, e o Codex e o OpenCode não foram medidos.
- **A IA pode errar a ligação**, e o app não tem como saber. A pergunta ao lado do palpite é o que deixa o erro visível.
- Se o app fecha durante a ligação, a linha só volta quando as decisões mudarem e a etapa rodar de novo.
- As duas chamadas disputam o mesmo limite de uso da geração.
- Não há como saber quantas pessoas pulam sem gente usando, e o app não envia uso a ninguém.
- O Codex e o OpenCode guardam a sessão das duas chamadas, sem o palpite, nas pastas deles, como na ADR-0053.
- O palpite não acompanha o projeto em outro computador.
