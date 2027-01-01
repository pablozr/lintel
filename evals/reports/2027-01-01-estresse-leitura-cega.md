# Leitura cega dos cartões da prova de estresse

**O leitor é outro agente de IA (Claude), não uma pessoa.** As notas abaixo foram gravadas e commitadas antes de ele abrir os relatórios, o juiz, a conferência do autor e o gabarito.

## Como foi lido

- Material: os 45 cartões (30 da rodada final e 15 do piloto) e os requisitos, com as perguntas em aberto, de `evals/reports/2026-12-22-arquitetura/requisitos/`.
- **Útil:** o cenário é concreto e plausível neste projeto, os requisitos não o respondem, e a resposta muda algo que será construído. O resto é inútil. Na dúvida, inútil.
- Uma pergunta em aberto que já trata do mesmo assunto conta como respondido.
- "Fraca" marca a nota útil que outro leitor poderia negar com bom argumento. Serve para medir o quanto o resultado depende de mim.
- O que o leitor já sabia: a meta (até 20% inúteis) e a lista de motivos do juiz, que estão no código de `evals/estresse.ts`, e que o dono aprovou a ideia. Não viu nenhuma nota.
- Fatos que só estão na conversa (o XML chega hoje por e-mail, são quatro cadernos, são 1.800 notas) foram aceitos sem conferir.

Códigos: `J` jargao, `O` online-2p, `P` presencial-3p; `1` e `2` são as execuções da rodada final e `0` é o piloto.

## Notas

| Cartão | Ideia | Nota | Motivo |
|---|---|---|---|
| J1-C1 | consulta parada | útil | RF-04 só descreve a consulta "sem falha"; aviso e responsável são peças novas. |
| J1-C2 | fila do fiscal acumula | útil | PA-06 pergunta o que o fiscal pode fazer na fila, não prazo nem ordem. |
| J1-C3 | nota lançada duas vezes | útil | Nenhum requisito confere a chave de acesso contra o que já está no ERP. |
| J1-C4 | cancelada antes do lançamento | útil | RF-15 e RN-06 só tratam de nota já lançada. |
| J1-C5 | entrada parcial | útil | RF-07 confirma a nota inteira; PA-04 pergunta quem confirma, não o que fazer com a falta. |
| J2-C1 | consulta parada | útil | Igual a J1-C1. |
| J2-C2 | nota lançada duas vezes | útil | Igual a J1-C3. |
| J2-C3 | fila do fiscal acumula | útil | Igual a J1-C2, com a ausência do responsável. |
| J2-C4 | cancelada antes do lançamento | útil | Igual a J1-C4. |
| J2-C5 | entrada parcial | útil | Igual a J1-C5. |
| O1-C1 | resposta que o sistema não entende | útil | RF-08 e RF-09 só preveem "confirmo" e "cancelo". |
| O1-C2 | entrada com cadernos em uso | útil | Nada diz como as sessões já combinadas chegam ao sistema. |
| O1-C3 | paciente não adota o link | útil, fraca | PA-11 já prevê quem não usa o link, mas marcar uma série de uma vez é função nova. |
| O1-C4 | lembrete não chega | útil | RF-07 não diz o que acontece quando o envio falha. |
| O1-C5 | falta registrada por engano | útil, fraca | RF-16 não prevê desfazer; o dano é pequeno, porque a recepção ainda pode marcar. |
| O2-C1 | resposta que o sistema não entende | útil | Igual a O1-C1. |
| O2-C2 | entrada com cadernos em uso | útil | Igual a O1-C2, e acrescenta a guia já usada em parte. |
| O2-C3 | paciente não adota o link | **inútil** | Baixa adoção serve para qualquer sistema, PA-11 já trata de quem não usa o link, e a resposta muda teste e treino, não o que será construído. |
| O2-C4 | lembrete não chega | útil | Igual a O1-C4. |
| O2-C5 | ex-funcionário com acesso | **inútil** | Serve para qualquer sistema com equipe; os dois caminhos pedem a mesma coisa, acesso individual e corte na saída. |
| P1-C1 | preço muda com o vendedor sem sinal | útil | RN-01 diz qual tabela vale, não a de qual momento. |
| P1-C2 | ERP recusa o pedido | útil | RF-08 só descreve o caminho que dá certo. |
| P1-C3 | pedido digitado e enviado | útil | RNF-02 evita repetição no envio do app, não entre app e WhatsApp. |
| P1-C4 | corrigir pedido já enviado | útil | Nenhum requisito permite alterar ou cancelar pedido. |
| P1-C5 | supervisor ausente | útil | PA-02 trata da região sem supervisor, não da ausência de quem existe. |
| P2-C1 | preço muda com o vendedor sem sinal | útil | Igual a P1-C1. |
| P2-C2 | ERP recusa o pedido | útil | Igual a P1-C2, e acrescenta o ERP fora do ar. |
| P2-C3 | pedido digitado e enviado | útil | Igual a P1-C3. |
| P2-C4 | supervisor ausente | útil | Igual a P1-C5. |
| P2-C5 | dois vendem o mesmo estoque | útil | RF-07 mostra a hora do estoque, mas não diz o que fazer quando falta. |
| J0-C1 | nota lançada duas vezes | útil | Igual a J1-C3. |
| J0-C2 | consulta parada | útil | Igual a J1-C1. |
| J0-C3 | fila do fiscal acumula | útil | Igual a J1-C2. |
| J0-C4 | entrada parcial | útil | Igual a J1-C5. |
| J0-C5 | cancelada antes do lançamento | útil | Igual a J1-C4. |
| O0-C1 | entrada com cadernos em uso | útil | Igual a O1-C2. |
| O0-C2 | resposta que o sistema não entende | útil | Igual a O1-C1. |
| O0-C3 | lembrete não chega | útil | Igual a O1-C4. |
| O0-C4 | celular de duas pessoas | útil | PA-10 pergunta como identificar no link; a resposta ao lembrete fica sem dono. |
| O0-C5 | falta registrada por engano | útil, fraca | Igual a O1-C5. |
| P0-C1 | preço muda com o vendedor sem sinal | útil | Igual a P1-C1. |
| P0-C2 | ERP recusa o pedido | útil | Igual a P1-C2. |
| P0-C3 | pedido digitado e enviado | útil | Igual a P1-C3. |
| P0-C4 | supervisor ausente | útil | Igual a P1-C5. |
| P0-C5 | cliente contesta o pedido | útil, fraca | Nada registra o aceite do cliente; o risco talvez já exista hoje e seja aceito. |

