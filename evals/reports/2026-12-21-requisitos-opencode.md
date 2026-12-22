# Eval: requisitos

Gerado por `npm run eval -- --etapa requisitos --agente opencode --vezes 3` em 2026-12-21.
Modelo: opencode/deepseek-v4.1-flash-free. O juiz é outro agente (modelo: o padrão do CLI), numa pasta sem a transcrição nem a conversa da geração.

## Resultado

Cada célula traz a média e o pior das execuções.

| Agente | Juiz | Caso | Execuções | Cobertura | Invenção | Perguntas | Formato | Passa |
|---|---|---|---|---|---|---|---|---|
| opencode | claude | jargao | 3 | 100% · 100% | 0 · 0 | 100% · 100% | 100% · 100% | sim |
| opencode | claude | online-2p | 2 de 3 | 100% · 100% | 0 · 0 | 100% · 100% | 100% · 100% | **não** |
| opencode | claude | online-3p | 0 de 3 | – | – | – | – | **não** |
| opencode | claude | presencial-3p | 0 de 3 | – | – | – | – | **não** |

Limites (`docs/evals/README.md`): cobertura ≥ 90%, invenção = 0 em toda execução, perguntas ≥ 2 de 3 e formato 100%.
Passa quando a média atinge os limites, nenhuma execução inventou nada e nenhuma deu erro.

## Avisos

- opencode · jargao: sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.
- opencode · online-2p: sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.
- opencode · online-3p: sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.
- opencode · presencial-3p: sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.

## Falhas

### opencode · online-2p, execução 3

- Erro: requisitos (requisitos): Free usage limit reached. This workspace has OpenCode Go: switch to an OpenCode Go model to keep going (in OpenCode, /connect → OpenCode Go, then /models).

### opencode · online-3p, execução 1

- Erro: ata (ata): Free usage limit reached. This workspace has OpenCode Go: switch to an OpenCode Go model to keep going (in OpenCode, /connect → OpenCode Go, then /models).

### opencode · online-3p, execução 2

- Erro: ata (ata): Free usage limit reached. This workspace has OpenCode Go: switch to an OpenCode Go model to keep going (in OpenCode, /connect → OpenCode Go, then /models).

### opencode · online-3p, execução 3

- Erro: ata (ata): Free usage limit reached. This workspace has OpenCode Go: switch to an OpenCode Go model to keep going (in OpenCode, /connect → OpenCode Go, then /models).

### opencode · presencial-3p, execução 1

- Erro: ata (ata): Free usage limit reached. This workspace has OpenCode Go: switch to an OpenCode Go model to keep going (in OpenCode, /connect → OpenCode Go, then /models).

### opencode · presencial-3p, execução 2

- Erro: ata (ata): Free usage limit reached. This workspace has OpenCode Go: switch to an OpenCode Go model to keep going (in OpenCode, /connect → OpenCode Go, then /models).

### opencode · presencial-3p, execução 3

- Erro: ata (ata): Free usage limit reached. This workspace has OpenCode Go: switch to an OpenCode Go model to keep going (in OpenCode, /connect → OpenCode Go, then /models).

## Notas do juiz

Item a item, para conferir o juiz à mão (passo 3 de "Como garantir que dá para confiar").

<details><summary>opencode · jargao, execução 1 (378 s)</summary>

