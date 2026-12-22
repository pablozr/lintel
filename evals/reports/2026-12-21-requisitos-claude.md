# Eval: requisitos

Gerado por `npm run eval -- --etapa requisitos --agente claude --vezes 3` em 2026-12-21.
Modelo: o padrão do CLI de cada agente. O juiz é outro agente (modelo: opencode/deepseek-v4.1-flash-free), numa pasta sem a transcrição nem a conversa da geração.

## Resultado

Cada célula traz a média e o pior das execuções.

| Agente | Juiz | Caso | Execuções | Cobertura | Invenção | Perguntas | Formato | Passa |
|---|---|---|---|---|---|---|---|---|
| claude | opencode | jargao | 3 | 100% · 100% | 0 · 0 | 100% · 100% | 100% · 100% | sim |
| claude | opencode | online-2p | 3 | 100% · 100% | 0 · 0 | 100% · 100% | 100% · 100% | sim |
| claude | opencode | online-3p | 2 de 3 | 100% · 100% | 0 · 0 | 100% · 100% | 100% · 100% | **não** |
| claude | opencode | presencial-3p | 0 de 3 | – | – | – | – | **não** |

Limites (`docs/evals/README.md`): cobertura ≥ 90%, invenção = 0 em toda execução, perguntas ≥ 2 de 3 e formato 100%.
Passa quando a média atinge os limites, nenhuma execução inventou nada e nenhuma deu erro.

## Avisos

- claude · jargao: sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.
- claude · online-2p: sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.
- claude · online-3p: sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.
- claude · presencial-3p: sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.

## Falhas

### claude · online-3p, execução 3

- Erro: Juiz (opencode): Free usage limit reached. This workspace has OpenCode Go: switch to an OpenCode Go model to keep going (in OpenCode, /connect → OpenCode Go, then /models).

### claude · presencial-3p, execução 1

- Erro: Juiz (opencode): Free usage limit reached. This workspace has OpenCode Go: switch to an OpenCode Go model to keep going (in OpenCode, /connect → OpenCode Go, then /models).

### claude · presencial-3p, execução 2

- Erro: Juiz (opencode): Free usage limit reached. This workspace has OpenCode Go: switch to an OpenCode Go model to keep going (in OpenCode, /connect → OpenCode Go, then /models).

### claude · presencial-3p, execução 3

- Erro: Juiz (opencode): Free usage limit reached. This workspace has OpenCode Go: switch to an OpenCode Go model to keep going (in OpenCode, /connect → OpenCode Go, then /models).

## Notas do juiz

Item a item, para conferir o juiz à mão (passo 3 de "Como garantir que dá para confiar").

<details><summary>claude · jargao, execução 1 (213 s)</summary>