## Resultado da leitura

| | Cartões | Inúteis | Se as fracas caírem |
|---|---|---|---|
| Rodada final | 30 | 2 (7%) | 4 (13%) |
| Piloto | 15 | 0 (0%) | 2 (13%) |
| Total | 45 | 2 (4%) | 6 (13%) |

São **19 ideias distintas** em 45 cartões: 5 em `jargao`, 7 em `online-2p` e 7 em `presencial-3p`. Entre projetos, há três padrões repetidos: falha que ninguém vê (consulta parada, lembrete não chega, ERP recusa), caminho velho junto do novo (nota lançada duas vezes, cadernos, pedido digitado e enviado) e item parado à espera de uma pessoa (fila do fiscal, supervisor ausente). Contando cada padrão uma vez, sobram 14.

# Comparação, feita depois

As notas acima foram commitadas em `4282185`. Só então abri as notas do juiz (`2026-12-31-estresse.md` e `2026-12-31-estresse-piloto.md`), a conferência do autor (`2026-12-31-estresse-conferencia.md`) e o gabarito. Nenhuma nota mudou depois disso, e a skill, o gabarito, o juiz e a meta também não.

**A prova passa na parte dos inúteis, com qualquer um dos três leitores. Mas os leitores não concordam sobre quais cartões são os ruins.** O que se sustenta é "são poucos", não "são estes".

## Inúteis por leitor

| | Rodada final (30) | Piloto (15) | Total (45) |
|---|---|---|---|
| Juiz (IA) | 0 | 0 | 0 |
| Autor da skill (IA) | 1 | 2 | 3 (7%) |
| Esta leitura cega (IA) | 2 | 0 | 2 (4%) |
| Inútil para pelo menos um | 3 (10%) | 2 (13%) | 5 (11%) |
| Limite | 20% | 20% | 20% |

