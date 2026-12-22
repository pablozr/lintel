# 0003. Falar direto com a SEFAZ em Java com a biblioteca wmixvideo/nfe

Estado: proposta  
Data: 2026-12-22

## Contexto

O sistema busca NF-e e CT-e pela distribuição da SEFAZ para dois CNPJs, a matriz e a filial de Joinville (RF-01, RF-02, RF-13), e envia manifestações (RF-05, RF-08). O risco da rejeição 656 está no controle do NSU e do intervalo entre consultas (RN-01). Continua proposta porque depende de duas respostas do cliente. A primeira é qual linguagem a equipe que vai manter o sistema usa: se for .NET, a biblioteca muda. A segunda é se a matriz e a filial têm o mesmo CNPJ-base: a arquitetura supõe que sim e que um certificado A1 serve aos dois.

## Decisão

O sistema é escrito em Java e usa a biblioteca wmixvideo/nfe para a distribuição de NF-e, a distribuição de CT-e e os eventos de manifestação. NF-e e CT-e são serviços diferentes, então há um NSU guardado por CNPJ e por serviço, e cada consulta parte do último NSU do seu par. O resumo de uma nota gera a tarefa de ciência, e o XML completo é baixado numa consulta seguinte. O certificado A1 fica só no processo de segundo plano.

## Alternativas consideradas

- API paga de terceiros, como a Focus NFe: Cobra por documento, exige entregar o certificado e a senha, e não foi achado na documentação como ajustar a frequência da consulta.
- Zeus/DFe.NET, na plataforma .NET: Cobre os mesmos serviços, mas o suporte só foi confirmado lendo o código. É a troca natural se a equipe usar .NET.

## Consequências

- O sistema controla o NSU e a frequência das consultas, sem custo por documento.
- Acompanhar as notas técnicas da SEFAZ e atualizar a biblioteca passa a ser trabalho da equipe.
- Os quatro eventos de manifestação precisam ser testados em homologação antes de seguir. O README da biblioteca só mostra a ciência.
- O certificado A1 vale um ano. A tela precisa avisar com antecedência que ele vai vencer.
- Se a matriz e a filial não tiverem o mesmo CNPJ-base, a suposição de um certificado só cai, e este ponto volta para a arquitetura.

## Origem

Decisão D-03 da arquitetura.

**RF-01.** O sistema deve buscar as notas de fornecedor na SEFAZ pela Distribuição DF-e.

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

Thiago, reunião 2026-01-14-0930 `00:40`

**RF-02.** O sistema deve consultar o CNPJ da matriz e o CNPJ da filial de Joinville.

> Luciana: "E são dois CNPJs, viu, Thiago? A matriz e a filial de Joinville. Tem que consultar os dois."

Luciana, reunião 2026-01-14-0930 `00:51`

**RF-03.** Quando uma consulta à SEFAZ terminar, o sistema deve guardar o último NSU recebido do CNPJ consultado.

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

Thiago, reunião 2026-01-14-0930 `00:40`

**RF-05.** Quando chegar o resumo de uma nota, o sistema deve manifestar ciência da operação automaticamente.

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

Luciana, reunião 2026-01-14-0930 `01:46`

**RF-06.** Quando a SEFAZ liberar o XML completo de uma nota, o sistema deve baixar esse XML.

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

Luciana, reunião 2026-01-14-0930 `01:46`

**RF-08.** Quando um usuário do fiscal manifestar desconhecimento ou operação não realizada, o sistema deve enviar essa manifestação à SEFAZ.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-13.** O sistema deve buscar os CT-es pela distribuição da SEFAZ.

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

Thiago, reunião 2026-01-14-0930 `03:33`

**RN-01.** Depois de uma consulta sem documento novo, o mesmo CNPJ só pode ser consultado de novo após uma hora, para evitar a rejeição 656 (consumo indevido).

> Luciana: "Dá a rejeição seis cinco seis, consumo indevido. Se você consulta e não tem documento novo, tem que esperar uma hora. Se ficar martelando, eles bloqueiam o CNPJ por um tempo. Aconteceu com o sistema antigo."

Luciana, reunião 2026-01-14-0930 `01:16`

_Gerado pelo Lintel de adrs.yaml._
