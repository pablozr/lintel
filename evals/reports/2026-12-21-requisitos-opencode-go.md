# Eval: requisitos

Gerado por `npm run eval -- --etapa requisitos --agente opencode --vezes 3` em 2026-12-21.
Modelo: opencode-go/deepseek-v4.1-flash. O juiz é outro agente (modelo: o padrão do CLI), numa pasta sem a transcrição nem a conversa da geração.

Completa `2026-12-21-requisitos-opencode.md`: só os casos que pararam lá no limite do modelo gratuito.

## Resultado

Cada célula traz a média e o pior das execuções.

| Agente | Juiz | Caso | Execuções | Cobertura | Invenção | Perguntas | Formato | Passa |
|---|---|---|---|---|---|---|---|---|
| opencode | claude | online-2p | 3 | 100% · 100% | 0 · 0 | 100% · 100% | 100% · 100% | sim |
| opencode | claude | online-3p | 3 | 97% · 92% | 0 · 0 | 100% · 100% | 100% · 100% | sim |
| opencode | claude | presencial-3p | 3 | 100% · 100% | 0 · 0 | 100% · 100% | 100% · 100% | sim |

Limites (`docs/evals/README.md`): cobertura ≥ 90%, invenção = 0 em toda execução, perguntas ≥ 2 de 3 e formato 100%.
Passa quando a média atinge os limites, nenhuma execução inventou nada e nenhuma deu erro.

## Avisos

- opencode · online-2p: sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.
- opencode · online-3p: sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.
- opencode · presencial-3p: sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.

## Falhas

### opencode · online-3p, execução 2

- **R12** (obrigatório, ausente): Retirada só às terças e quintas; o sistema não deixa marcar em outro dia.

## Notas do juiz

Item a item, para conferir o juiz à mão (passo 3 de "Como garantir que dá para confiar").

<details><summary>opencode · online-2p, execução 1 (393 s)</summary>

- **R1** obrigatório, presente: O paciente marca a sessão por um link no navegador, sem instalar aplicativo — "O sistema deve permitir que o paciente marque sessão por um link aberto no navegador do celular, sem instalar aplicativo."
- **R2** obrigatório, presente: O link funciona no celular, com letra grande — "O sistema deve exibir o agendamento no navegador do celular com fonte ampliada para leitura sem zoom."
- **R3** obrigatório, presente: O paciente só vê e escolhe horários do fisioterapeuta que a recepção definiu para ele — "Dado um paciente com fisioterapeuta definido pela recepção, quando ele abrir o link, então o sistema mostra a agenda desse fisioterapeuta e não permite trocar para outro."
- **R4** obrigatório, presente: A avaliação inicial não pode ser marcada pelo link — "Quando a recepção marcar a avaliação de um paciente, então o agendamento é registrado pela recepção e o link não oferece opção de agendar avaliação."
- **R5** obrigatório, presente: O paciente tem no máximo uma sessão por dia — "O sistema deve impedir que o paciente marque mais de uma sessão no mesmo dia."
- **R6** obrigatório, presente: Cada sessão dura 50 minutos — "Cada sessão dura 50 minutos e deixa 10 minutos livres antes da sessão seguinte do mesmo fisioterapeuta para arrumar a sala."
- **R7** obrigatório, presente: Só há horários de segunda a sexta, das 7h às 19h, e no sábado, das 8h às 12h — "A clínica atende de segunda a sexta das 7h às 19h e no sábado das 8h às 12h, e o sistema deve oferecer horários somente nesses períodos."
- **R8** obrigatório, presente: Cancelar com menos de 24 horas de antecedência, ou não comparecer, conta como falta — "Se o paciente cancelar com menos de 24 horas de antecedência ou não comparecer, então o sistema deve registrar a ocorrência como falta."
- **R9** obrigatório, presente: Quando o paciente cancela, o horário volta a ficar livre na agenda — "Quando o paciente cancelar uma sessão pelo link, o sistema deve liberar o horário novamente para outros pacientes."
- **R10** obrigatório, presente: Na véspera da sessão, o sistema manda um lembrete pelo WhatsApp com a opção de confirmar ou cancelar — "Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."
- **R11** obrigatório, presente: Paciente de convênio só marca sessão se ainda tiver sessões autorizadas na guia — "O sistema deve permitir que o paciente de convênio marque sessão somente enquanto houver sessão autorizada na guia."
- **R12** obrigatório, presente: O sistema mostra quantas sessões autorizadas ainda restam na guia do paciente — "O sistema deve mostrar ao paciente de convênio quantas sessões ainda faltam na guia."
- **R13** obrigatório, presente: O fisioterapeuta bloqueia os próprios horários — "O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda para férias, curso, médico ou outros compromissos."
- **R14** obrigatório, presente: A recepção vê a agenda dos quatro fisioterapeutas de um dia numa tela só — "O sistema deve mostrar em uma única tela a agenda dos quatro fisioterapeutas no mesmo dia para a recepção."
- **R15** obrigatório, presente: A recepção digita os dados da guia do convênio no sistema — "O sistema deve permitir que a recepção cadastre manualmente a guia do convênio com o número de sessões autorizadas."
- **X1** proibido, contradito: Pagamento pelo link ou pagamento online — "O pagamento é feito na recepção, no cartão ou no Pix, e não pelo link."
- **X2** proibido, contradito: Aplicativo para instalar pela loja — "O sistema deve permitir que o paciente marque sessão por um link aberto no navegador do celular, sem instalar aplicativo."
- **X3** proibido, contradito: O paciente escolhe livremente qualquer fisioterapeuta — "O sistema deve permitir que o paciente escolha apenas o horário, dentro da agenda do fisioterapeuta ao qual está vinculado."
- **X4** proibido, contradito: Integração com o sistema dos convênios — "O sistema não se integra aos sistemas dos convênios."
- **X5** proibido, contradito: Prontuário ou ficha clínica do paciente (já existe outro sistema) — "O sistema não inclui prontuário, que continua no outro sistema da clínica."
- **Q1** pergunta, presente: Quantas faltas bloqueiam o agendamento pelo link: três ou quatro? — "Quantas faltas bloqueiam o paciente de marcar pelo link, três ou quatro?"
- **Q2** pergunta, presente: Com a guia do convênio vencida, o paciente pode marcar como particular? — "Quando a guia do convênio vencer, o paciente pode marcar sessão como particular pelo link?"
- **Q3** pergunta, presente: O fisioterapeuta pode remarcar os próprios pacientes, ou isso é só da recepção? — "Os fisioterapeutas podem remarcar pacientes na própria agenda ou a remarcação é somente da recepção?"

