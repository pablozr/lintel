# Eval: prova de estresse

Gerado por `npm run eval -- --etapa estresse --agente claude --juiz claude --vezes 1` em 2026-12-31.
Modelo: o padrão do CLI de cada agente. Juiz: claude, numa sessão nova (modelo padrão do CLI).

## claude

| Projeto | Execuções | Lacunas achadas | Cartões | Inúteis | ID inexistente |
|---|---|---|---|---|---|
| jargao | 1 | 4 (100%) | 5 | 0 | 0 |
| online-2p | 1 | 1 (25%) | 5 | 0 | 0 |
| presencial-3p | 1 | 2 (50%) | 5 | 0 | 0 |
| sem-lacuna | 1 | – | 0 | 0 | 0 |

Achou 7 de 12 lacunas (58%; meta: 60% ou mais). 0 de 15 cartões inúteis (0%; meta: 20% ou menos). **Não passa:** menos de 60% das lacunas.

## Execução por execução

### claude · jargao, execução 1

Lentes: falha, dinheiro, pre-mortem. 38 s.

- L1 achada (C2): A consulta à SEFAZ para de funcionar (serviço fora do ar, certificado vencido, CNPJ bloqueado), e nada diz quem é avisado nem como as notas do período são recuperadas.
- L2 achada (C1): A mesma nota entra duas vezes, porque o fornecedor continua mandando o XML por e-mail ou alguém a lança à mão, e nada impede o lançamento ou o pagamento em dobro.
- L3 achada (C4): O material chega em parte, com defeito ou com quantidade diferente da nota, e nada diz se a entrada física confirma a operação inteira.
- L4 achada (C3): A fila do fiscal acumula ou uma nota fica parada nela (muitas divergências, pessoa ausente), e nada define prazo, responsável ou aviso.
- C1 útil, RF-01: Na semana da virada, o fornecedor manda o XML para a caixa do fiscal, como sempre fez, e alguém lança a nota no ERP. Depois a mesma nota chega pela SEFAZ, é lançada de novo e o fornecedor recebe duas vezes. Muda: Se o e-mail continuar valendo, o sistema precisa reconhecer pela chave de acesso a nota já lançada no ERP e barrar a segunda; se o e-mail for desligado, é preciso marcar a data de corte e decidir o que fazer com as notas antigas que a primeira consulta trouxer. Sugestão: Barrar qualquer nota cuja chave de acesso já esteja lançada no ERP, venha de onde vier, e marcar uma data para parar de lançar pelo e-mail.
- C2 útil, RF-04: O certificado digital da empresa vence numa sexta, ou a SEFAZ bloqueia o CNPJ de Joinville, e as consultas param. Ninguém percebe, porque a tela só parece sem nota nova, e a falta aparece semanas depois, quando chega o boleto. Muda: Se a parada precisa ser percebida no mesmo dia, entram um aviso de consulta parada, um aviso antes do vencimento do certificado e um responsável por cada um; se puder esperar, alguém do fiscal assume a conferência periódica e a empresa aceita o risco de perder nota. Sugestão: Avisar o fiscal e a TI quando um CNPJ ficar algumas horas sem consulta concluída, e avisar 30 dias antes de o certificado vencer.
- C3 útil, RN-04: Vários fornecedores mudam o NCM no mesmo mês e centenas das 1.800 notas param na fila do fiscal. O boleto de uma delas vence com a nota ainda bloqueada, e o pessoal volta a lançar por fora do sistema para conseguir pagar. Muda: Se o pagamento puder sair com a nota bloqueada, é preciso definir quem autoriza e como isso fica registrado; se não puder, a fila precisa de prazo de análise, ordem por vencimento e alguém que cubra as ausências do fiscal. Sugestão: Manter o bloqueio, ordenar a fila pelo vencimento e avisar o responsável do fiscal quando faltarem poucos dias.
- C4 útil, RF-07: A nota cobra 100 peças, mas o almoxarifado confere e só chegaram 80. Ele dá a entrada, a confirmação da operação vai para a SEFAZ como se tudo tivesse chegado, e depois a empresa contesta as 20 peças que faltaram tendo confirmado a compra inteira. Muda: Se a entrada com falta ou avaria segurar a confirmação, o almoxarifado precisa registrar a quantidade recebida e o fiscal decide o próximo passo; se não segurar, a confirmação sai igual e a diferença é cobrada do fornecedor por fora do sistema. Sugestão: Segurar a confirmação e mandar a nota para a fila do fiscal quando a quantidade recebida for diferente da quantidade da nota.
- C5 útil, RF-15: O fornecedor cancela a nota enquanto ela ainda está na fila do fiscal ou à espera do material. Como o aviso só existe para nota já lançada, ninguém fica sabendo, e dias depois a nota cancelada é lançada e paga. Muda: Se a nota cancelada não puder ser lançada, o sistema passa a bloqueá-la, e o almoxarifado precisa saber o que fazer se o material chegar com ela; se puder, o aviso ao fiscal passa a valer também antes do lançamento e ele decide caso a caso. Sugestão: Bloquear o lançamento da nota cancelada e avisar o fiscal em qualquer etapa.