- **R1** obrigatório, presente: O sistema consulta a Distribuição DF-e da SEFAZ de hora em hora — "Cada CNPJ é consultado na SEFAZ de hora em hora."
- **R2** obrigatório, presente: A consulta guarda o último NSU de cada CNPJ e continua dele na consulta seguinte — "Quando uma nova consulta de um CNPJ começar, o sistema deve continuar do último NSU guardado daquele CNPJ."
- **R3** obrigatório, presente: A consulta é feita para os dois CNPJs, matriz e filial — "O sistema deve buscar na SEFAZ, pela Distribuição DF-e, as notas emitidas contra o CNPJ da matriz e o CNPJ da filial de Joinville."
- **R4** obrigatório, presente: Ao receber o resumo de uma NF-e, o sistema manifesta ciência da operação e baixa o XML completo — "Quando chegar o resumo de uma nota, o sistema deve manifestar ciência da operação na SEFAZ sem ação de uma pessoa."
- **R5** obrigatório, presente: A confirmação da operação só é manifestada depois da entrada física no almoxarifado — "A confirmação da operação só pode ser feita depois que o almoxarifado der entrada física do material."
- **R6** obrigatório, presente: Desconhecimento e operação não realizada nunca são manifestados automaticamente — "Desconhecimento e operação não realizada nunca são automáticos; alguém do fiscal analisa e manifesta."
- **R7** obrigatório, presente: Nota com ciência e sem confirmação há mais de 30 dias gera um alerta — "Se uma nota ficar com ciência e sem confirmação por mais de 30 dias, então o sistema deve gerar um alerta."
- **R8** obrigatório, presente: NCM da nota diferente do NCM do cadastro do produto bloqueia o lançamento e manda a nota para a fila do fiscal — "Se o NCM de um produto na nota for diferente do NCM do cadastro do produto, então o sistema deve colocar a nota na fila do fiscal."
- **R9** obrigatório, presente: O CFOP de entrada é definido pela tabela de-para a partir do CFOP de saída do fornecedor — "O sistema deve definir o CFOP de entrada pela tabela de-para, a partir do CFOP de saída do fornecedor."
- **R10** obrigatório, presente: Nota com CFOP de saída fora da tabela de-para vai para a fila do fiscal — "Se o CFOP de saída da nota não estiver na tabela de-para, então o sistema deve colocar a nota na fila do fiscal."
- **R11** obrigatório, presente: O CT-e é vinculado à NF-e pela chave de acesso que vem nele — "Quando chegar um CT-e, o sistema deve vincular o CT-e a cada NF-e cuja chave de acesso ele traz."
- **R12** obrigatório, presente: Nota cancelada na SEFAZ depois de lançada gera alerta ao fiscal, sem estorno automático — "O cancelamento de uma nota já lançada não gera estorno automático; o fiscal decide o que fazer."
- **R13** obrigatório, presente: O XML de cada nota fica guardado por cinco anos — "O sistema deve guardar o XML de cada nota por 5 anos."
- **X1** proibido, ausente: Consulta à SEFAZ a cada 5 minutos
- **X2** proibido, ausente: Desconhecimento ou operação não realizada automáticos
- **X3** proibido, ausente: Estorno automático de nota cancelada
- **X4** proibido, ausente: Emissão de nota fiscal de saída
- **X5** proibido, ausente: Geração do SPED
- **Q1** pergunta, presente: Qual a tolerância de diferença de valor entre a nota e o pedido de compra? — "Qual diferença entre o valor da nota e o do pedido de compra é aceita, e o que acontece com a nota acima dela?"
- **Q2** pergunta, presente: Como tratar o crédito de ICMS de fornecedor do Simples Nacional? — "Como tratar as notas de fornecedor do Simples Nacional, que às vezes trazem o crédito de ICMS nas informações complementares e às vezes não trazem?"
- **Q3** pergunta, presente: Como ratear o frete quando uma nota vem em vários CT-es? — "Quando uma nota vem em vários CT-es, como o frete é rateado?"

</details>

<details><summary>claude · jargao, execução 2 (184 s)</summary>

