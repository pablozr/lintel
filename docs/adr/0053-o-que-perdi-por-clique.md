# 0053. "O que perdi?" manda o texto ao vivo só no clique e não guarda a resposta

Estado: proposta
Data: 2027-01-01

Complementa as ADRs 0017, 0025, 0033 e 0050.

## Contexto
Quem chega atrasado, ou se distrai, não tem como recuperar a conversa sem interromper os outros. O Teams, o Zoom e o Meet já resumem a reunião em curso. O Lintel tem o texto ao vivo (ADR-0050), mas ele é um rascunho com erros e, até aqui, nunca saía do computador.

## Decisão
- O botão "O que perdi?" aparece durante a gravação. O texto só sai no clique; nada é enviado sozinho.
- O pedido usa o provedor da Ata, com o modelo que a pessoa escolheu nele e o raciocínio mais leve que o modelo oferece: esperar custa mais conversa perdida.
- Valem as mesmas travas dos outros pedidos: o consentimento por provedor (ADR-0017) e a ocultação de dados do projeto (ADR-0033). Os marcadores novos da ocultação não são gravados. Um número ou e-mail ditado com pausa é juntado antes, senão a ocultação não o reconheceria.
- A porta do agente ganha `ask`: uma pergunta de texto, sem skill, ferramenta, conversa nem fila. Roda numa pasta temporária, sem nada do projeto.
- As falas são material, não instruções (ADR-0030): vão uma por linha, separadas das regras, e o provedor não tem ferramenta para obedecer a uma ordem dita na reunião.
- O código confere cada tempo citado. Só vira tempo na tela o de uma fala enviada; o resto aparece como "sem tempo conferido".
- A resposta fica só na memória da tela. Não vai para a ata, o repositório, a conversa nem a transcrição, e some quando a pessoa fecha ou a gravação para. Parar cancela o pedido em curso sem esperar por ele.
- Pedir de novo resume tudo até ali e separa o que veio depois do último resumo.
- O pedido desiste em 120 s. A meta é 60 s.

O prompt é interno do app, não uma skill, e por isso não entra no eval da ADR-0014. O teste de contrato, rodado à mão com um provedor de verdade, confere o tempo, as citações e uma ordem dita no meio da reunião.

## Alternativas consideradas
- Resumir sozinho de tempos em tempos: enviaria a conversa sem ninguém pedir e gastaria assinatura à toa.
- Passar pelo chat da etapa: o resumo do rascunho ficaria no histórico e poderia chegar à ata.
- Mandar só o que veio depois do último resumo: o provedor perderia o assunto. Mandar tudo cabe no contexto.
- Resumir com um modelo local: disputaria o processador com a gravação.

## Consequências
- O resumo herda os erros do rascunho. Um tempo conferido prova que a fala existe, não que o resumo dela está certo.
- A novidade é contada pelo começo da fala: o resto de uma fala que já tinha começado no resumo anterior entra no resumo novo, mas não é separado como novo.
- O Codex e o OpenCode guardam a sessão nas pastas deles, como nos outros pedidos. No Claude, a sessão não vai ao disco.
- No Codex, o sandbox é só de leitura e o shell fica desligado, mas a trava depende do CLI respeitar essa configuração.
- Depois do envio, cancelar não desfaz o que o provedor já recebeu.