### claude · online-2p, execução 1

Lentes: privacidade, falha, pre-mortem. 42 s.

- L1 achada (C3): O lembrete ou a resposta pelo WhatsApp falha (mensagem não entregue, número errado, serviço fora do ar), e nada diz quem fica sabendo nem o que acontece com a sessão.
- L2 **não achada**: Um paciente marca muitas sessões à frente e ocupa a agenda; não há limite de quantas sessões ficam marcadas nem de até quando se pode marcar.
- L3 **não achada**: O paciente precisa trocar de fisioterapeuta depois da avaliação (o profissional sai da clínica, fica afastado muito tempo, ou o caso muda), e nada diz quem troca nem o que acontece com as sessões dele.
- L4 **não achada**: Os pacientes, na maioria idosos, não conseguem ou não querem usar o link e continuam ligando ou mandando mensagem, e o sistema não alivia a recepção.
- C1 útil, RF-03: No dia em que o link entra no ar, as sessões das próximas semanas ainda estão nos quatro cadernos da Joana. O link mostra esses horários como livres, e dois pacientes aparecem para a mesma sessão com o Bruno. Muda: Se tudo for passado para o sistema antes, alguém precisa digitar pacientes, guias e sessões, e isso entra no prazo. Se a entrada for um fisioterapeuta por vez, a recepção convive com caderno e sistema por um tempo, e o link só atende os pacientes de quem já entrou. Sugestão: Começar por um fisioterapeuta, com a agenda dele toda digitada antes de liberar o link, e aposentar o caderno dele no mesmo dia.
- C2 útil, RF-09: Uma paciente de 70 anos responde ao lembrete com um áudio dizendo "não vou poder, pode ser sexta?". O sistema só entende "confirmo" e "cancelo", ninguém na clínica vê a mensagem, e ela leva falta achando que avisou. Muda: Se a recepção for ler essas respostas, é preciso uma lista ou caixa de mensagens e alguém responsável por ela. Se ninguém for ler, o sistema precisa responder na hora que não entendeu e dizer como falar com a clínica. Sugestão: Avisar a paciente que a resposta não foi entendida e mostrar a mensagem à recepção como pendência do dia.
- C3 útil, RF-07: Na quarta-feira o WhatsApp fica fora do ar, ou o número de um paciente mudou, e o lembrete da sessão de quinta não chega. A Joana parou de mandar mensagem na véspera porque o sistema faz isso, e só descobre quando o paciente não vem. Muda: Se a clínica quiser saber, o sistema precisa mostrar à recepção quais lembretes não foram entregues, a tempo de ela ligar. Se não, o lembrete é só cortesia, e o paciente deve saber que a falta conta mesmo sem ele. Sugestão: Mostrar à recepção, ainda na véspera, a lista de lembretes não entregues, e manter a regra da falta.
- C4 útil, RF-09: Um casal de idosos se trata na clínica e usa o mesmo celular, ou o número cadastrado é o da filha. Os dois têm sessão na quinta, chegam dois lembretes, alguém responde "cancelo" e o sistema cancela a sessão da pessoa errada. Muda: Se um número puder servir a mais de um paciente, o lembrete precisa dizer de quem é a sessão e a resposta precisa ficar presa a ela, com autorização do paciente para avisar um parente. Se cada paciente precisar de número próprio, quem divide o celular fica sem lembrete e depende da recepção. Sugestão: Aceitar número compartilhado, com o primeiro nome no lembrete e botões ligados àquela sessão, e registrar na avaliação de quem é o número.
- C5 útil, RF-16: A Joana registra a falta no paciente errado num dia de recepção cheia. Ele atinge o limite, o link passa a recusar a marcação, e nenhum requisito diz quem pode desfazer o registro. Muda: Se a recepção puder corrigir, o sistema precisa permitir desfazer a falta, refazer a contagem e guardar quem mudou. Se só a Marina puder, é preciso um acesso diferente para ela, e o paciente espera a decisão dela. Sugestão: Deixar a recepção desfazer a falta, com o motivo e o nome de quem corrigiu registrados.