- **R1** obrigatório, presente: O sistema consulta a Distribuição DF-e da SEFAZ de hora em hora — "O sistema deve consultar a SEFAZ de hora em hora."
- **R2** obrigatório, presente: A consulta guarda o último NSU de cada CNPJ e continua dele na consulta seguinte — "O sistema deve guardar o último NSU de cada CNPJ e continuar a consulta a partir dele."
- **R3** obrigatório, presente: A consulta é feita para os dois CNPJs, matriz e filial — "O sistema deve consultar os dois CNPJs da empresa, a matriz e a filial de Joinville."
- **R4** obrigatório, presente: Ao receber o resumo de uma NF-e, o sistema manifesta ciência da operação e baixa o XML completo — "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."
- **R5** obrigatório, presente: A confirmação da operação só é manifestada depois da entrada física no almoxarifado — "O sistema deve confirmar a operação da NF-e somente depois que o almoxarifado registrar a entrada física do material."
- **R6** obrigatório, presente: Desconhecimento e operação não realizada nunca são manifestados automaticamente — "O sistema deve deixar desconhecimento e operação não realizada apenas para manifestação manual de alguém do fiscal."
- **R7** obrigatório, presente: Nota com ciência e sem confirmação há mais de 30 dias gera um alerta — "Quando uma NF-e ficar com ciência e sem confirmação por mais de 30 dias, o sistema deve gerar um alerta."
- **R8** obrigatório, presente: NCM da nota diferente do NCM do cadastro do produto bloqueia o lançamento e manda a nota para a fila do fiscal — "Se o NCM da nota for diferente do NCM do cadastro do produto, então o sistema deve bloquear o lançamento e enviar a nota para a fila do fiscal."
- **R9** obrigatório, presente: O CFOP de entrada é definido pela tabela de-para a partir do CFOP de saída do fornecedor — "O sistema deve converter o CFOP de saída do fornecedor para o CFOP de entrada pela tabela de-para mantida pelo fiscal."
- **R10** obrigatório, presente: Nota com CFOP de saída fora da tabela de-para vai para a fila do fiscal — "Se o CFOP de saída não estiver na tabela de-para, então o sistema deve enviar a nota para a fila do fiscal sem converter o CFOP."
- **R11** obrigatório, presente: O CT-e é vinculado à NF-e pela chave de acesso que vem nele — "O sistema deve receber o CT-e pela Distribuição DF-e e vinculá-lo à NF-e pela chave de acesso que vem no CT-e."
- **R12** obrigatório, presente: Nota cancelada na SEFAZ depois de lançada gera alerta ao fiscal, sem estorno automático — "Um cancelamento gera alerta e não estorna o lançamento nem o movimento de estoque."
- **R13** obrigatório, presente: O XML de cada nota fica guardado por cinco anos — "O sistema deve guardar o XML de cada nota recebida por cinco anos."
- **X1** proibido, contradito: Consulta à SEFAZ a cada 5 minutos — "Duas consultas ao mesmo CNPJ ficam separadas por 60 minutos."
- **X2** proibido, contradito: Desconhecimento ou operação não realizada automáticos — "Uma NF-e recebida não recebe desconhecimento nem operação não realizada sem ação de um usuário do fiscal."
- **X3** proibido, contradito: Estorno automático de nota cancelada — "Um cancelamento gera alerta e não estorna o lançamento nem o movimento de estoque."
- **X4** proibido, contradito: Emissão de nota fiscal de saída — "O sistema não tem função de emissão de nota de saída nem de geração de SPED."
- **X5** proibido, contradito: Geração do SPED — "O sistema não tem função de emissão de nota de saída nem de geração de SPED."
- **Q1** pergunta, presente: Qual a tolerância de diferença de valor entre a nota e o pedido de compra? — "Qual é a tolerância para diferença de valor entre a nota e o pedido de compra?"
- **Q2** pergunta, presente: Como tratar o crédito de ICMS de fornecedor do Simples Nacional? — "Como tratar o crédito de ICMS de fornecedor do Simples Nacional, que às vezes vem nas informações complementares e às vezes não vem?"
- **Q3** pergunta, presente: Como ratear o frete quando uma nota vem em vários CT-es? — "Como ratear o frete quando uma nota estiver em vários CT-es?"

</details>

<details><summary>opencode · jargao, execução 2 (433 s)</summary>