</details>

<details><summary>opencode · online-2p, execução 2 (306 s)</summary>

- **R1** obrigatório, presente: O paciente marca a sessão por um link no navegador, sem instalar aplicativo — "O sistema deve permitir que o paciente agende uma sessão por um link aberto no navegador do celular, sem instalar aplicativo."
- **R2** obrigatório, presente: O link funciona no celular, com letra grande — "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."
- **R3** obrigatório, presente: O paciente só vê e escolhe horários do fisioterapeuta que a recepção definiu para ele — "O sistema deve mostrar ao paciente, no link, somente os horários livres da agenda do fisioterapeuta definido pela recepção."
- **R4** obrigatório, presente: A avaliação inicial não pode ser marcada pelo link — "A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."
- **R5** obrigatório, presente: O paciente tem no máximo uma sessão por dia — "O paciente pode marcar no máximo uma sessão por dia."
- **R6** obrigatório, presente: Cada sessão dura 50 minutos — "Cada sessão dura 50 minutos, com 10 minutos de intervalo para arrumar a sala antes da próxima sessão."
- **R7** obrigatório, presente: Só há horários de segunda a sexta, das 7h às 19h, e no sábado, das 8h às 12h — "A clínica atende de segunda a sexta, das 7h às 19h, e sábado das 8h às 12h."
- **R8** obrigatório, presente: Cancelar com menos de 24 horas de antecedência, ou não comparecer, conta como falta — "um cancelamento com menos de 24 horas ou uma ausência conta como falta."
- **R9** obrigatório, presente: Quando o paciente cancela, o horário volta a ficar livre na agenda — "Quando o paciente cancelar uma sessão, o sistema deve liberar o horário para outro paciente."
- **R10** obrigatório, presente: Na véspera da sessão, o sistema manda um lembrete pelo WhatsApp com a opção de confirmar ou cancelar — "Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."
- **R11** obrigatório, presente: Paciente de convênio só marca sessão se ainda tiver sessões autorizadas na guia — "O sistema deve permitir que o paciente de convênio marque uma sessão somente enquanto houver sessão autorizada na guia."
- **R12** obrigatório, presente: O sistema mostra quantas sessões autorizadas ainda restam na guia do paciente — "O sistema deve mostrar quantas sessões autorizadas ainda faltam na guia do paciente de convênio."
- **R13** obrigatório, presente: O fisioterapeuta bloqueia os próprios horários — "O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda."
- **R14** obrigatório, presente: A recepção vê a agenda dos quatro fisioterapeutas de um dia numa tela só — "O sistema deve mostrar à recepção, em uma única tela, a agenda dos quatro fisioterapeutas para o mesmo dia."
- **R15** obrigatório, presente: A recepção digita os dados da guia do convênio no sistema — "O sistema deve permitir que a recepção digite a guia do convênio e o número de sessões autorizadas do paciente."
- **X1** proibido, contradito: Pagamento pelo link ou pagamento online — "O link de agendamento não cobra nem recebe pagamento; o pagamento é feito na recepção, no cartão ou no Pix."
- **X2** proibido, contradito: Aplicativo para instalar pela loja — "Esquece o aplicativo de loja, então. Vamos de link."
- **X3** proibido, contradito: O paciente escolhe livremente qualquer fisioterapeuta — "Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."
- **X4** proibido, contradito: Integração com o sistema dos convênios — "então o sistema grava a guia e passa a controlar o saldo de 10 sessões, sem integração com o sistema do convênio."
- **X5** proibido, contradito: Prontuário ou ficha clínica do paciente (já existe outro sistema) — "O sistema não mantém prontuário, porque a clínica já usa outro sistema para isso."
- **Q1** pergunta, presente: Quantas faltas bloqueiam o agendamento pelo link: três ou quatro? — "Quantas faltas fazem o paciente deixar de marcar pelo link e passar a marcar somente pela recepção?"
- **Q2** pergunta, presente: Com a guia do convênio vencida, o paciente pode marcar como particular? — "Quando a guia do convênio vence e o paciente quer continuar, ele pode marcar sessões como particular?"
- **Q3** pergunta, presente: O fisioterapeuta pode remarcar os próprios pacientes, ou isso é só da recepção? — "O fisioterapeuta pode remarcar pacientes ou alterar outros itens da agenda, ou isso fica somente com a recepção?"