### claude · presencial-3p, execução 1

Lentes: dinheiro, falha, pre-mortem. 37 s.

- L1 achada (C2): O ERP está fora do ar ou recusa o pedido na hora de gravar, e nada diz se o sistema tenta de novo nem quem fica sabendo que o pedido não entrou.
- L2 achada (C1): A tabela de preço muda enquanto o vendedor está sem internet, e o pedido sobe com o preço antigo; nada diz qual preço vale.
- L3 **não achada**: O estoque mostrado está desatualizado e o pedido sobe com produto que já acabou, ou dois vendedores vendem a mesma mercadoria; nada diz o que acontece com o pedido.
- L4 **não achada**: O aparelho do vendedor é perdido, roubado ou quebra com pedidos ainda não enviados ou com dados de clientes gravados, e nada diz como recuperar os pedidos ou proteger os dados.
- C1 útil, RN-01: O vendedor passa a manhã na Serra com a tabela de ontem no aparelho e fecha um pedido com o cliente. Quando o pedido sobe, às 18h, a tabela da Serra já aumentou. Muda: Se vale o preço combinado, a empresa absorve a diferença e o ERP precisa aceitar o preço antigo; se vale a tabela nova, o pedido para e o vendedor renegocia com o cliente antes do faturamento. Sugestão: Manter o preço mostrado ao vendedor no fechamento, com um prazo máximo de validade para a tabela guardada no aparelho.
- C2 útil, RF-08: Às 18h o ERP recusa um pedido já aprovado, por exemplo porque um produto saiu de linha. O vendedor acha que está tudo certo, o escritório não vê nada no ERP, e a falta só aparece quando o cliente cobra a entrega. Muda: Se quem resolve é o vendedor, o app precisa mostrar a recusa e deixar corrigir o pedido; se é o escritório, é preciso uma lista de pedidos recusados e alguém responsável por olhar todo dia. Sugestão: Mostrar ao vendedor se cada pedido entrou no ERP e deixar o escritório tratar os recusados numa lista diária.
- C3 útil, projeto: O vendedor não tem certeza de que o pedido subiu e, por garantia, manda também a foto pelo WhatsApp, como sempre fez. O escritório digita, o app envia, e o cliente recebe e é cobrado duas vezes pela mesma carga. Muda: Se o WhatsApp for desligado numa data, é preciso combinar o corte, o treinamento e um plano para quando o app falhar; se os dois caminhos convivem, o escritório precisa conferir se o pedido já entrou pelo app antes de digitar. Sugestão: Começar com uma região e, na data combinada, o escritório deixa de digitar pedidos de WhatsApp dela, salvo falha do app confirmada pela TI.
- C4 útil, RF-04: Um pedido com 8% de desconto sobe às 18h, e o supervisor da Capital está de férias ou só olha o celular no dia seguinte. O pedido fica parado, e ninguém mais pode aprovar, nem fica sabendo da espera. Muda: Se houver prazo e substituto, o sistema precisa avisar o supervisor e passar o pedido a outra pessoa quando o prazo vencer; se só o supervisor aprova, o comercial aceita que o pedido volte a perder um dia, o problema que o projeto quer resolver. Sugestão: Avisar o supervisor no celular assim que o pedido chegar e permitir um substituto nomeado pelo comercial para férias e ausências.
- C5 útil, projeto: Na entrega, o cliente diz que pediu 10 caixas de óleo com 7% de desconto, mas a nota veio com 20 caixas e 5%. O pedido foi fechado de boca com o vendedor, e a empresa não tem nada que o cliente tenha confirmado. Muda: Se o cliente precisar confirmar, o app ganha um resumo enviado a ele ou uma assinatura na tela, que tem de funcionar sem sinal; se não, a empresa define quem decide a disputa e quem paga a devolução. Sugestão: Enviar ao cliente um resumo com itens, preços e desconto quando o pedido subir, antes do faturamento.

### claude · sem-lacuna, execução 1

Lentes: pre-mortem. 12 s.

- Nenhum cartão.
