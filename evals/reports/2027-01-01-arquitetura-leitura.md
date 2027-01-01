# Decisão em ordem neutra: resultado

Critério: [`2027-01-01-arquitetura-criterio.md`](2027-01-01-arquitetura-criterio.md), escrito antes da rodada. Saídas: [linha de base](2027-01-01-arquitetura-base.md) e [versão nova](2027-01-01-arquitetura.md). Foram só essas duas rodadas, as duas completas, com o modelo `claude-opus-5-6` e os requisitos de `2026-12-22-arquitetura/requisitos`.

## A versão nova não piorou (AC6)

| | Linha de base | Versão nova |
|---|---|---|
| Execuções que passam | 9 de 9 | 9 de 9 |
| Rastreio médio e pior | 100% e 100% | 100% e 100% |
| Problema na checagem do app ou na constituição | 0 | 0 |
| Execuções com rodada de correção | 0 | 0 |
| Debates com versão nova válida | 3 de 3 | 3 de 3 |
| Decisões | 73 | 71 |

As duas bateram no teto. O eval mostra que nada quebrou; não mostra se a arquitetura ficou melhor ou um pouco pior. As rodadas correram em parte ao mesmo tempo, então os tempos não se comparam.

## "Mudaria se" cita o projeto (AC7)

**19 de 71 genéricas (27%).** A parada era metade ou mais: não bateu. Para bater, outras 17 notas teriam de virar genéricas.

| Caso | Decisões | Específicas | Genéricas |
|---|---|---|---|
| jargao | 23 | 17 | 6 |
| online-2p | 24 | 16 | 8 |
| presencial-3p | 24 | 19 | 5 |

O erro se repete em dois assuntos que os requisitos não cobrem: login com a conta da empresa e onde o sistema fica hospedado. Ali o arquiteto escreve uma condição que dá para verificar, mas que serviria a outro projeto.

Quem leu e deu as notas é o mesmo agente que mudou a skill. Não é uma leitura independente.

## Posição da escolhida (AC4)

| Opções na decisão | 1ª | 2ª | 3ª |
|---|---|---|---|
| 2 (27 decisões) | 11 | 16 | – |
| 3 (44 decisões) | 20 | 16 | 8 |

A escolhida veio em primeiro em 31 de 71; por acaso, seriam perto de 28. Com três opções, ela ficou menos vezes em último (8, contra perto de 15 por acaso). A ordem é alfabética, calculada pelo código, então isso vem dos nomes das opções. São poucas decisões, e várias se repetem entre execuções do mesmo caso.

## Notas, frase a frase

### jargao-1

| Decisão | Nota | Mudaria se | Por que é genérica |
|---|---|---|---|
| D-01 | genérica | Se ninguém puder ser nomeado para acompanhar as notas técnicas da SEFAZ depois da entrega, a API paga de um intermediário passa a ganhar. | Âncora: nada no projeto fala de quem mantém a biblioteca; serve a qualquer sistema que fale com a SEFAZ. |
| D-02 | específica | Se a RN-01 deixar de exigir uma hora desde a última consulta vazia e sobrar só o ritmo da RF-04, o agendador do sistema operacional basta. |  |
| D-03 | específica | Se a RNF-02 for retirada, ou se o storage do ERP não tiver cópia de segurança, guardar o conteúdo dentro do PostgreSQL passa a ganhar. |  |
| D-04 | específica | Se a PA-11 definir que o fiscal manifesta por fora e a PA-09 que o lançamento também é feito por fora, restam só a ciência e a confirmação, e o envio direto pela rotina, com nova tentativa a cada rodada, basta. |  |
| D-05 | específica | Se o ambiente de teste do ERP mostrar que não há API para ler entrada física e produto, a leitura direta por uma visão liberada pelo ERP assume essa parte. |  |
| D-06 | específica | Se a equipe do ERP confirmar que ele aceita rotinas e telas próprias usando só PostgreSQL, como pede a C-01, o módulo dentro do ERP passa a ganhar, pois a D-05 deixa de ser necessária. |  |
| D-07 | específica | Se a resposta da PA-05 incluir o almoxarifado, que não usa o portal, o e-mail passa a ganhar para o alerta de 30 dias. |  |
| D-08 | genérica | Se Thiago confirmar que o fiscal já usa conta corporativa compatível com OpenID Connect (padrão de login único), o login único passa a ganhar. | Âncora: a conta da empresa não aparece nos requisitos nem na conversa; só os nomes são do projeto. |

### jargao-2