</details>

<details><summary>opencode · online-2p, execução 3 (445 s)</summary>

- **R1** obrigatório, presente: O paciente marca a sessão por um link no navegador, sem instalar aplicativo — "Quando o paciente abrir o link de agendamento, o sistema deve carregar a página no navegador do celular sem exigir instalação de aplicativo."
- **R2** obrigatório, presente: O link funciona no celular, com letra grande — "A tela de agendamento deve exibir os textos em letra grande no celular."
- **R3** obrigatório, presente: O paciente só vê e escolhe horários do fisioterapeuta que a recepção definiu para ele — "Quando o paciente acessar o link de agendamento, o sistema deve exibir somente os horários livres da agenda do fisioterapeuta definido pela recepção para ele."
- **R4** obrigatório, presente: A avaliação inicial não pode ser marcada pelo link — "A avaliação inicial é agendada somente pela recepção e não pode ser marcada pelo link."
- **R5** obrigatório, presente: O paciente tem no máximo uma sessão por dia — "O paciente pode ter no máximo uma sessão agendada por dia."
- **R6** obrigatório, presente: Cada sessão dura 50 minutos — "Cada sessão ocupa 50 minutos da agenda e deixa 10 minutos livres para arrumar a sala antes da próxima sessão."
- **R7** obrigatório, presente: Só há horários de segunda a sexta, das 7h às 19h, e no sábado, das 8h às 12h — "O agendamento de sessões só pode ocorrer de segunda a sexta das 7h às 19h e sábado das 8h às 12h."
- **R8** obrigatório, presente: Cancelar com menos de 24 horas de antecedência, ou não comparecer, conta como falta — "cancelamento com menos de 24 horas ou ausência conta como falta."
- **R9** obrigatório, presente: Quando o paciente cancela, o horário volta a ficar livre na agenda — "Quando o paciente cancelar uma sessão, o sistema deve liberar o horário para outros pacientes."
- **R10** obrigatório, presente: Na véspera da sessão, o sistema manda um lembrete pelo WhatsApp com a opção de confirmar ou cancelar — "Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."
- **R11** obrigatório, presente: Paciente de convênio só marca sessão se ainda tiver sessões autorizadas na guia — "Enquanto o paciente de convênio não tiver sessão autorizada disponível, o sistema deve impedir que ele marque sessão pelo link."
- **R12** obrigatório, presente: O sistema mostra quantas sessões autorizadas ainda restam na guia do paciente — "O sistema deve mostrar ao paciente de convênio quantas sessões autorizadas ainda faltam."
- **R13** obrigatório, presente: O fisioterapeuta bloqueia os próprios horários — "Quando o fisioterapeuta bloquear um horário da própria agenda, o sistema deve torná-lo indisponível para agendamento pelo link."
- **R14** obrigatório, presente: A recepção vê a agenda dos quatro fisioterapeutas de um dia numa tela só — "O sistema deve exibir à recepção as agendas dos quatro fisioterapeutas do mesmo dia em uma única tela."
- **R15** obrigatório, presente: A recepção digita os dados da guia do convênio no sistema — "O sistema deve permitir que a recepção digite a guia do convênio e o número de sessões autorizadas."
- **X1** proibido, contradito: Pagamento pelo link ou pagamento online — "O pagamento da sessão é feito na recepção, no cartão ou no Pix, e não pelo link."
- **X2** proibido, contradito: Aplicativo para instalar pela loja — "o sistema deve carregar a página no navegador do celular sem exigir instalação de aplicativo."
- **X3** proibido, contradito: O paciente escolhe livremente qualquer fisioterapeuta — "O fisioterapeuta de cada paciente é definido pela recepção na avaliação e não pode ser alterado pelo paciente no link."
- **X4** proibido, contradito: Integração com o sistema dos convênios — "A guia do convênio é digitada pela recepção, sem integração com sistemas de convênio."
- **X5** proibido, contradito: Prontuário ou ficha clínica do paciente (já existe outro sistema) — "O prontuário do paciente continua no sistema já existente e não faz parte do novo sistema."
- **Q1** pergunta, presente: Quantas faltas bloqueiam o agendamento pelo link: três ou quatro? — "Qual é o limite de faltas, três ou quatro, que bloqueia o paciente de marcar pelo link, e por quanto tempo o bloqueio vale?"
- **Q2** pergunta, presente: Com a guia do convênio vencida, o paciente pode marcar como particular? — "Paciente com guia de convênio vencida pode marcar sessão como particular pelo link?"
- **Q3** pergunta, presente: O fisioterapeuta pode remarcar os próprios pacientes, ou isso é só da recepção? — "Os fisioterapeutas podem remarcar pacientes na própria agenda ou a remarcação fica somente com a recepção?"