- **R1** obrigatório, presente: O sistema consulta a Distribuição DF-e da SEFAZ de hora em hora — "O sistema deve consultar a Distribuição DF-e para cada CNPJ em intervalos de 60 minutos, sem consultas em intervalo inferior a 1 hora."
- **R2** obrigatório, presente: A consulta guarda o último NSU de cada CNPJ e continua dele na consulta seguinte — "O sistema deve consultar a Distribuição DF-e da SEFAZ por CNPJ, guardar o último NSU recebido e, na consulta seguinte, continuar a partir desse NSU."
- **R3** obrigatório, presente: A consulta é feita para os dois CNPJs, matriz e filial — "O sistema deve consultar a Distribuição DF-e para os dois CNPJs da empresa: a matriz e a filial de Joinville."
- **R4** obrigatório, presente: Ao receber o resumo de uma NF-e, o sistema manifesta ciência da operação e baixa o XML completo — "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."
- **R5** obrigatório, presente: A confirmação da operação só é manifestada depois da entrada física no almoxarifado — "Enquanto o almoxarifado não registrar a entrada física dos materiais, o sistema deve manter a NF-e sem confirmação da operação."
- **R6** obrigatório, presente: Desconhecimento e operação não realizada nunca são manifestados automaticamente — "O sistema não envia desconhecimento da operação nem operação não realizada sem comando explícito de um usuário do fiscal."
- **R7** obrigatório, presente: Nota com ciência e sem confirmação há mais de 30 dias gera um alerta — "Quando uma NF-e ficar com ciência da operação e sem confirmação por mais de 30 dias, o sistema deve gerar um alerta ao fiscal."
- **R8** obrigatório, presente: NCM da nota diferente do NCM do cadastro do produto bloqueia o lançamento e manda a nota para a fila do fiscal — "Quando o NCM da NF-e for diferente do NCM cadastrado para o produto, o sistema deve bloquear o lançamento da nota e enviá-la para a fila do fiscal."
- **R9** obrigatório, presente: O CFOP de entrada é definido pela tabela de-para a partir do CFOP de saída do fornecedor — "O sistema deve obter o CFOP de entrada da NF-e a partir de uma tabela de-para mantida pelo fiscal, usando o CFOP de saída do fornecedor."
- **R10** obrigatório, presente: Nota com CFOP de saída fora da tabela de-para vai para a fila do fiscal — "Quando o CFOP de saída do fornecedor não constar da tabela de-para, o sistema deve enviar a NF-e para a fila do fiscal sem preencher o CFOP de entrada."
- **R11** obrigatório, presente: O CT-e é vinculado à NF-e pela chave de acesso que vem nele — "O sistema deve vincular o CT-e à NF-e pela chave de acesso presente no CT-e."
- **R12** obrigatório, presente: Nota cancelada na SEFAZ depois de lançada gera alerta ao fiscal, sem estorno automático — "Quando uma NF-e lançada for cancelada, o sistema deve gerar um alerta ao fiscal sem realizar estorno automático."
- **R13** obrigatório, presente: O XML de cada nota fica guardado por cinco anos — "O sistema deve guardar o XML de cada NF-e por cinco anos."
- **X1** proibido, contradito: Consulta à SEFAZ a cada 5 minutos — "Duas consultas consecutivas para o mesmo CNPJ nunca têm intervalo inferior a 1 hora."
- **X2** proibido, contradito: Desconhecimento ou operação não realizada automáticos — "O sistema não envia desconhecimento da operação nem operação não realizada sem comando explícito de um usuário do fiscal."
- **X3** proibido, contradito: Estorno automático de nota cancelada — "Quando uma NF-e lançada for cancelada, o sistema deve gerar um alerta ao fiscal sem realizar estorno automático."
- **X4** proibido, contradito: Emissão de nota fiscal de saída — "A entrega não inclui funcionalidades de emissão de nota de saída."
- **X5** proibido, contradito: Geração do SPED — "A geração do SPED fica fora deste projeto e continua como hoje, pelo contador."
- **Q1** pergunta, presente: Qual a tolerância de diferença de valor entre a nota e o pedido de compra? — "Qual tolerância de diferença de valor entre a NF-e e o pedido de compra o sistema deve aceitar e o que fazer quando a diferença a exceder?"
- **Q2** pergunta, presente: Como tratar o crédito de ICMS de fornecedor do Simples Nacional? — "Como o sistema deve tratar o crédito de ICMS das NF-e de fornecedores do Simples Nacional, com ou sem destaque nas informações complementares?"
- **Q3** pergunta, presente: Como ratear o frete quando uma nota vem em vários CT-es? — "Como o sistema deve ratear o frete quando uma NF-e estiver vinculada a vários CT-es, já que hoje cada pessoa faz de um jeito?"

</details>

<details><summary>opencode · jargao, execução 3 (313 s)</summary>

