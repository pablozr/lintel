# 0054. O palpite de quem decide é privado e vem antes da arquitetura

Estado: proposta
Data: 2027-01-01

Complementa as ADRs 0005, 0017, 0033, 0052 e 0053.

## Contexto
Quem vê primeiro a proposta da IA tende a partir dela. A ADR-0052 já adia a escolha do arquiteto na tela da decisão, mas a pessoa ainda não registra o que pensava. Enquanto a arquitetura é gerada há uma espera de minutos sem uso. Os estudos de "decidir antes de ver a IA" mostram menos dependência dela, mas também custo de tempo, e nenhum foi feito com arquitetura de software. Perguntar na espera é sugestão de autores, não resultado medido.

Um teste prévio comparou 15 perguntas, escritas só com os requisitos de 5 projetos sintéticos, com 15 arquiteturas já geradas: 12 perguntas (80%) correspondiam a uma decisão na maioria das execuções. As perguntas não vieram da chamada real, e uma só leitura julgou a correspondência.

## Decisão
- Na primeira geração da arquitetura, um cartão mostra até 3 perguntas, uma por vez, com 2 ou 3 opções, "Não sei" e "Pular". Ele não bloqueia, não toma o foco, não conta quantas faltam e some quando a geração acaba. O que foi pulado não volta na mesma geração.
- As perguntas vêm de uma chamada `ask` (ADR-0053) só com os requisitos aprovados, no provedor e modelo da própria geração. O pedido desiste em 45 s. Se falhar, demorar ou vier inválido, o cartão não aparece, e a mesma geração não tenta de novo.
- O código filtra as perguntas antes de mostrar, primeiro pela forma: a pergunta é uma frase só, que começa perguntando e não tem pontuação no meio; a opção é um nome de até 6 palavras, sem pontuação nem explicação. Depois caem as de sim ou não, as que comparam, elogiam ou criticam, e as que citam uma opção e não a outra. As opções vão em ordem alfabética, como na ADR-0052.
- O filtro **reduz** as perguntas que induzem, não garante que nenhuma passe. Na dúvida ele descarta: perder uma pergunta boa custa pouco, e mostrar uma que induz custa caro. As 15 perguntas do teste prévio passam.
- **Vem desligado.** A chamada gasta da assinatura sem um clique, e por isso a pessoa liga nas Configurações, onde o custo está escrito. Valem também o consentimento por provedor (ADR-0017) e a ocultação de dados (ADR-0033). O aviso de consentimento não muda: o texto é o mesmo que o arquiteto já recebe, no mesmo provedor.
- As respostas ficam só no SQLite do app. Não vão para o repositório, commit, evento, log nem pedido a agente. É uma exceção consciente à ADR-0005: o palpite é uma nota pessoal, não uma decisão do projeto.
- "Não perguntar neste projeto" silencia o projeto, e ligar a opção de novo desfaz. "Apagar palpites" limpa os de todos os projetos, inclusive as sobras no arquivo do banco. Se outro programa estiver lendo o banco, o app tenta por pouco mais de um segundo e, sem conseguir, diz que uma cópia pode ter ficado no disco.

- Ao abrir a decisão que corresponde, na etapa Arquitetura, aparece a linha "Seu palpite: X", entre as opções e a escolha do arquiteto: é a ordem em que as coisas aconteceram, e a escolha continua vindo depois. A linha não diz quem acertou, não pontua, não tem cor e não pede nada.
- A correspondência é mecânica e local, sem IA: compara a pergunta respondida com a **pergunta da decisão**, pesando mais as palavras raras. As opções só ajudam a escolher entre decisões. Na dúvida, não mostra. Uma palavra própria da pergunta que falte na pergunta e no título da decisão impede a ligação: "o app do supervisor" não é "o app do vendedor". Também impedem:
  - uma negar e a outra não, ou perguntarem coisas diferentes ("onde ficam" e "por onde chegam");
  - a pergunta que toca menos de um terço do que a decisão pergunta;
  - as mesmas palavras em outra ordem ("a loja avisa o estoque" e "o estoque avisa a loja");
  - a pergunta que serve a duas decisões, ou duas respostas diferentes para a mesma decisão;
  - o ID repetido no arquivo e a arquitetura antiga, sem a pergunta da decisão (ADR-0052).
- Só a tela da Arquitetura lê o palpite, pelo `window.api`. Com a opção desligada, a leitura vem vazia; se falhar, a arquitetura aparece sem a linha.

## Alternativas consideradas
- Ligado de início: gastaria a assinatura sem a pessoa saber.
- Exigir a resposta antes de mostrar a arquitetura: os desenhos que obrigam a pensar são os mais mal avaliados, e pergunta obrigatória vira carimbo.
- Pedir as perguntas ao arquiteto: mudaria a skill (ADR-0014), e quem decide escreveria a pergunta já sabendo a resposta.
- Guardar o palpite no repositório: outras pessoas e os agentes o leriam.

## Consequências
- Um elogio ou uma crítica com palavra fora da lista do filtro ainda chega ao cartão, mesmo que seja evidente para quem lê.
- O filtro ainda recusa nomes legítimos que parecem elogio, como "Entrega rápida" e o regime tributário "Simples" sozinho. Aceitá-los deixaria passar "Nuvem rápida" e "simples".
- **A linha aparece pouco**, e o app não avisa. Sinônimos não são reconhecidos: se o arquiteto escreve a pergunta com outras palavras, ela não aparece. Foi a troca escolhida: menos ligações certas para quase não haver erradas.
- Medido em 9 arquiteturas sintéticas dos evals, cada pergunta contra cada arquitetura do mesmo projeto. A amostra é pequena, as perguntas foram escritas à mão, não pelo cartão, e quem escreveu julgou o acerto:

  | Perguntas | Antes da correção | Depois |
  |---|---|---|
  | Do teste prévio, ligadas | 6 de 27 | 4 de 27, nenhuma errada |
  | Armadilhas da revisão, ligadas | 12 de 111 | 1 de 111, duvidosa |
  | Novas, 1ª amostra: mesmo assunto | 47 de 90 | 41 de 90 |
  | Novas, 1ª amostra: armadilhas | 2 de 90 | 0 de 90 |
  | Novas, 2ª amostra: mesmo assunto | 17 de 54 | 5 de 54 |
  | Novas, 2ª amostra: armadilhas | 0 de 72 | 0 de 72 |

  A 1ª amostra ainda ligou 1 armadilha quando foi usada pela primeira vez, e o cálculo foi ajustado por causa dela. Só a 2ª, com as perguntas mais reescritas, não influenciou o cálculo. Parte das perguntas não tem decisão correspondente em toda arquitetura, então o total não é o número de acertos possíveis.
- A chamada extra disputa o mesmo limite de uso da geração.
- Não há como saber quantas pessoas pulam sem gente usando, e o app não envia uso a ninguém.
- As perguntas só saem para o provedor; as respostas não saem. O Codex e o OpenCode guardam a sessão da pergunta nas pastas deles, como na ADR-0053.
- O palpite não acompanha o projeto em outro computador.
