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