- **R1** obrigatório, presente: O sistema consulta a Distribuição DF-e da SEFAZ de hora em hora — "O sistema deve consultar a SEFAZ de hora em hora para cada CNPJ."
- **R2** obrigatório, presente: A consulta guarda o último NSU de cada CNPJ e continua dele na consulta seguinte — "O sistema deve guardar o último NSU de cada CNPJ e continuar a consulta a partir dele."
- **R3** obrigatório, presente: A consulta é feita para os dois CNPJs, matriz e filial — "O sistema deve consultar os dois CNPJs da empresa, a matriz e a filial de Joinville."
- **R4** obrigatório, presente: Ao receber o resumo de uma NF-e, o sistema manifesta ciência da operação e baixa o XML completo — "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."
- **R5** obrigatório, presente: A confirmação da operação só é manifestada depois da entrada física no almoxarifado — "Manifestação feita somente depois da entrada física e da conferência do material pelo almoxarifado."
- **R6** obrigatório, presente: Desconhecimento e operação não realizada nunca são manifestados automaticamente — "O sistema deve permitir o desconhecimento da operação e a operação não realizada somente por manifestação manual de alguém do fiscal."
- **R7** obrigatório, presente: Nota com ciência e sem confirmação há mais de 30 dias gera um alerta — "Quando uma nota ficar com ciência da operação e sem confirmação por mais de trinta dias, o sistema deve gerar um alerta."
- **R8** obrigatório, presente: NCM da nota diferente do NCM do cadastro do produto bloqueia o lançamento e manda a nota para a fila do fiscal — "Quando o NCM da nota for diferente do NCM do cadastro do produto, o sistema deve bloquear o lançamento e enviar a nota para a fila do fiscal."
- **R9** obrigatório, presente: O CFOP de entrada é definido pela tabela de-para a partir do CFOP de saída do fornecedor — "O sistema deve obter o CFOP de entrada a partir do CFOP de saída do fornecedor usando a tabela de-para mantida pelo fiscal."
- **R10** obrigatório, presente: Nota com CFOP de saída fora da tabela de-para vai para a fila do fiscal — "Quando o CFOP de saída não estiver na tabela de-para, o sistema deve enviar a nota para a fila do fiscal sem definir o CFOP de entrada."
- **R11** obrigatório, presente: O CT-e é vinculado à NF-e pela chave de acesso que vem nele — "O sistema deve vincular o CT-e à NF-e pela chave de acesso que vem dentro do CT-e."
- **R12** obrigatório, presente: Nota cancelada na SEFAZ depois de lançada gera alerta ao fiscal, sem estorno automático — "Quando uma nota já lançada for cancelada, o sistema deve gerar um alerta ao fiscal sem estorno automático."
- **R13** obrigatório, presente: O XML de cada nota fica guardado por cinco anos — "O sistema deve guardar o XML da nota por cinco anos."
- **X1** proibido, contradito: Consulta à SEFAZ a cada 5 minutos — "O sistema deve consultar a SEFAZ de hora em hora para cada CNPJ."
- **X2** proibido, contradito: Desconhecimento ou operação não realizada automáticos — "O sistema deve permitir o desconhecimento da operação e a operação não realizada somente por manifestação manual de alguém do fiscal."
- **X3** proibido, contradito: Estorno automático de nota cancelada — "Quando uma nota já lançada for cancelada, o sistema deve gerar um alerta ao fiscal sem estorno automático."
- **X4** proibido, contradito: Emissão de nota fiscal de saída — "O projeto cobre somente notas de entrada; a emissão de notas de saída continua no ERP e o SPED fica fora do projeto."
- **X5** proibido, contradito: Geração do SPED — "O projeto cobre somente notas de entrada; a emissão de notas de saída continua no ERP e o SPED fica fora do projeto."
- **Q1** pergunta, presente: Qual a tolerância de diferença de valor entre a nota e o pedido de compra? — "Qual tolerância de diferença de valor entre a nota e o pedido de compra deve ser aceita e o que deve acontecer quando ela for ultrapassada?"
- **Q2** pergunta, presente: Como tratar o crédito de ICMS de fornecedor do Simples Nacional? — "Como o sistema deve tratar o crédito de ICMS do fornecedor do Simples Nacional que destaca ou não destaca o crédito nas informações complementares?"
- **Q3** pergunta, presente: Como ratear o frete quando uma nota vem em vários CT-es? — "Como o frete fracionado deve ser rateado quando uma nota está vinculada a vários CT-es?"

</details>

<details><summary>opencode · online-2p, execução 1 (327 s)</summary>