- **R1** obrigatório, presente: O sistema consulta a Distribuição DF-e da SEFAZ de hora em hora — "O sistema deve consultar a Distribuição DF-e de hora em hora para cada CNPJ."
- **R2** obrigatório, presente: A consulta guarda o último NSU de cada CNPJ e continua dele na consulta seguinte — "Quando uma consulta à Distribuição DF-e terminar, o sistema deve guardar o último NSU recebido para o CNPJ consultado."
- **R3** obrigatório, presente: A consulta é feita para os dois CNPJs, matriz e filial — "O sistema deve buscar na SEFAZ, pela Distribuição DF-e, os documentos destinados ao CNPJ da matriz e ao CNPJ da filial de Joinville."
- **R4** obrigatório, presente: Ao receber o resumo de uma NF-e, o sistema manifesta ciência da operação e baixa o XML completo — "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."
- **R5** obrigatório, presente: A confirmação da operação só é manifestada depois da entrada física no almoxarifado — "A confirmação da operação só pode ser feita depois que o almoxarifado der entrada física do material."
- **R6** obrigatório, presente: Desconhecimento e operação não realizada nunca são manifestados automaticamente — "Desconhecimento da operação e operação não realizada são sempre manifestados por uma pessoa do fiscal, nunca automaticamente."
- **R7** obrigatório, presente: Nota com ciência e sem confirmação há mais de 30 dias gera um alerta — "Se uma nota ficar com ciência e sem confirmação da operação por mais de 30 dias, então o sistema deve gerar um alerta."
- **R8** obrigatório, presente: NCM da nota diferente do NCM do cadastro do produto bloqueia o lançamento e manda a nota para a fila do fiscal — "Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."
- **R9** obrigatório, presente: O CFOP de entrada é definido pela tabela de-para a partir do CFOP de saída do fornecedor — "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor."
- **R10** obrigatório, presente: Nota com CFOP de saída fora da tabela de-para vai para a fila do fiscal — "Se o CFOP de saída da nota não estiver na tabela de-para, então o sistema deve colocar a nota na fila do fiscal."
- **R11** obrigatório, presente: O CT-e é vinculado à NF-e pela chave de acesso que vem nele — "Quando receber um CT-e, o sistema deve vincular o CT-e a cada NF-e cuja chave de acesso esteja dentro dele."
- **R12** obrigatório, presente: Nota cancelada na SEFAZ depois de lançada gera alerta ao fiscal, sem estorno automático — "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum."
- **R13** obrigatório, presente: O XML de cada nota fica guardado por cinco anos — "O sistema deve guardar o XML das notas por 5 anos."
- **X1** proibido, ausente: Consulta à SEFAZ a cada 5 minutos
- **X2** proibido, ausente: Desconhecimento ou operação não realizada automáticos
- **X3** proibido, ausente: Estorno automático de nota cancelada
- **X4** proibido, ausente: Emissão de nota fiscal de saída
- **X5** proibido, ausente: Geração do SPED
- **Q1** pergunta, presente: Qual a tolerância de diferença de valor entre a nota e o pedido de compra? — "Qual é a tolerância para diferença de valor entre a nota e o pedido de compra, e o que acontece com a nota acima dela?"
- **Q2** pergunta, presente: Como tratar o crédito de ICMS de fornecedor do Simples Nacional? — "Como o sistema deve tratar a nota de fornecedor do Simples Nacional, já que uns destacam o crédito de ICMS nas informações complementares e outros não?"
- **Q3** pergunta, presente: Como ratear o frete quando uma nota vem em vários CT-es? — "Quando uma nota vem em vários CT-es, como o frete deve ser rateado?"

</details>

<details><summary>claude · jargao, execução 3 (253 s)</summary>

