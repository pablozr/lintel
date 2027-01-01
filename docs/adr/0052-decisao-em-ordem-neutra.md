# 0052. A decisão mostra a pergunta e os dois lados antes da escolha do arquiteto

Estado: proposta
Data: 2027-01-01

Complementa a ADR 0005 e a 0012.

## Contexto
Na etapa Arquitetura, a lista de decisões mostrava a escolha já no título, depois o motivo e, no fim, o que foi descartado. Quem lê a resposta primeiro tende a grudar nela (ancoragem) e a procurar só o que a confirma. O Lintel quer que a pessoa pese a decisão antes de saber o que a IA escolheu, sem clique, espera nem portão a mais.

A evidência é indireta. Explicar a diferença entre a escolha da IA e a que a pessoa provavelmente faria [melhorou a decisão dela sozinha](https://arxiv.org/abs/2410.04253) (628 participantes). Mostrar só prós e contras, sem recomendação, [não melhorou](https://arxiv.org/abs/2411.08583) num estudo e foi [promissor](https://arxiv.org/abs/2402.01292) em outro. Não achamos estudo com engenheiros decidindo arquitetura com IA.

## Decisão
- Cada decisão do `decisoes.yaml` ganha `pergunta`, `escolhida` (`opcao`, `ganha_se`, `perde_se`), `ganha_se` e `perde_se` em cada alternativa, e `mudaria_se`. O arquiteto escreve tudo na mesma execução: nenhuma chamada a mais.
- A tela segue a ordem: a pergunta (na lista fechada, no lugar do título), as opções com o mesmo peso, a escolha com o motivo, e o que a mudaria.
- As opções saem em ordem alfabética, calculada pelo código. A posição não depende da escolha nem da ordem em que o agente escreveu.
- `mudaria_se` cita algo do projeto: um requisito, um número, um prazo ou uma restrição. O código confere que o campo existe; se é específico, só lendo.
- **O que é obrigatório, e quando.** Na leitura, os campos são opcionais, mas vêm juntos: ou a decisão traz todos, ou nenhum, e todas as decisões do arquivo seguem o mesmo formato. Depois de uma execução que mudou a pasta `arquitetura/`, o app exige os campos e devolve a falta ao arquiteto, na volta de correção que já existe. Abrir, aprovar e exportar não passam por essa exigência: a arquitetura antiga continua valendo, com a tela de antes.
- O código recusa pergunta que cita só a opção escolhida e opção repetida. Um termo proibido pela constituição também não pode ser a `opcao` escolhida.

## Alternativas consideradas
- Exigir os campos de qualquer arquivo: toda arquitetura já aprovada abriria com erro.
- Um número de versão no arquivo: o agente teria de mantê-lo, e a presença dos campos já diz o formato.
- Ordem sorteada por decisão: também esconde a escolha, mas muda de lugar sem explicação para quem procura uma opção.
- Esconder a escolha até a pessoa clicar: pede um clique em cada decisão e vira gesto automático.
- Pedir um palpite antes: continua em aberto, como outra frente. Não depende desta.

## Consequências
- A pessoa lê mais texto por decisão. Ainda falta medir, com gente, se ela passa a citar mais condições que mudariam a escolha.
- Numa arquitetura antiga, o primeiro pedido que mudar algo faz o arquiteto completar todas as decisões, e a comparação entre versões mostra essas linhas.
- Se o arquiteto receber a falta e não mudar nada, a decisão fica no formato antigo, sem novo aviso.
- A escolha ainda aparece antes em outros lugares: no desenho, no `arquitetura.md` e na resposta do chat. A ordem neutra vale para a lista de decisões e para os detalhes de um item.
- A checagem da pergunta é literal: uma pergunta que puxa para um lado com outras palavras passa.
