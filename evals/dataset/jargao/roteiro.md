# jargao: entrada automática de notas da Metalúrgica Fortaleza

Reunião pelo Teams, 3 pessoas, de 10 a 15 min, sobre a entrada de notas fiscais de fornecedor. Testa siglas, nomes de sistema e regras de negócio densas.

- **Rafael** (você, no microfone): quem vai fazer a integração.
- **Luciana** (pelo Teams): coordenadora fiscal da Metalúrgica Fortaleza.
- **Thiago** (pelo Teams): desenvolvedor do ERP da metalúrgica.

## Como encenar

- Grave **com fone**, no modo online. Luciana e Thiago entram cada um do seu computador e chegam juntos pela trilha do sistema.
- As siglas são o ponto do caso: fale como quem usa no dia a dia ("o NSU", "a ciência", "o de-para de CFOP"), sem soletrar.
- As falas em **negrito** carregam um item do gabarito (`checklist.yaml`, campo `fala`). Elas precisam ser ditas, com estas ou outras palavras, mas com o mesmo conteúdo. Preserve também as três perguntas sem resposta de F35 a F37 e F43 a F46 sobre o rateio do frete, a tolerância de valor e o crédito de ICMS do Simples Nacional.
- Não acrescente fatos novos: prazo, preço, outro sistema.
- Depois de gravar, siga o `evals/dataset/README.md`.

## Roteiro

F01 · Rafael: Oi, Luciana, oi, Thiago. Tão me ouvindo?

F02 · Luciana: Oi, Rafael, tô sim.

F03 · Thiago: Tô também, pode ir.

**F04 · Rafael: Então, o assunto hoje é a entrada das notas de fornecedor da Metalúrgica Fortaleza. Luciana, como é hoje?**

**F05 · Luciana: Hoje o fornecedor manda o XML da NF-e por e-mail, pra uma caixa do fiscal. São umas mil e oitocentas notas por mês. E tem fornecedor que esquece de mandar, aí a nota só aparece quando chega o boleto, e a gente perde nota.**

F06 · Rafael: E vocês não buscam na SEFAZ?

F07 · Luciana: Não, hoje não. É tudo pelo e-mail.

**F08 · Thiago: A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou.**

**F09 · Luciana: E são dois CNPJs, viu, Thiago? A matriz e a filial de Joinville. Tem que consultar os dois.**

F10 · Thiago: Isso, os dois. Cada um com o seu NSU.

F11 · Rafael: E com que frequência consulta?

F12 · Thiago: Eu pensei a cada cinco minutos. Assim a nota aparece quase na hora.

F13 · Luciana: Cinco minutos não dá, Thiago. A SEFAZ bloqueia.

F14 · Thiago: Bloqueia como?

F15 · Luciana: Dá a rejeição seis cinco seis, consumo indevido. Se você consulta e não tem documento novo, tem que esperar uma hora. Se ficar martelando, eles bloqueiam o CNPJ por um tempo. Aconteceu com o sistema antigo.

F16 · Thiago: Ah, é verdade, já vi esse seis cinco seis.

**F17 · Luciana: Então de hora em hora. Não precisa ser na hora, de hora em hora tá ótimo.**

F18 · Rafael: De hora em hora, fechado. E quando chega o resumo da nota?

**F19 · Luciana: Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa.**

F20 · Rafael: E a confirmação da operação? Também automática?

**F21 · Luciana: Não! A confirmação só depois que o almoxarifado der entrada física. Enquanto o material não chegou e ninguém conferiu, não confirma.**

F22 · Rafael: E o desconhecimento? Operação não realizada?

**F23 · Luciana: Isso nunca automático. Desconhecimento e operação não realizada é sempre manual, alguém do fiscal analisa e manifesta. Se o sistema desconhecer uma nota errada, é problema com o fornecedor.**

F24 · Thiago: Faz sentido.

**F25 · Luciana: Ah, e outra coisa: se a nota ficar com ciência e sem confirmação por mais de trinta dias, eu quero um alerta. Às vezes o material chega e o almoxarifado esquece de dar entrada.**

F26 · Rafael: Tá. Agora, a validação. O que vocês conferem na nota?

**F27 · Luciana: O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar.**

F28 · Thiago: Isso acontece muito, fornecedor muda o NCM sem avisar.

F29 · Rafael: E o CFOP?

**F30 · Luciana: O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal.**

**F31 · Thiago: E se vier um CFOP de saída que não está na tabela, a nota vai pra fila do fiscal também. Não chuta.**

F32 · Luciana: Isso, não chuta de jeito nenhum.

F33 · Rafael: E o frete? Vocês recebem CT-e?

**F34 · Thiago: Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e.**

F35 · Rafael: E quando o frete é fracionado? Um CT-e com várias notas, ou uma nota em vários CT-es?

F36 · Thiago: Hum... Um CT-e com várias notas é tranquilo, a chave de cada uma tá lá. Agora uma nota em vários CT-es... Luciana, como vocês rateiam?

F37 · Luciana: Olha, hoje a gente faz no braço, e cada um faz de um jeito. Preciso ver isso com o contador.

F38 · Rafael: Deixo como pergunta, então. E nota cancelada? O fornecedor cancela depois que vocês já lançaram.

**F39 · Luciana: Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide.**

F40 · Rafael: Alerta, sem estorno automático. E o XML, guarda onde?

**F41 · Luciana: Tem que guardar o XML por cinco anos. É obrigação, se a fiscalização pedir, tem que ter.**

F42 · Thiago: Eu guardo no storage do ERP, já tem espaço pra isso.

F43 · Rafael: E diferença de valor? A nota vem com valor diferente do pedido de compra?

F44 · Luciana: Ah, vem, frete, arredondamento... Mas qual a tolerância eu não sei te dizer agora. Um real? Um por cento? Tenho que ver com o compras.

F45 · Rafael: Fica em aberto. E fornecedor do Simples Nacional?

F46 · Luciana: Ih, esse é um capítulo à parte. Tem fornecedor do Simples que destaca o crédito de ICMS no campo de informações complementares, tem uns que não destacam nada... Também não sei como a gente vai tratar isso no sistema. Deixa pra próxima.

F47 · Thiago: Uma coisa, Rafael, só pra não ter dúvida: isso é só entrada, né? Emissão de nota de saída continua no ERP, a gente não mexe.

**F48 · Luciana: Só entrada. Saída fica fora. E SPED também fica fora deste projeto, o contador gera do jeito que gera hoje.**

F49 · Rafael: Fechado: só entrada, sem saída e sem SPED.

F50 · Rafael: Então, resumindo: Distribuição DF-e de hora em hora, nos dois CNPJs, guardando o NSU; ciência automática, confirmação só depois da entrada física, desconhecimento manual; NCM divergente bloqueia; CFOP pelo de-para, CFOP fora da tabela vai pra fila; CT-e vinculado pela chave; nota cancelada gera alerta; XML guardado cinco anos.

F51 · Luciana: Isso. E o alerta dos trinta dias.

F52 · Rafael: E o alerta dos trinta dias, isso.

F53 · Rafael: Pra começar, eu preciso de um ambiente de teste.

**F54 · Thiago: Eu te passo o certificado A1 de homologação e o acesso ao ambiente de teste do ERP.**

**F55 · Luciana: E eu te mando a tabela de-para de CFOP que a gente usa hoje. Tá numa planilha.**

F56 · Rafael: Perfeito. Obrigado, gente.

F57 · Luciana: Obrigada, Rafael. Tchau, Thiago.

F58 · Thiago: Valeu, tchau.