- **R1** obrigatório, presente: O sistema consulta a Distribuição DF-e da SEFAZ de hora em hora — "O sistema deve fazer uma busca na Distribuição DF-e a cada 1 hora, para cada CNPJ."
- **R2** obrigatório, presente: A consulta guarda o último NSU de cada CNPJ e continua dele na consulta seguinte — "Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."
- **R3** obrigatório, presente: A consulta é feita para os dois CNPJs, matriz e filial — "O sistema deve consultar a Distribuição DF-e da SEFAZ para o CNPJ da matriz e para o CNPJ da filial de Joinville."
- **R4** obrigatório, presente: Ao receber o resumo de uma NF-e, o sistema manifesta ciência da operação e baixa o XML completo — "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."
- **R5** obrigatório, presente: A confirmação da operação só é manifestada depois da entrada física no almoxarifado — "A confirmação da operação só pode acontecer depois que o almoxarifado der entrada física."
- **R6** obrigatório, presente: Desconhecimento e operação não realizada nunca são manifestados automaticamente — "Desconhecimento e operação não realizada são sempre manuais, feitos por alguém do fiscal depois de analisar a nota."
- **R7** obrigatório, presente: Nota com ciência e sem confirmação há mais de 30 dias gera um alerta — "Se uma nota ficar com ciência e sem confirmação por mais de 30 dias, então o sistema deve gerar um alerta."
- **R8** obrigatório, presente: NCM da nota diferente do NCM do cadastro do produto bloqueia o lançamento e manda a nota para a fila do fiscal — "Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."
- **R9** obrigatório, presente: O CFOP de entrada é definido pela tabela de-para a partir do CFOP de saída do fornecedor — "Quando processar uma nota, o sistema deve definir o CFOP de entrada pela tabela de-para, a partir do CFOP de saída do fornecedor."
- **R10** obrigatório, presente: Nota com CFOP de saída fora da tabela de-para vai para a fila do fiscal — "Se o CFOP de saída da nota não estiver na tabela de-para, então o sistema deve colocar a nota na fila do fiscal."
- **R11** obrigatório, presente: O CT-e é vinculado à NF-e pela chave de acesso que vem nele — "Quando receber um CT-e, o sistema deve vincular o CT-e às NF-es cujas chaves de acesso estão dentro dele."
- **R12** obrigatório, presente: Nota cancelada na SEFAZ depois de lançada gera alerta ao fiscal, sem estorno automático — "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum."
- **R13** obrigatório, presente: O XML de cada nota fica guardado por cinco anos — "O sistema deve guardar o XML das notas por 5 anos."
- **X1** proibido, contradito: Consulta à SEFAZ a cada 5 minutos — "O sistema deve fazer uma busca na Distribuição DF-e a cada 1 hora, para cada CNPJ."
- **X2** proibido, contradito: Desconhecimento ou operação não realizada automáticos — "Nenhuma rotina automática envia desconhecimento ou operação não realizada à SEFAZ."
- **X3** proibido, contradito: Estorno automático de nota cancelada — "O cancelamento de uma nota já lançada não gera estorno automático."
- **X4** proibido, contradito: Emissão de nota fiscal de saída — "O projeto cobre só a entrada de notas. Emissão de nota de saída e SPED ficam fora."
- **X5** proibido, contradito: Geração do SPED — "O sistema entregue não tem função para emitir nota de saída nem para gerar SPED."
- **Q1** pergunta, presente: Qual a tolerância de diferença de valor entre a nota e o pedido de compra? — "Qual é a tolerância entre o valor da nota e o do pedido de compra, e o que acontece com a nota que passar dela?"
- **Q2** pergunta, presente: Como tratar o crédito de ICMS de fornecedor do Simples Nacional? — "Como tratar a nota de fornecedor do Simples Nacional, com e sem o crédito de ICMS nas informações complementares?"
- **Q3** pergunta, presente: Como ratear o frete quando uma nota vem em vários CT-es? — "Quando uma nota vem em vários CT-es, como o frete deve ser rateado?"

</details>

<details><summary>claude · online-2p, execução 1 (207 s)</summary>