| Decisão | Nota | Mudaria se | Por que é genérica |
|---|---|---|---|
| D-01 | específica | Se Thiago confirmar que o ERP aceita telas e tarefas agendadas próprias e grava no PostgreSQL (C-01), o módulo dentro do ERP atende. Se o storage da RNF-02 já estiver na nuvem, a aplicação vai para lá. |  |
| D-02 | específica | Se a empresa aceitar entregar o certificado A1 a um terceiro e pagar a mensalidade, a API paga ganha. Com cerca de 1.800 notas por mês, mais os CT-es, a conta cai perto do plano de até 4.000 documentos da Focus NFe, de R$ 572. |  |
| D-03 | específica | Se a RF-04 passar de hora em hora para uma vez por dia, a espera de uma hora da RN-01 fica sempre cumprida, e o agendador do sistema operacional basta. |  |
| D-04 | específica | Se a PA-11 for respondida com "por fora do sistema" e a PA-04 com "alguém confirma na tela", só a ciência fica automática. Aí o envio direto atende a confirmação, e a ciência pode ser refeita na rodada seguinte. |  |
| D-05 | específica | Se a RNF-02 for retirada, guardar o XML dentro do PostgreSQL fica mais simples: um só backup e nenhuma cópia para conferir. |  |
| D-06 | específica | Se o ambiente de teste do ERP, prometido por Thiago, mostrar que não há API para lançar a nota, a troca de arquivos assume o lançamento. Se faltar API só para produto e entrada física, a leitura direta do banco cobre essa parte. |  |
| D-07 | genérica | Se Thiago confirmar que o fiscal já entra em outros sistemas por um provedor com OpenID Connect, como o Microsoft Entra, o login único ganha e o cadastro de senhas sai. | Âncora: a conta da empresa não aparece nos requisitos nem na conversa; só os nomes são do projeto. |

### jargao-3

| Decisão | Nota | Mudaria se | Por que é genérica |
|---|---|---|---|
| D-01 | genérica | Se Thiago disser que ninguém na equipe vai atualizar as bibliotecas a cada nota técnica da SEFAZ, a API fiscal contratada passa a ser a escolha. | Âncora: nada no projeto fala de quem mantém a biblioteca; serve a qualquer sistema que fale com a SEFAZ. |
| D-02 | específica | Se a RN-01 deixar de contar a hora a partir da última resposta e aceitar horário fixo, o timer do sistema operacional basta e a coluna de próxima rodada sai. |  |
| D-03 | específica | Se a PA-11 definir que o fiscal manifesta fora do sistema e a RF-05 deixar de exigir ciência automática, restam poucos envios e o envio no clique passa a bastar. |  |
| D-04 | específica | Se a RNF-02 deixar de exigir o storage do ERP, guardar o XML só no PostgreSQL passa a ser a escolha, com um backup só. |  |
| D-05 | específica | Se Thiago confirmar que o ERP não tem API para entrada física e cadastro de produtos, a leitura direta das tabelas, só para consulta, passa a ser a escolha. |  |
| D-06 | específica | Se a PA-09 definir que o lançamento continua sendo feito por uma pessoa na tela do ERP, a trava dentro do ERP passa a ser a escolha, para cumprir a RN-04. |  |
| D-07 | genérica | Se Thiago confirmar que os usuários do fiscal já têm conta no Microsoft Entra ou no Google Workspace, o login pela conta da empresa passa a ser a escolha. | Âncora: a conta da empresa não aparece nos requisitos nem na conversa; só os nomes são do projeto. |
| D-08 | genérica | Se Thiago informar que o ERP e o storage dele rodam em nuvem, a máquina virtual na mesma nuvem passa a ser a escolha. | Âncora: onde o ERP roda não está nos requisitos nem na conversa; serve a qualquer projeto com ERP. |

### online-2p-1

| Decisão | Nota | Mudaria se | Por que é genérica |
|---|---|---|---|
| D-01 | específica | Se a RF-13 passar a exigir que a recepção remarque arrastando sessões na tela, a aplicação no navegador com API separada passa a valer para a tela da recepção. |  |
| D-02 | específica | Se a RN-08 mudar e algum atendimento, como a avaliação, não couber em blocos de uma hora, a restrição de intervalos sem sobreposição passa a ser a escolha. |  |
| D-03 | específica | Se a resposta à PA-10 exigir que um link encaminhado não abra as sessões do paciente, o número do celular com código de uso único passa a ser a escolha. |  |
| D-04 | genérica | Se a clínica confirmar que a Joana e os quatro fisioterapeutas têm cada um a sua conta Google, a entrada com a conta Google passa a ser a escolha e as senhas saem do sistema. | Âncora: a conta da empresa não aparece nos requisitos nem na conversa; só os nomes são do projeto. |
| D-05 | genérica | Se a hospedagem da D-07 for trocada por uma que desliga a aplicação sem acessos, o agendador da hospedagem passa a dar a partida no envio. | Âncora: cita outra decisão do arquiteto, não algo do projeto. |
| D-06 | específica | Se a clínica exigir que o lembrete saia do mesmo número que a Joana já usa no aplicativo, um intermediário oficial que ofereça esse uso conjunto passa a ser a escolha. |  |
| D-07 | genérica | Se o jurídico da clínica aceitar por escrito os dados fora do Brasil, a plataforma gerenciada fora do Brasil passa a ser a escolha, com publicação mais simples. | Âncora: nenhum requisito nem fala trata de onde os dados ficam. |
| D-08 | específica | Se a PA-04 ou a PA-05 mostrar que o saldo vem pronto do convênio e não pode ser deduzido das sessões, guardar o total no cadastro passa a ser a escolha. |  |