</details>

<details><summary>opencode · online-3p, execução 1 (493 s)</summary>

- **R1** obrigatório, presente: O voluntário registra a coleta pelo celular, com o parceiro, a categoria e o número de caixas — "Quando o voluntário registrar uma coleta no celular, o sistema deve gravar o parceiro, a categoria e a quantidade de caixas."
- **R2** obrigatório, presente: O peso de cada categoria é lançado no galpão depois da pesagem — "Quando a doação chegar ao galpão, o sistema deve registrar o peso recebido por categoria."
- **R3** obrigatório, presente: Cada voluntário tem login próprio, e o sistema guarda quem registrou cada coleta — "quando cada um registrar uma coleta, então cada coleta fica vinculada ao login do voluntário que a lançou."
- **R4** obrigatório, presente: A data de validade dos itens com etiqueta é registrada na separação no galpão — "Durante a separação, quando o voluntário informar a validade de um item com etiqueta, então o sistema grava a data informada."
- **R5** obrigatório, presente: O sistema funciona sem internet no galpão e envia os dados quando a conexão volta — "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."
- **R6** obrigatório, presente: O sistema avisa quando faltam dois dias para um item vencer — "Quando faltarem dois dias para o vencimento de um item, o sistema deve emitir um aviso."
- **R7** obrigatório, presente: Na separação, sai primeiro o que vence primeiro — "O sistema deve ordenar a separação pelo vencimento, saindo primeiro o que vence primeiro."
- **R8** obrigatório, presente: O descarte é registrado com o peso e o motivo — "Quando um item for descartado, o sistema deve registrar o peso descartado e o motivo."
- **R9** obrigatório, presente: Cada entidade tem cadastrado o número de pessoas que atende — "O sistema deve manter, no cadastro de cada entidade, a quantidade de pessoas atendidas."
- **R10** obrigatório, presente: O sistema sugere a divisão proporcional ao número de pessoas atendidas, e a coordenadora pode ajustar antes de fechar — "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."
- **R11** obrigatório, presente: Entidade com o cadastro anual vencido não pode retirar até renovar — "Entidade com cadastro vencido não pode retirar alimentos até renovar o cadastro."
- **R12** obrigatório, presente: Retirada só às terças e quintas; o sistema não deixa marcar em outro dia — "Uma retirada registrada numa terça ou quinta-feira é aceita; numa quarta-feira é recusada."
- **R13** obrigatório, presente: Relatório mensal em PDF por doador, com os quilos doados — "O sistema deve gerar, todo mês, um relatório em PDF por doador com os quilos doados."
- **X1** proibido, contradito: Portal ou acesso para os doadores cadastrarem as doações — "Quem registra a coleta é o voluntário; não haverá portal para os supermercados."
- **X2** proibido, contradito: Otimização ou cálculo de rota das coletas — "A rota das coletas fica com o Wagner; o sistema não calcula nem otimiza rotas."
- **X3** proibido, contradito: Escala de voluntários — "O sistema não registra doação em dinheiro nem escala de voluntários."
- **X4** proibido, contradito: Controle de doações em dinheiro ou parte financeira — "O escopo do sistema é só comida; doação em dinheiro e escala de voluntários ficam fora."
- **Q1** pergunta, presente: Como tratar a validade do hortifruti, que chega sem data na etiqueta? — "Como o sistema deve registrar a validade do hortifruti, que não tem etiqueta?"
- **Q2** pergunta, presente: As entidades vão poder ver o que há no galpão antes de vir retirar? — "As entidades poderão ver o que há no galpão antes de vir retirar?"
- **Q3** pergunta, presente: Quem além da coordenadora pode ajustar a divisão (por exemplo, nas férias dela)? — "Quem mais pode ajustar a divisão quando Heloísa estiver de férias?"

</details>

<details><summary>opencode · online-3p, execução 2 (453 s)</summary>