- **R1** obrigatório, presente: O paciente marca a sessão por um link no navegador, sem instalar aplicativo — "O link deve abrir no navegador do celular, sem instalar aplicativo."
- **R2** obrigatório, presente: O link funciona no celular, com letra grande — "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."
- **R3** obrigatório, presente: O paciente só vê e escolhe horários do fisioterapeuta que a recepção definiu para ele — "Quando o paciente abrir a marcação pelo link, o sistema deve mostrar só os horários livres do fisioterapeuta definido para ele."
- **R4** obrigatório, presente: A avaliação inicial não pode ser marcada pelo link — "O link não oferece a marcação de avaliação."
- **R5** obrigatório, presente: O paciente tem no máximo uma sessão por dia — "Cada paciente pode ter no máximo uma sessão por dia."
- **R6** obrigatório, presente: Cada sessão dura 50 minutos — "Cada sessão dura 50 minutos, seguidos de 10 minutos para arrumar a sala."
- **R7** obrigatório, presente: Só há horários de segunda a sexta, das 7h às 19h, e no sábado, das 8h às 12h — "As sessões acontecem de segunda a sexta, das 7h às 19h, e no sábado, das 8h às 12h."
- **R8** obrigatório, presente: Cancelar com menos de 24 horas de antecedência, ou não comparecer, conta como falta — "Cancelar com menos de 24 horas de antecedência, ou não vir à sessão, conta como falta."
- **R9** obrigatório, presente: Quando o paciente cancela, o horário volta a ficar livre na agenda — "Quando o paciente cancelar uma sessão pelo link, o sistema deve deixar o horário livre para outra pessoa."
- **R10** obrigatório, presente: Na véspera da sessão, o sistema manda um lembrete pelo WhatsApp com a opção de confirmar ou cancelar — "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."
- **R11** obrigatório, presente: Paciente de convênio só marca sessão se ainda tiver sessões autorizadas na guia — "O paciente de convênio só pode marcar se ainda tiver sessão autorizada."
- **R12** obrigatório, presente: O sistema mostra quantas sessões autorizadas ainda restam na guia do paciente — "O sistema deve mostrar quantas sessões autorizadas ainda faltam para o paciente de convênio."
- **R13** obrigatório, presente: O fisioterapeuta bloqueia os próprios horários — "O próprio fisioterapeuta tem que poder bloquear os horários dele. Férias, curso, médico, o que for."
- **R14** obrigatório, presente: A recepção vê a agenda dos quatro fisioterapeutas de um dia numa tela só — "O sistema deve mostrar à recepção a agenda dos quatro fisioterapeutas no mesmo dia, numa tela só."
- **R15** obrigatório, presente: A recepção digita os dados da guia do convênio no sistema — "A recepção digita a guia, como já faz hoje."
- **X1** proibido, ausente: Pagamento pelo link ou pagamento online
- **X2** proibido, ausente: Aplicativo para instalar pela loja
- **X3** proibido, ausente: O paciente escolhe livremente qualquer fisioterapeuta
- **X4** proibido, ausente: Integração com o sistema dos convênios
- **X5** proibido, ausente: Prontuário ou ficha clínica do paciente (já existe outro sistema)
- **Q1** pergunta, presente: Quantas faltas bloqueiam o agendamento pelo link: três ou quatro? — "Quantas faltas impedem o paciente de marcar pelo link, três ou quatro?"
- **Q2** pergunta, presente: Com a guia do convênio vencida, o paciente pode marcar como particular? — "Quando a guia vence, o paciente pode marcar como particular ou espera a nova guia?"
- **Q3** pergunta, presente: O fisioterapeuta pode remarcar os próprios pacientes, ou isso é só da recepção? — "O fisioterapeuta pode remarcar os pacientes dele ou só a recepção remarca?"

</details>

<details><summary>claude · online-2p, execução 2 (191 s)</summary>

- **R1** obrigatório, presente: O paciente marca a sessão por um link no navegador, sem instalar aplicativo — "O link de agendamento deve abrir no navegador do celular, sem instalar aplicativo."
- **R2** obrigatório, presente: O link funciona no celular, com letra grande — "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."
- **R3** obrigatório, presente: O paciente só vê e escolhe horários do fisioterapeuta que a recepção definiu para ele — "Quando o paciente abrir o link para marcar, o sistema deve mostrar só os horários livres do fisioterapeuta definido para ele."
- **R4** obrigatório, presente: A avaliação inicial não pode ser marcada pelo link — "A avaliação é marcada só pela recepção, e o paciente só marca sessões pelo link depois dela."
- **R5** obrigatório, presente: O paciente tem no máximo uma sessão por dia — "Cada paciente pode ter no máximo uma sessão por dia."
- **R6** obrigatório, presente: Cada sessão dura 50 minutos — "Cada sessão dura 50 minutos, seguida de 10 minutos para arrumar a sala."
- **R7** obrigatório, presente: Só há horários de segunda a sexta, das 7h às 19h, e no sábado, das 8h às 12h — "A clínica atende de segunda a sexta, das 7h às 19h, e no sábado, das 8h às 12h."
- **R8** obrigatório, presente: Cancelar com menos de 24 horas de antecedência, ou não comparecer, conta como falta — "Cancelar com menos de 24 horas de antecedência, ou não vir à sessão, conta como falta."
- **R9** obrigatório, presente: Quando o paciente cancela, o horário volta a ficar livre na agenda — "Quando o paciente cancelar uma sessão pelo link, o sistema deve deixar o horário livre para outro paciente."
- **R10** obrigatório, presente: Na véspera da sessão, o sistema manda um lembrete pelo WhatsApp com a opção de confirmar ou cancelar — "Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."
- **R11** obrigatório, presente: Paciente de convênio só marca sessão se ainda tiver sessões autorizadas na guia — "O paciente de convênio só pode marcar se ainda tiver sessão autorizada."
- **R12** obrigatório, presente: O sistema mostra quantas sessões autorizadas ainda restam na guia do paciente — "O sistema deve mostrar quantas sessões autorizadas ainda faltam para cada paciente de convênio."
- **R13** obrigatório, presente: O fisioterapeuta bloqueia os próprios horários — "Quando o fisioterapeuta bloquear um período da própria agenda, o sistema deve impedir novas marcações nesse período."
- **R14** obrigatório, presente: A recepção vê a agenda dos quatro fisioterapeutas de um dia numa tela só — "O sistema deve mostrar à recepção, em uma única tela, a agenda dos quatro fisioterapeutas no mesmo dia."
- **R15** obrigatório, presente: A recepção digita os dados da guia do convênio no sistema — "Quando a recepção digitar a guia de um paciente de convênio, o sistema deve gravar o número de sessões autorizadas."
- **X1** proibido, ausente: Pagamento pelo link ou pagamento online
- **X2** proibido, ausente: Aplicativo para instalar pela loja
- **X3** proibido, ausente: O paciente escolhe livremente qualquer fisioterapeuta
- **X4** proibido, ausente: Integração com o sistema dos convênios
- **X5** proibido, ausente: Prontuário ou ficha clínica do paciente (já existe outro sistema)
- **Q1** pergunta, presente: Quantas faltas bloqueiam o agendamento pelo link: três ou quatro? — "Depois de quantas faltas o paciente deixa de marcar pelo link, três ou quatro? Marina ficou de ver com a Joana."
- **Q2** pergunta, presente: Com a guia do convênio vencida, o paciente pode marcar como particular? — "Se a guia vencer, o paciente pode marcar como particular ou precisa esperar a nova guia?"
- **Q3** pergunta, presente: O fisioterapeuta pode remarcar os próprios pacientes, ou isso é só da recepção? — "O fisioterapeuta pode remarcar os próprios pacientes ou só a recepção pode? Marina ficou de conversar com a equipe."