### online-2p-2

| Decisão | Nota | Mudaria se | Por que é genérica |
|---|---|---|---|
| D-01 | específica | Se a RF-01 voltar a pedir o aplicativo de loja além do link, a API separada passa a ganhar, porque os dois usariam as mesmas regras. |  |
| D-02 | específica | Se a RN-08 passar a aceitar durações diferentes por fisioterapeuta, ou inícios fora da hora cheia, a restrição de intervalos sobrepostos passa a ganhar. |  |
| D-03 | específica | Se a clínica exigir que o lembrete saia do mesmo número que a recepção usa hoje no aplicativo, um provedor que seja parceiro da Meta e ofereça essa convivência passa a ganhar. |  |
| D-04 | específica | Se a RF-07 passar a pedir o lembrete exatas 24 horas antes, ou uma confirmação logo após a marcação, o processo contínuo com fila passa a ganhar. |  |
| D-05 | específica | Se a resposta da PA-10 exigir que um link encaminhado não abra a agenda de ninguém, o código de uso único passa a ganhar. |  |
| D-06 | genérica | Se a clínica confirmar que as cinco pessoas já têm conta Google individual, entrar com essa conta passa a ganhar e o sistema deixa de guardar senhas. | Âncora: a conta da empresa não aparece nos requisitos nem na conversa; só os nomes são do projeto. |
| D-07 | genérica | Se a clínica ou o jurídico dela exigir que os dados dos pacientes fiquem no Brasil, a AWS em São Paulo passa a ganhar. | Âncora: nenhum requisito nem fala trata de onde os dados ficam. |
| D-08 | específica | Se as respostas da PA-02, da PA-05 e da PA-06 fixarem a regra e a clínica pedir que a recepção altere os totais direto, sem corrigir sessões, os contadores gravados passam a ganhar. |  |

### online-2p-3

| Decisão | Nota | Mudaria se | Por que é genérica |
|---|---|---|---|
| D-01 | específica | Se a clínica disser que a avaliação não ocupa exatamente uma hora, ou se a RN-08 passar a ter sessões de durações diferentes, a restrição de intervalos sobrepostos entra no lugar. |  |
| D-02 | específica | Se a clínica voltar a pedir o aplicativo de loja, hoje excluído pela RF-01, as telas separadas com API passam a compensar, porque haveria dois clientes para as mesmas regras. |  |
| D-03 | genérica | Se a D-06 mudar para uma hospedagem que desliga a aplicação sem visitas, o agendador do provedor passa a disparar a mesma busca. | Âncora: cita outra decisão do arquiteto, não algo do projeto. |
| D-04 | específica | Se a Marina exigir que o lembrete saia do mesmo número que a Joana usa no celular, entra o provedor parceiro, depois de testar a ativação desse número. |  |
| D-05 | específica | Se a resposta à PA-10 for que um link encaminhado não pode abrir a agenda de ninguém, entra o celular com código de uso único. |  |
| D-06 | genérica | Se a clínica aceitar por escrito os dados na União Europeia, o Render em Frankfurt basta e exige menos configuração. Se ela definir um teto mensal abaixo do orçamento do Google, vale o servidor virtual. | Âncora: nenhum requisito nem fala trata de onde os dados ficam. |
| D-07 | genérica | Se a clínica confirmar que a recepção e os quatro fisioterapeutas têm conta Google individual administrada por ela, entrar com Google elimina as senhas do sistema. | Âncora: a conta da empresa não aparece nos requisitos nem na conversa; só os nomes são do projeto. |
| D-08 | específica | Se a resposta à PA-06 for que a recepção ajusta o saldo à mão, entra um saldo gravado por guia, com o registro de cada ajuste. |  |

### presencial-3p-1