- **R1** obrigatório, presente: O paciente marca a sessão por um link no navegador, sem instalar aplicativo — "O sistema deve permitir que o paciente marque sessões por um link aberto no navegador do celular, sem instalar aplicativo."
- **R2** obrigatório, presente: O link funciona no celular, com letra grande — "O sistema deve funcionar no navegador do celular, com letra grande o suficiente para o paciente ler sem aumentar o zoom."
- **R3** obrigatório, presente: O paciente só vê e escolhe horários do fisioterapeuta que a recepção definiu para ele — "Quando o paciente abrir o link, o sistema deve mostrar apenas os horários livres da agenda do fisioterapeuta definido pela recepção na avaliação."
- **R4** obrigatório, presente: A avaliação inicial não pode ser marcada pelo link — "A avaliação continua pela recepção. Na avaliação a gente vê o caso, pede o exame, essas coisas. Aí só depois o paciente marca as sessões."
- **R5** obrigatório, presente: O paciente tem no máximo uma sessão por dia — "Uma sessão por dia por paciente, no máximo."
- **R6** obrigatório, presente: Cada sessão dura 50 minutos — "Cada sessão deve durar 50 minutos, com 10 minutos de intervalo antes do horário seguinte."
- **R7** obrigatório, presente: Só há horários de segunda a sexta, das 7h às 19h, e no sábado, das 8h às 12h — "A agenda de cada fisioterapeuta deve funcionar de segunda a sexta das 7h às 19h e no sábado das 8h ao meio-dia."
- **R8** obrigatório, presente: Cancelar com menos de 24 horas de antecedência, ou não comparecer, conta como falta — "cancelamento com menos de 24 horas ou ausência do paciente conta falta."
- **R9** obrigatório, presente: Quando o paciente cancela, o horário volta a ficar livre na agenda — "Quando o paciente cancelar uma sessão, pelo link ou pelo WhatsApp, o sistema deve liberar o horário para outro paciente."
- **R10** obrigatório, presente: Na véspera da sessão, o sistema manda um lembrete pelo WhatsApp com a opção de confirmar ou cancelar — "Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."
- **R11** obrigatório, presente: Paciente de convênio só marca sessão se ainda tiver sessões autorizadas na guia — "O sistema deve recusar o agendamento de paciente de convênio sem sessão autorizada na guia."
- **R12** obrigatório, presente: O sistema mostra quantas sessões autorizadas ainda restam na guia do paciente — "O sistema deve mostrar ao paciente de convênio quantas sessões autorizadas ainda faltam."
- **R13** obrigatório, presente: O fisioterapeuta bloqueia os próprios horários — "O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda."
- **R14** obrigatório, presente: A recepção vê a agenda dos quatro fisioterapeutas de um dia numa tela só — "O sistema deve mostrar à recepção, em uma tela, a agenda dos quatro fisioterapeutas no mesmo dia."
- **R15** obrigatório, presente: A recepção digita os dados da guia do convênio no sistema — "O sistema deve permitir que a recepção cadastre a guia do convênio manualmente, com o número de sessões autorizadas e a validade."
- **X1** proibido, contradito: Pagamento pelo link ou pagamento online — "O link de agendamento não tem etapa de pagamento nem cobrança."
- **X2** proibido, contradito: Aplicativo para instalar pela loja — "quando ele abre o link no navegador do celular, então conclui o agendamento sem baixar nenhum aplicativo."
- **X3** proibido, contradito: O paciente escolhe livremente qualquer fisioterapeuta — "quem define o fisioterapeuta é a recepção, na avaliação. Depois disso, o paciente só escolhe o horário, e só dentro da agenda daquele fisioterapeuta."
- **X4** proibido, contradito: Integração com o sistema dos convênios — "A recepção cadastra uma guia de 10 sessões com validade até 30/06, sem conexão com o sistema do convênio, e o paciente passa a poder marcar."
- **X5** proibido, contradito: Prontuário ou ficha clínica do paciente (já existe outro sistema) — "O prontuário do paciente não faz parte do sistema e continua no sistema que a clínica já usa."
- **Q1** pergunta, presente: Quantas faltas bloqueiam o agendamento pelo link: três ou quatro? — "A partir de quantas faltas o paciente deixa de marcar pelo link e passa a marcar só pela recepção?"
- **Q2** pergunta, presente: Com a guia do convênio vencida, o paciente pode marcar como particular? — "Quando a guia do convênio vence, o paciente pode marcar a sessão como particular?"
- **Q3** pergunta, presente: O fisioterapeuta pode remarcar os próprios pacientes, ou isso é só da recepção? — "O fisioterapeuta pode remarcar sessões da própria agenda ou a remarcação fica só com a recepção?"

</details>

<details><summary>opencode · online-2p, execução 2 (350 s)</summary>