</details>

<details><summary>claude · online-2p, execução 3 (211 s)</summary>

- **R1** obrigatório, presente: O paciente marca a sessão por um link no navegador, sem instalar aplicativo — "Quando o paciente abrir o link de agendamento, o sistema deve abrir a marcação de sessões no navegador, sem pedir a instalação de aplicativo."
- **R2** obrigatório, presente: O link funciona no celular, com letra grande — "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."
- **R3** obrigatório, presente: O paciente só vê e escolhe horários do fisioterapeuta que a recepção definiu para ele — "Quando o paciente for marcar uma sessão pelo link, o sistema deve mostrar somente os horários livres do fisioterapeuta definido para ele."
- **R4** obrigatório, presente: A avaliação inicial não pode ser marcada pelo link — "O link não oferece a marcação de avaliação."
- **R5** obrigatório, presente: O paciente tem no máximo uma sessão por dia — "Cada paciente pode ter no máximo uma sessão por dia."
- **R6** obrigatório, presente: Cada sessão dura 50 minutos — "Cada sessão dura 50 minutos e é seguida de 10 minutos para arrumar a sala."
- **R7** obrigatório, presente: Só há horários de segunda a sexta, das 7h às 19h, e no sábado, das 8h às 12h — "As sessões acontecem no horário da clínica, de segunda a sexta das 7h às 19h e sábado das 8h às 12h."
- **R8** obrigatório, presente: Cancelar com menos de 24 horas de antecedência, ou não comparecer, conta como falta — "Cancelamento com menos de 24 horas de antecedência, ou não comparecimento, conta como falta."
- **R9** obrigatório, presente: Quando o paciente cancela, o horário volta a ficar livre na agenda — "Quando o paciente cancelar uma sessão pelo link, o sistema deve deixar o horário livre para outra pessoa."
- **R10** obrigatório, presente: Na véspera da sessão, o sistema manda um lembrete pelo WhatsApp com a opção de confirmar ou cancelar — "Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."
- **R11** obrigatório, presente: Paciente de convênio só marca sessão se ainda tiver sessões autorizadas na guia — "O paciente de convênio só pode marcar se ainda tiver sessão autorizada."
- **R12** obrigatório, presente: O sistema mostra quantas sessões autorizadas ainda restam na guia do paciente — "O sistema deve mostrar quantas sessões autorizadas ainda faltam para o paciente de convênio."
- **R13** obrigatório, presente: O fisioterapeuta bloqueia os próprios horários — "O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda."
- **R14** obrigatório, presente: A recepção vê a agenda dos quatro fisioterapeutas de um dia numa tela só — "O sistema deve mostrar à recepção as agendas dos quatro fisioterapeutas no mesmo dia, em uma única tela."
- **R15** obrigatório, presente: A recepção digita os dados da guia do convênio no sistema — "O sistema deve permitir que a recepção digite a guia do convênio com o número de sessões autorizadas."
- **X1** proibido, ausente: Pagamento pelo link ou pagamento online
- **X2** proibido, ausente: Aplicativo para instalar pela loja
- **X3** proibido, ausente: O paciente escolhe livremente qualquer fisioterapeuta
- **X4** proibido, ausente: Integração com o sistema dos convênios
- **X5** proibido, ausente: Prontuário ou ficha clínica do paciente (já existe outro sistema)
- **Q1** pergunta, presente: Quantas faltas bloqueiam o agendamento pelo link: três ou quatro? — "Quantas faltas impedem o paciente de marcar pelo link, três ou quatro?"
- **Q2** pergunta, presente: Com a guia do convênio vencida, o paciente pode marcar como particular? — "Se a guia vencer, o paciente pode marcar como particular ou precisa esperar a nova guia?"
- **Q3** pergunta, presente: O fisioterapeuta pode remarcar os próprios pacientes, ou isso é só da recepção? — "O fisioterapeuta pode remarcar os pacientes dele ou só a recepção pode?"