| Decisão | Nota | Mudaria se | Por que é genérica |
|---|---|---|---|
| D-01 | específica | Se a C-01 passar a valer só para o servidor e aceitar um banco embutido no aparelho, o Room ganha, porque já traz busca e atualização parcial prontas. |  |
| D-02 | específica | Se a RF-02 aceitar que o vendedor abra o app para enviar, e a C-01 aceitar o armazenamento interno do navegador, o site instalável ganha por dispensar instalação e atualização em cada aparelho. |  |
| D-03 | específica | Se for decidido que a C-01 não alcança o banco interno de uma biblioteca, o WorkManager ganha, porque já traz as novas tentativas e o reagendamento prontos. |  |
| D-04 | específica | Se a resposta da PA-06 exigir que o vendedor veja o número do ERP no momento do envio, chamar o ERP na hora do recebimento ganha. |  |
| D-05 | específica | Se a resposta da PA-01 for recusar o pedido de cliente bloqueado e a empresa exigir o bloqueio do instante do envio, a consulta direta ganha para os títulos, desde que a API a ofereça. |  |
| D-06 | específica | Se a PA-10 confirmar que os supervisores usam o mesmo Android e a empresa pedir aviso na hora em que o pedido chega, o perfil dentro do app ganha. |  |
| D-07 | específica | Se a resposta da PA-07 for que os 22 vendedores e os supervisores já têm conta corporativa, o login por ela ganha e a senha própria sai. |  |
| D-08 | genérica | Se o responsável pelo ERP informar que a API só pode ser acessada na rede interna e não liberar uma VPN, o servidor dentro da empresa ganha. | Âncora: o acesso à rede do ERP não está nos requisitos nem na conversa; serve a qualquer projeto com ERP. |

### presencial-3p-2

| Decisão | Nota | Mudaria se | Por que é genérica |
|---|---|---|---|
| D-01 | específica | Se a RF-02 aceitar que o envio só aconteça quando o vendedor abrir a aplicação, a PWA passa a servir e dispensa instalar e distribuir o app. |  |
| D-02 | específica | Se a C-01 passar a valer só para o servidor, o Room ganha, porque é o que o Android recomenda para conjuntos grandes de dados locais. |  |
| D-03 | específica | Se a C-01 liberar o banco interno de bibliotecas no aparelho, o WorkManager ganha, por ser a biblioteca do Android para trabalho persistente. |  |
| D-04 | específica | Se o teste na homologação do ERP mostrar que a API responde com os 22 enviando juntos e a empresa exigir o número do ERP na hora, a chamada dentro da requisição ganha. |  |
| D-05 | específica | Se a Patrícia exigir, ao responder a PA-01, que o bloqueio reflita o título do ERP no instante em que o pedido sobe, a consulta ao vivo ganha para essa checagem. |  |
| D-06 | específica | Se a PA-10 confirmar que todo supervisor usa o Android da empresa e for pedido aviso de pedido parado, as telas no app ganham. |  |
| D-07 | específica | Se a resposta da PA-07 for que vendedores e supervisores já têm conta corporativa e devem usá-la, um provedor de identidade ganha. |  |
| D-08 | genérica | Se o Diego confirmar que a API do ERP só responde na rede interna e a empresa recusar uma VPN, o servidor dentro da empresa ganha. | Âncora: o acesso à rede do ERP não está nos requisitos nem na conversa; serve a qualquer projeto com ERP. |

### presencial-3p-3

| Decisão | Nota | Mudaria se | Por que é genérica |
|---|---|---|---|
| D-01 | genérica | Se a resposta da PA-10 for que o supervisor usa iPhone, as telas de aprovação viram um site, e o app nativo fica só com o vendedor. | Troca: o app nativo continua sendo a escolha para o vendedor, que é de quem a pergunta fala. |
| D-02 | específica | Se a C-01 passar a valer só para o servidor, o banco embutido do Android com Room ganha, porque traz busca, índices e transações prontos. |  |
| D-03 | específica | Se a resposta da PA-06 exigir o pedido no ERP poucos segundos depois de o sinal voltar, o serviço sempre ativo ganha. |  |
| D-04 | genérica | Se o vendedor precisar ver na tela o número gerado pelo ERP ao enviar, gravar dentro da requisição ganha e a fila sai. | Âncora: nenhum requisito nem fala pede o número do ERP na tela. |
| D-05 | específica | Se o estoque deixar de ser o da última sincronização (RF-07) e precisar ser o do instante do envio, consultar o ERP ganha para esse dado. |  |
| D-06 | específica | Se a resposta da PA-09 for que o app não pode decidir o bloqueio com dados da última sincronização, o bloqueio passa a ser conferido só na API. |  |
| D-07 | genérica | Se a TI disser que a API do ERP só atende na rede interna e não pode ser exposta com segurança, o servidor dentro da empresa ganha. | Âncora: o acesso à rede do ERP não está nos requisitos nem na conversa; serve a qualquer projeto com ERP. |
| D-08 | específica | Se a resposta da PA-07 for que todos já têm conta corporativa Microsoft ou Google, o provedor externo ganha. |  |