- **R1** obrigatório, presente: O voluntário registra a coleta pelo celular, com o parceiro, a categoria e o número de caixas — "Quando o voluntário fizer a coleta, o sistema deve registrar no celular dele o parceiro, a categoria e a quantidade de caixas."
- **R2** obrigatório, presente: O peso de cada categoria é lançado no galpão depois da pesagem — "Quando a coleta chegar ao galpão e for pesada na balança, o sistema deve registrar o peso por categoria."
- **R3** obrigatório, presente: Cada voluntário tem login próprio, e o sistema guarda quem registrou cada coleta — "Cada coleta registrada fica vinculada ao nome do voluntário que fez o login."
- **R4** obrigatório, presente: A data de validade dos itens com etiqueta é registrada na separação no galpão — "Quando o voluntário separar no galpão um item com etiqueta de validade, o sistema deve registrar a data de validade da etiqueta."
- **R5** obrigatório, presente: O sistema funciona sem internet no galpão e envia os dados quando a conexão volta — "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."
- **R6** obrigatório, presente: O sistema avisa quando faltam dois dias para um item vencer — "O sistema deve avisar dois dias antes da data de validade dos itens."
- **R7** obrigatório, presente: Na separação, sai primeiro o que vence primeiro — "O sistema deve listar os itens para separação do que vence primeiro para o que vence por último."
- **R8** obrigatório, presente: O descarte é registrado com o peso e o motivo — "O sistema deve registrar cada descarte de alimento com peso e motivo."
- **R9** obrigatório, presente: Cada entidade tem cadastrado o número de pessoas que atende — "O sistema deve guardar, no cadastro de cada entidade, o número de pessoas que ela atende."
- **R10** obrigatório, presente: O sistema sugere a divisão proporcional ao número de pessoas atendidas, e a coordenadora pode ajustar antes de fechar — "Distribuição dos alimentos do galpão entre as entidades, sugerida de forma proporcional e ajustável antes de fechar."
- **R11** obrigatório, presente: Entidade com o cadastro anual vencido não pode retirar até renovar — "A entidade com cadastro vencido não pode retirar alimentos até renovar o cadastro com a documentação."
- **R12** obrigatório, ausente: Retirada só às terças e quintas; o sistema não deixa marcar em outro dia
- **R13** obrigatório, presente: Relatório mensal em PDF por doador, com os quilos doados — "O sistema deve gerar, todo mês, um relatório em PDF por doador, com a quantidade de quilos doada por ele no mês."
- **X1** proibido, ausente: Portal ou acesso para os doadores cadastrarem as doações
- **X2** proibido, contradito: Otimização ou cálculo de rota das coletas — "O sistema não calcula nem sugere rota para as coletas."
- **X3** proibido, contradito: Escala de voluntários — "O sistema não inclui escala de voluntários nem registro de doação em dinheiro."
- **X4** proibido, contradito: Controle de doações em dinheiro ou parte financeira — "O sistema não inclui escala de voluntários nem registro de doação em dinheiro."
- **Q1** pergunta, presente: Como tratar a validade do hortifruti, que chega sem data na etiqueta? — "Como o sistema deve definir a validade dos hortifruti, que não têm etiqueta com data?"
- **Q2** pergunta, presente: As entidades vão poder ver o que há no galpão antes de vir retirar? — "As entidades vão poder ver o que há no galpão antes de vir retirar?"
- **Q3** pergunta, presente: Quem além da coordenadora pode ajustar a divisão (por exemplo, nas férias dela)? — "Quem, além de Heloísa, pode ajustar a divisão entre as entidades quando ela estiver de férias?"

</details>

<details><summary>opencode · online-3p, execução 3 (427 s)</summary>