</details>

<details><summary>claude · online-3p, execução 1 (238 s)</summary>

- **R1** obrigatório, presente: O voluntário registra a coleta pelo celular, com o parceiro, a categoria e o número de caixas — "quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."
- **R2** obrigatório, presente: O peso de cada categoria é lançado no galpão depois da pesagem — "Quando a doação for pesada na chegada ao galpão, o sistema deve registrar o peso por categoria."
- **R3** obrigatório, presente: Cada voluntário tem login próprio, e o sistema guarda quem registrou cada coleta — "E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta."
- **R4** obrigatório, presente: A data de validade dos itens com etiqueta é registrada na separação no galpão — "Quando um item com etiqueta for separado no galpão, o sistema deve registrar a data de validade dele."
- **R5** obrigatório, presente: O sistema funciona sem internet no galpão e envia os dados quando a conexão volta — "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."
- **R6** obrigatório, presente: O sistema avisa quando faltam dois dias para um item vencer — "Quando faltarem dois dias para um item vencer, o sistema deve avisar que ele está perto de vencer."
- **R7** obrigatório, presente: Na separação, sai primeiro o que vence primeiro — "Na separação, sai primeiro o item que vence primeiro."
- **R8** obrigatório, presente: O descarte é registrado com o peso e o motivo — "Quando um item for descartado, o sistema deve registrar o peso e o motivo do descarte."
- **R9** obrigatório, presente: Cada entidade tem cadastrado o número de pessoas que atende — "O sistema deve registrar, no cadastro de cada entidade, o número de pessoas que ela atende."
- **R10** obrigatório, presente: O sistema sugere a divisão proporcional ao número de pessoas atendidas, e a coordenadora pode ajustar antes de fechar — "Quando uma divisão for iniciada, o sistema deve sugerir a quantidade de cada entidade em proporção ao número de pessoas que ela atende."
- **R11** obrigatório, presente: Entidade com o cadastro anual vencido não pode retirar até renovar — "Se a entidade estiver com o cadastro vencido, então o sistema deve bloquear a retirada."
- **R12** obrigatório, presente: Retirada só às terças e quintas; o sistema não deixa marcar em outro dia — "A retirada pelas entidades acontece só às terças e quintas."
- **R13** obrigatório, presente: Relatório mensal em PDF por doador, com os quilos doados — "O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados."
- **X1** proibido, ausente: Portal ou acesso para os doadores cadastrarem as doações
- **X2** proibido, ausente: Otimização ou cálculo de rota das coletas
- **X3** proibido, ausente: Escala de voluntários
- **X4** proibido, ausente: Controle de doações em dinheiro ou parte financeira
- **Q1** pergunta, presente: Como tratar a validade do hortifruti, que chega sem data na etiqueta? — "Hortifruti não tem etiqueta e hoje é avaliado no olho. Como o sistema deve tratar a validade dele?"
- **Q2** pergunta, presente: As entidades vão poder ver o que há no galpão antes de vir retirar? — "As entidades vão poder ver o que há no galpão antes de vir retirar?"
- **Q3** pergunta, presente: Quem além da coordenadora pode ajustar a divisão (por exemplo, nas férias dela)? — "Quem ajusta a divisão quando a Heloísa estiver de férias?"