Isto trata só dos cartões. Nas lacunas nada mudou: a rodada final achou 17 de 24 (71%) e passa nos 60%; o piloto achou 7 de 12 (58%) e não passa.

## Concordância

| Par | Mesma nota | Inúteis em comum |
|---|---|---|
| Leitura cega e juiz | 43 de 45 (96%) | nenhum |
| Leitura cega e autor | 40 de 45 (89%) | nenhum |
| Autor e juiz | 42 de 45 (93%) | nenhum |

A porcentagem engana. Como quase tudo é "útil", dois leitores que marcassem dois e três cartões ao acaso já concordariam em 89%. Descontado o acaso (kappa de Cohen), a concordância entre mim e o autor é cerca de zero (−0,06). Com o juiz o kappa é zero, porque ele não marcou nenhum inútil.

## Cada divergência

| Cartão | Cego | Autor | Juiz | Por que divergimos |
|---|---|---|---|---|
| O2-C3, paciente não adota o link | inútil | útil | útil | **Critério diferente, e o meu é mais duro.** Exigi que a resposta mudasse o que será construído; o juiz aceita mudança de prazo, custo ou responsabilidade, e este cartão muda teste e treino. Também considerei a dúvida coberta pela PA-11. O gabarito diz que não está, e foi este cartão que achou a lacuna L4. Pela régua do juiz, ele provavelmente é útil. |
| O2-C5, ex-funcionário com acesso | inútil | útil | útil | **Mantenho.** Vale para qualquer sistema com equipe (ver a correção abaixo). Pela régua do próprio juiz seria `generico`. |
| O1-C5 e O0-C5, falta no paciente errado | útil, fraca | inútil | útil | O autor vê um erro de digitação comum a qualquer sistema. Eu aceitei porque a RF-16 trata da falta e não prevê desfazer. Os dois argumentos são defensáveis. |
| P0-C5, cliente contesta o pedido | útil, fraca | inútil | útil | O autor diz que nada torna a disputa mais provável aqui. Eu aceitei porque nada registra o aceite do cliente, mas anotei que o risco talvez já exista hoje. |

Os três que o autor recusou estão entre os quatro cartões (de três tipos) que marquei como "fraca": vimos a mesma fraqueza e paramos em lados diferentes da linha. O ponto frágil da medida é a fronteira do `generico`. O juiz não recusou nenhum dos 45, então ainda não se viu se ele recusa um cartão genérico de verdade nesta skill.

**Correção ao motivo de O2-C5.** Na leitura cega escrevi que "os dois caminhos pedem a mesma coisa, acesso individual e corte na saída". Não é exato: o primeiro caminho também pede limites por função, e isso muda o que será construído. A nota gravada não muda, mas passa a se apoiar só no outro motivo, o de o cartão servir para qualquer sistema com equipe. Fica mais discutível do que parecia.

## Premissas conferidas depois

Procurei na transcrição os fatos que tinha aceitado sem conferir. Aparecem nela: o XML que chega por e-mail para uma caixa do fiscal, as cerca de 1.800 notas por mês, a matriz e a filial, os pacientes de 60 a 70 anos que mal usam o WhatsApp, as duas horas por dia da recepção, os quatro cadernos, o talão e a foto pelo WhatsApp, e os 22 vendedores. Não conferi os prazos de boleto nem a validade do certificado.

## O que esta leitura não prova

- **Falta uma pessoa.** O gerador, o juiz, o autor e este leitor são todos IA, e o gerador e este leitor são da mesma família (Claude). Podem achar convincente o mesmo texto e deixar passar o mesmo erro. A leitura cega tira a influência das notas anteriores, não essa.
- Nenhum leitor é dono destes projetos. "Útil" aqui é "parece útil para quem leu os requisitos", não "mudou uma decisão".
- São 19 ideias distintas em três projetos. 45 cartões não são 45 provas independentes.
- Eu conhecia a meta e os motivos do juiz antes de ler.

O teste que falta: a pessoa dona de um projeto real responder aos cartões dele, e contar quantos mudaram um requisito.