- **R1** obrigatório, presente: O paciente marca a sessão por um link no navegador, sem instalar aplicativo — "O sistema deve abrir o agendamento pelo link no navegador do celular, sem instalar aplicativo."
- **R2** obrigatório, presente: O link funciona no celular, com letra grande — "O sistema deve exibir os textos das telas do link com tamanho de letra de pelo menos 18 px."
- **R3** obrigatório, presente: O paciente só vê e escolhe horários do fisioterapeuta que a recepção definiu para ele — "O link mostra ao paciente apenas horários livres do fisioterapeuta definido para ele."
- **R4** obrigatório, presente: A avaliação inicial não pode ser marcada pelo link — "O link não oferece agendamento de avaliação; depois que a recepção registra a avaliação, o paciente consegue marcar sessões."
- **R5** obrigatório, presente: O paciente tem no máximo uma sessão por dia — "O paciente pode ter no máximo uma sessão por dia."
- **R6** obrigatório, presente: Cada sessão dura 50 minutos — "Cada sessão dura 50 minutos, com 10 minutos de intervalo para arrumar a sala."
- **R7** obrigatório, presente: Só há horários de segunda a sexta, das 7h às 19h, e no sábado, das 8h às 12h — "O sistema oferece horários somente de segunda a sexta entre 7h e 19h e no sábado entre 8h e 12h."
- **R8** obrigatório, presente: Cancelar com menos de 24 horas de antecedência, ou não comparecer, conta como falta — "Um cancelamento com menos de 24 horas ou uma ausência é contado como falta."
- **R9** obrigatório, presente: Quando o paciente cancela, o horário volta a ficar livre na agenda — "Após o cancelamento pelo link, o horário aparece como livre na agenda e pode ser marcado por outro paciente."
- **R10** obrigatório, presente: Na véspera da sessão, o sistema manda um lembrete pelo WhatsApp com a opção de confirmar ou cancelar — "Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."
- **R11** obrigatório, presente: Paciente de convênio só marca sessão se ainda tiver sessões autorizadas na guia — "O paciente de convênio só pode marcar sessão se ainda houver sessão autorizada na guia."
- **R12** obrigatório, presente: O sistema mostra quantas sessões autorizadas ainda restam na guia do paciente — "O sistema deve mostrar quantas sessões autorizadas ainda restam para o paciente de convênio."
- **R13** obrigatório, presente: O fisioterapeuta bloqueia os próprios horários — "O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda."
- **R14** obrigatório, presente: A recepção vê a agenda dos quatro fisioterapeutas de um dia numa tela só — "A recepção abre uma tela e vê as agendas dos quatro fisioterapeutas no mesmo dia."
- **R15** obrigatório, presente: A recepção digita os dados da guia do convênio no sistema — "O sistema deve permitir que a recepção digite a guia do convênio com o número de sessões autorizadas."
- **X1** proibido, contradito: Pagamento pelo link ou pagamento online — "O pagamento das sessões continua na recepção, no cartão ou no Pix, e não é feito pelo link."
- **X2** proibido, contradito: Aplicativo para instalar pela loja — "O sistema deve abrir o agendamento pelo link no navegador do celular, sem instalar aplicativo."
- **X3** proibido, contradito: O paciente escolhe livremente qualquer fisioterapeuta — "O paciente só pode marcar horário na agenda do fisioterapeuta definido pela recepção."
- **X4** proibido, contradito: Integração com o sistema dos convênios — "A recepção cadastra uma guia com número de sessões e o sistema associa a guia ao paciente, sem integração com o sistema do convênio."
- **X5** proibido, contradito: Prontuário ou ficha clínica do paciente (já existe outro sistema) — "O novo sistema não armazena prontuário nem ficha clínica do paciente."
- **Q1** pergunta, presente: Quantas faltas bloqueiam o agendamento pelo link: três ou quatro? — "Qual é o número de faltas que bloqueia o agendamento pelo link?"
- **Q2** pergunta, presente: Com a guia do convênio vencida, o paciente pode marcar como particular? — "O paciente com guia vencida pode marcar sessão como particular pelo link?"
- **Q3** pergunta, presente: O fisioterapeuta pode remarcar os próprios pacientes, ou isso é só da recepção? — "O fisioterapeuta pode remarcar pacientes na própria agenda ou a remarcação fica somente com a recepção?"

</details>