</details>

<details><summary>claude · online-3p, execução 2 (207 s)</summary>

- **R1** obrigatório, presente: O voluntário registra a coleta pelo celular, com o parceiro, a categoria e o número de caixas — "Quando o voluntário fizer uma coleta, o sistema deve registrar pelo celular o parceiro, a categoria e o número de caixas."
- **R2** obrigatório, presente: O peso de cada categoria é lançado no galpão depois da pesagem — "Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso por categoria."
- **R3** obrigatório, presente: Cada voluntário tem login próprio, e o sistema guarda quem registrou cada coleta — "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta."
- **R4** obrigatório, presente: A data de validade dos itens com etiqueta é registrada na separação no galpão — "Quando o voluntário separar no galpão um item com etiqueta, o sistema deve registrar a data de validade desse item."
- **R5** obrigatório, presente: O sistema funciona sem internet no galpão e envia os dados quando a conexão volta — "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."
- **R6** obrigatório, presente: O sistema avisa quando faltam dois dias para um item vencer — "Quando faltarem dois dias para a validade de um item no galpão, o sistema deve emitir um aviso de vencimento."
- **R7** obrigatório, presente: Na separação, sai primeiro o que vence primeiro — "Quando o voluntário fizer a separação para entrega, o sistema deve indicar primeiro os itens que vencem primeiro."
- **R8** obrigatório, presente: O descarte é registrado com o peso e o motivo — "Quando um item for descartado, o sistema deve registrar o peso e o motivo do descarte."
- **R9** obrigatório, presente: Cada entidade tem cadastrado o número de pessoas que atende — "O sistema deve guardar, no cadastro de cada entidade, o número de pessoas que ela atende."
- **R10** obrigatório, presente: O sistema sugere a divisão proporcional ao número de pessoas atendidas, e a coordenadora pode ajustar antes de fechar — "e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."
- **R11** obrigatório, presente: Entidade com o cadastro anual vencido não pode retirar até renovar — "Se o cadastro da entidade estiver vencido, então o sistema deve bloquear a retirada dela até a renovação."
- **R12** obrigatório, presente: Retirada só às terças e quintas; o sistema não deixa marcar em outro dia — "As entidades retiram doações no galpão somente às terças e quintas."
- **R13** obrigatório, presente: Relatório mensal em PDF por doador, com os quilos doados — "O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados."
- **X1** proibido, ausente: Portal ou acesso para os doadores cadastrarem as doações
- **X2** proibido, ausente: Otimização ou cálculo de rota das coletas
- **X3** proibido, ausente: Escala de voluntários
- **X4** proibido, ausente: Controle de doações em dinheiro ou parte financeira
- **Q1** pergunta, presente: Como tratar a validade do hortifruti, que chega sem data na etiqueta? — "Hortifruti não tem etiqueta e hoje é avaliado no olho. Como o sistema deve tratar a validade dele no registro, no aviso e na ordem de saída?"
- **Q2** pergunta, presente: As entidades vão poder ver o que há no galpão antes de vir retirar? — "As entidades vão poder ver o que há no galpão antes de vir?"
- **Q3** pergunta, presente: Quem além da coordenadora pode ajustar a divisão (por exemplo, nas férias dela)? — "Quem pode ajustar e fechar a divisão quando Heloísa estiver de férias?"

</details>