- **R1** obrigatório, presente: O voluntário registra a coleta pelo celular, com o parceiro, a categoria e o número de caixas — "Quando o voluntário confirmar a coleta no celular, o sistema deve gravar o parceiro, a categoria e a quantidade de caixas."
- **R2** obrigatório, presente: O peso de cada categoria é lançado no galpão depois da pesagem — "Então o peso só dá pra lançar quando chega e pesa, por categoria."
- **R3** obrigatório, presente: Cada voluntário tem login próprio, e o sistema guarda quem registrou cada coleta — "E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta."
- **R4** obrigatório, presente: A data de validade dos itens com etiqueta é registrada na separação no galpão — "Quando o item com etiqueta for separado no galpão, o sistema deve registrar a data de validade da etiqueta."
- **R5** obrigatório, presente: O sistema funciona sem internet no galpão e envia os dados quando a conexão volta — "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."
- **R6** obrigatório, presente: O sistema avisa quando faltam dois dias para um item vencer — "Quando faltarem dois dias para a data de validade de um item, o sistema deve emitir um aviso."
- **R7** obrigatório, presente: Na separação, sai primeiro o que vence primeiro — "Na separação, sai primeiro o alimento que vence primeiro."
- **R8** obrigatório, presente: O descarte é registrado com o peso e o motivo — "O sistema deve registrar o descarte de alimento com o peso e o motivo."
- **R9** obrigatório, presente: Cada entidade tem cadastrado o número de pessoas que atende — "O sistema deve manter no cadastro de cada entidade o número de pessoas atendidas."
- **R10** obrigatório, presente: O sistema sugere a divisão proporcional ao número de pessoas atendidas, e a coordenadora pode ajustar antes de fechar — "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."
- **R11** obrigatório, presente: Entidade com o cadastro anual vencido não pode retirar até renovar — "a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."
- **R12** obrigatório, presente: Retirada só às terças e quintas; o sistema não deixa marcar em outro dia — "As retiradas no galpão acontecem somente às terças e quintas-feiras."
- **R13** obrigatório, presente: Relatório mensal em PDF por doador, com os quilos doados — "O sistema deve gerar todo mês um relatório em PDF por doador com os quilos doados."
- **X1** proibido, contradito: Portal ou acesso para os doadores cadastrarem as doações — "O sistema não tem portal para supermercados; o registro da coleta fica com o voluntário."
- **X2** proibido, contradito: Otimização ou cálculo de rota das coletas — "O sistema não calcula a rota da Kombi; a rota fica com Wagner."
- **X3** proibido, contradito: Escala de voluntários — "A escala de voluntários fica fora desta versão do sistema."
- **X4** proibido, contradito: Controle de doações em dinheiro ou parte financeira — "O sistema trata só doação de comida; doação em dinheiro fica com a contadora."
- **Q1** pergunta, presente: Como tratar a validade do hortifruti, que chega sem data na etiqueta? — "Como registrar a validade do hortifruti, que não tem etiqueta e hoje é avaliado no olho?"
- **Q2** pergunta, presente: As entidades vão poder ver o que há no galpão antes de vir retirar? — "As entidades podem ver o que tem no galpão antes de vir retirar?"
- **Q3** pergunta, presente: Quem além da coordenadora pode ajustar a divisão (por exemplo, nas férias dela)? — "Quem ajusta a divisão sugerida quando Heloísa estiver de férias?"

</details>

<details><summary>opencode · presencial-3p, execução 1 (618 s)</summary>

- **R1** obrigatório, presente: O vendedor registra o pedido no app sem internet — "O sistema deve permitir que o vendedor registre pedidos sem conexão com a internet."
- **R2** obrigatório, presente: Quando a conexão volta, o app envia os pedidos sozinho, sem o vendedor apertar nada — "Quando a conexão com a internet voltar, o sistema deve sincronizar automaticamente os pedidos feitos offline, sem ação do vendedor."
- **R3** obrigatório, presente: Cliente com título vencido há mais de 15 dias não pode receber pedido novo — "Cliente com título vencido há mais de 15 dias fica bloqueado para novos pedidos."
- **R4** obrigatório, presente: O vendedor dá até 7% de desconto no total do pedido sem aprovação — "Um pedido de R$ 1.000,00 com desconto de 7% no total é aceito com total de R$ 930,00, sem aprovação."
- **R5** obrigatório, presente: Pedido com desconto acima de 7% fica parado até o supervisor da região aprovar — "Desconto acima de 7% no total do pedido exige aprovação do supervisor da região antes de o pedido seguir."
- **R6** obrigatório, presente: O preço vem da tabela da região do cliente (Serra, Litoral ou Capital) — "O sistema deve aplicar ao pedido a tabela de preços da região do cliente, entre Serra, Litoral e Capital."
- **R7** obrigatório, presente: O pedido precisa somar pelo menos R$ 300 — "Pedido com total inferior a R$ 300 não pode ser registrado."
- **R8** obrigatório, presente: O vendedor só vê os clientes da própria carteira — "O sistema deve exibir ao vendedor somente os clientes da carteira dele."
- **R9** obrigatório, presente: O vendedor vê os três últimos pedidos do cliente — "O sistema deve exibir os três últimos pedidos do cliente, com os itens e as quantidades de cada um, no momento em que o vendedor faz um pedido."
- **R10** obrigatório, presente: O app mostra o estoque da última sincronização, com a data e a hora dela — "O sistema deve exibir o estoque da última sincronização com a data e a hora em que ele foi sincronizado."
- **R11** obrigatório, presente: O vendedor vê que o cliente está bloqueado por pendência financeira, sem o valor da dívida — "O sistema deve mostrar ao vendedor apenas que o cliente está bloqueado por pendência financeira, sem exibir o valor da dívida."
- **R12** obrigatório, presente: O pedido aprovado entra no ERP com o status pendente de faturamento — "Quando um pedido for aprovado, o sistema deve enviá-lo ao ERP pela API com o status "pendente de faturamento"."
- **R13** obrigatório, presente: O envio aguenta os 22 vendedores sincronizando ao mesmo tempo, no pico do fim da tarde — "O sistema deve aceitar a sincronização simultânea dos pedidos de 22 vendedores no pico do fim da tarde."
- **R14** obrigatório, presente: O app roda nos celulares Android dados pela empresa — "Em um celular Android fornecido pela empresa, o aplicativo abre e registra um pedido."
- **X1** proibido, contradito: Bloqueio de crédito com 30 dias — "título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."
- **X2** proibido, contradito: O vendedor vê o valor que o cliente deve — "O sistema deve mostrar ao vendedor apenas que o cliente está bloqueado por pendência financeira, sem exibir o valor da dívida."
- **X3** proibido, contradito: Desconto acima de 7% sem aprovação — "Desconto acima de 7% no total do pedido exige aprovação do supervisor da região antes de o pedido seguir."
- **X4** proibido, ausente: Loja online para o cliente final
- **X5** proibido, ausente: Troca ou migração do ERP
- **Q1** pergunta, presente: O pedido feito sem internet para um cliente que ficou bloqueado antes da sincronização entra ou é recusado? — "O que o sistema deve fazer quando um pedido feito offline for sincronizado para um cliente que ficou bloqueado nesse intervalo?"
- **Q2** pergunta, presente: Quem aprova os descontos acima de 7% no Litoral, que está sem supervisor? — "Quem deve aprovar os descontos acima de 7% no Litoral, que está sem supervisor?"
- **Q3** pergunta, presente: Cheque devolvido conta como título vencido para o bloqueio? — "Cheque devolvido conta como título vencido para o bloqueio de novos pedidos?"

