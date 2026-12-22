# 0001. Construir uma aplicação só, com telas e rotinas de fundo

Estado: aceita  
Data: 2026-12-22

## Contexto

A empresa recebe cerca de 1.800 notas de fornecedor por mês, em dois CNPJs: a matriz e a filial de Joinville. O sistema precisa de telas para o fiscal e o almoxarifado e de rotinas que rodam sem usuário, como a consulta à SEFAZ e a verificação do prazo de 30 dias. O escopo é só a entrada de notas. Emissão de nota de saída e SPED ficam fora (RN-07).

## Decisão

As telas, as regras fiscais e as rotinas de fundo ficam no mesmo código e são instaladas juntas. As rotinas rodam em um único processo. Esse processo consulta a SEFAZ, dá ciência, compara o NCM, preenche o CFOP, vincula CT-e a NF-e, copia XML, envia a fila e verifica o prazo de 30 dias. As telas mostram notas, CT-es, fila do fiscal e alertas, e aplicam as permissões e as regras de cada ação.

## Alternativas consideradas

- Microsserviços para captura, validação e manifestação: Trariam consistência eventual, versões e várias instalações para operar, sem requisito que peça isso.

## Consequências

- Há uma instalação só para cuidar.
- Cada versão nova atualiza as telas e as rotinas ao mesmo tempo.
- Não pode haver um segundo processo de rotinas rodando em paralelo.
- Se o processo de rotinas parar, nada é consultado nem enviado. Ele precisa de reinício automático.
- A tela precisa avisar quando um CNPJ ficar duas horas sem consulta. As duas horas são sugestão da arquitetura.

## Origem

Decisão D-01 da arquitetura.

**RF-01.** O sistema deve buscar as notas de fornecedor na SEFAZ pela Distribuição DF-e.

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

Thiago, reunião 2026-01-14-0930 `00:40`

**RF-09.** Se uma nota ficar com ciência e sem confirmação por mais de 30 dias, então o sistema deve gerar um alerta.

> Luciana: "Ah, e outra coisa: se a nota ficar com ciência e sem confirmação por mais de trinta dias, eu quero um alerta. Às vezes o material chega e o almoxarifado esquece de dar entrada."

Luciana, reunião 2026-01-14-0930 `02:24`

**RF-10.** Se o NCM de um produto na nota for diferente do NCM do cadastro do produto, então o sistema deve colocar a nota na fila do fiscal.

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

Luciana, reunião 2026-01-14-0930 `02:42`

**RF-12.** Se o CFOP de saída da nota não estiver na tabela de-para, então o sistema deve colocar a nota na fila do fiscal.

> Thiago: "E se vier um CFOP de saída que não está na tabela, a nota vai pra fila do fiscal também. Não chuta."

Thiago, reunião 2026-01-14-0930 `03:18`

**RF-14.** Quando receber um CT-e, o sistema deve vinculá-lo às NF-es pelas chaves de acesso que vêm dentro dele.

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

Thiago, reunião 2026-01-14-0930 `03:33`

**RF-15.** Se o fornecedor cancelar uma nota já lançada, então o sistema deve avisar o fiscal.

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

Luciana, reunião 2026-01-14-0930 `04:14`

**RN-07.** O projeto cobre só a entrada de notas; emissão de nota de saída e SPED ficam fora.

> Luciana: "Só entrada. Saída fica fora. E SPED também fica fora deste projeto, o contador gera do jeito que gera hoje."

Luciana, reunião 2026-01-14-0930 `05:28`

_Gerado pelo Lintel de adrs.yaml._