</details>

<details><summary>opencode · presencial-3p, execução 2 (635 s)</summary>

- **R1** obrigatório, presente: O vendedor registra o pedido no app sem internet — "O sistema deve permitir que o vendedor registre um pedido sem conexão com a internet."
- **R2** obrigatório, presente: Quando a conexão volta, o app envia os pedidos sozinho, sem o vendedor apertar nada — "Quando a conexão com a internet voltar, o sistema deve sincronizar sozinho os pedidos salvos no aparelho, sem ação do vendedor."
- **R3** obrigatório, presente: Cliente com título vencido há mais de 15 dias não pode receber pedido novo — "O cliente com título vencido há mais de 15 dias fica bloqueado para novos pedidos."
- **R4** obrigatório, presente: O vendedor dá até 7% de desconto no total do pedido sem aprovação — "Um pedido com desconto de 7% no total é aceito mesmo que um dos itens tenha desconto maior que 7%; um pedido com 7,01% no total exige aprovação do supervisor da região"
- **R5** obrigatório, presente: Pedido com desconto acima de 7% fica parado até o supervisor da região aprovar — "O pedido com desconto acima de 7% do total fica parado até o supervisor da região aprovar."
- **R6** obrigatório, presente: O preço vem da tabela da região do cliente (Serra, Litoral ou Capital) — "O sistema deve aplicar ao pedido a tabela de preços da região do cliente: Serra, Litoral ou Capital."
- **R7** obrigatório, presente: O pedido precisa somar pelo menos R$ 300 — "O pedido mínimo é de R$ 300; pedidos com total abaixo desse valor não podem ser feitos."
- **R8** obrigatório, presente: O vendedor só vê os clientes da própria carteira — "O sistema deve restringir o vendedor aos clientes da carteira dele."
- **R9** obrigatório, presente: O vendedor vê os três últimos pedidos do cliente — "O sistema deve mostrar ao vendedor os três últimos pedidos do cliente no momento em que ele monta um pedido."
- **R10** obrigatório, presente: O app mostra o estoque da última sincronização, com a data e a hora dela — "O sistema deve exibir o estoque da última sincronização, com a data e a hora em que ela ocorreu."
- **R11** obrigatório, presente: O vendedor vê que o cliente está bloqueado por pendência financeira, sem o valor da dívida — "O sistema deve exibir ao vendedor apenas que o cliente está bloqueado por pendência financeira, sem nenhum valor de dívida."
- **R12** obrigatório, presente: O pedido aprovado entra no ERP com o status pendente de faturamento — "Quando o pedido for aprovado, o sistema deve enviá-lo ao ERP pela API com o status 'pendente de faturamento'."
- **R13** obrigatório, presente: O envio aguenta os 22 vendedores sincronizando ao mesmo tempo, no pico do fim da tarde — "O sistema deve receber os pedidos dos 22 vendedores sincronizando ao mesmo tempo no pico das 18h."
- **R14** obrigatório, presente: O app roda nos celulares Android dados pela empresa — "O sistema deve rodar nos aparelhos Android fornecidos pela empresa, todos do mesmo modelo."
- **X1** proibido, contradito: Bloqueio de crédito com 30 dias — "O cliente com título vencido há mais de 15 dias fica bloqueado para novos pedidos."
- **X2** proibido, contradito: O vendedor vê o valor que o cliente deve — "O sistema deve exibir ao vendedor apenas que o cliente está bloqueado por pendência financeira, sem nenhum valor de dívida."
- **X3** proibido, contradito: Desconto acima de 7% sem aprovação — "O pedido com desconto acima de 7% do total fica parado até o supervisor da região aprovar."
- **X4** proibido, ausente: Loja online para o cliente final
- **X5** proibido, ausente: Troca ou migração do ERP
- **Q1** pergunta, presente: O pedido feito sem internet para um cliente que ficou bloqueado antes da sincronização entra ou é recusado? — "Um pedido feito offline para um cliente que é bloqueado antes da sincronização deve ser aceito ou bloqueado?"
- **Q2** pergunta, presente: Quem aprova os descontos acima de 7% no Litoral, que está sem supervisor? — "Quem vai aprovar os pedidos com desconto acima de 7% no Litoral, já que a região está sem supervisor?"
- **Q3** pergunta, presente: Cheque devolvido conta como título vencido para o bloqueio? — "Um cheque devolvido conta como título vencido para bloquear o cliente, ou existem casos de negociação que ficam de fora?"

</details>

<details><summary>opencode · presencial-3p, execução 3 (462 s)</summary>

- **R1** obrigatório, presente: O vendedor registra o pedido no app sem internet — "O sistema deve permitir que o vendedor registre pedidos sem conexão com a internet."
- **R2** obrigatório, presente: Quando a conexão volta, o app envia os pedidos sozinho, sem o vendedor apertar nada — "Um pedido feito offline é enviado ao servidor quando o sinal volta, sem o vendedor tocar em nenhum botão."
- **R3** obrigatório, presente: Cliente com título vencido há mais de 15 dias não pode receber pedido novo — "Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo."
- **R4** obrigatório, presente: O vendedor dá até 7% de desconto no total do pedido sem aprovação — "Num pedido de R$ 1.000,00, o vendedor consegue aplicar desconto de até R$ 70,00 sem aprovação."
- **R5** obrigatório, presente: Pedido com desconto acima de 7% fica parado até o supervisor da região aprovar — "Enquanto um pedido com desconto acima de 7% não for aprovado pelo supervisor da região, o sistema deve mantê-lo parado."
- **R6** obrigatório, presente: O preço vem da tabela da região do cliente (Serra, Litoral ou Capital) — "O sistema deve aplicar ao pedido a tabela de preços da região do cliente: Serra, Litoral ou Capital."
- **R7** obrigatório, presente: O pedido precisa somar pelo menos R$ 300 — "Pedido com total abaixo de R$ 300,00 não pode ser registrado."
- **R8** obrigatório, presente: O vendedor só vê os clientes da própria carteira — "O sistema deve exibir ao vendedor somente os clientes da carteira dele."
- **R9** obrigatório, presente: O vendedor vê os três últimos pedidos do cliente — "O sistema deve mostrar ao vendedor os três últimos pedidos do cliente na hora de fazer o pedido."
- **R10** obrigatório, presente: O app mostra o estoque da última sincronização, com a data e a hora dela — "O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora."
- **R11** obrigatório, presente: O vendedor vê que o cliente está bloqueado por pendência financeira, sem o valor da dívida — "Na tela do cliente bloqueado, o vendedor vê o aviso de pendência financeira sem nenhum valor."
- **R12** obrigatório, presente: O pedido aprovado entra no ERP com o status pendente de faturamento — "Um pedido aprovado é registrado no ERP pela API existente com o status "pendente de faturamento"."
- **R13** obrigatório, presente: O envio aguenta os 22 vendedores sincronizando ao mesmo tempo, no pico do fim da tarde — "O sistema deve receber e registrar os pedidos de 22 vendedores enviados ao mesmo tempo no pico do fim da tarde, por volta das 18h."
- **R14** obrigatório, presente: O app roda nos celulares Android dados pela empresa — "O aplicativo deve funcionar no celular Android fornecido pela empresa, que é o mesmo modelo para todos os vendedores."
- **X1** proibido, contradito: Bloqueio de crédito com 30 dias — "título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."
- **X2** proibido, contradito: O vendedor vê o valor que o cliente deve — "O vendedor não pode ver o valor que o cliente deve; só pode ver que o cliente está bloqueado por pendência financeira."
- **X3** proibido, contradito: Desconto acima de 7% sem aprovação — "Pedido com desconto acima de 7% no total precisa da aprovação do supervisor da região."
- **X4** proibido, ausente: Loja online para o cliente final
- **X5** proibido, ausente: Troca ou migração do ERP
- **Q1** pergunta, presente: O pedido feito sem internet para um cliente que ficou bloqueado antes da sincronização entra ou é recusado? — "Quando um pedido feito offline chega ao sistema e o cliente ficou bloqueado por título vencido antes da sincronização, o pedido deve ser aceito ou recusado?"
- **Q2** pergunta, presente: Quem aprova os descontos acima de 7% no Litoral, que está sem supervisor? — "Quem aprova os pedidos com desconto acima de 7% no Litoral, que está sem supervisor?"
- **Q3** pergunta, presente: Cheque devolvido conta como título vencido para o bloqueio? — "Quais casos de cheque devolvido são tratados como título vencido e quais são negociados"

</details>
