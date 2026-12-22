# 0001. Concentrar todas as regras em um servidor web único

Estado: aceita  
Data: 2026-12-22

## Contexto

O instituto tem 18 parceiros e 35 entidades. Nenhum requisito pede partes com carga ou equipe separada. As regras de divisão, dias de retirada e cadastro vencido precisam valer para todos, mesmo para um celular com dados antigos. Duas suposições aguardam o cliente. A divisão é feita por categoria (PA-16), e a entidade vencida fica fora da sugestão (PA-11). As respostas mudam o cálculo da divisão, não a escolha do servidor único.

## Decisão

Um processo Node.js entrega as telas do app e do painel, recebe os registros e grava no PostgreSQL. O código é separado em quatro módulos: coletas, estoque, entidades e relatórios. O servidor aplica as regras. Ele sugere a divisão de cada categoria em proporção às pessoas atendidas, sem as entidades vencidas, e Heloísa ajusta as quantidades até fechar. Ele recusa retirada fora de terça e quinta ou para entidade com cadastro vencido, e neste caso informa que o cadastro venceu. Também dá baixa no estoque e soma os totais.

## Alternativas consideradas

- Um serviço para cada parte do sistema: Cada serviço traz custo fixo de operação, e nenhum requisito precisa dessa separação.
- Regras aplicadas só na tela: Um celular com dados antigos aceitaria a retirada de uma entidade vencida.

## Consequências

- Cada regra fica em um lugar só, e um celular desatualizado não a contorna.
- O servidor usa a mesma linguagem do app no celular.
- Se o processo cair, param o login, a retirada, a divisão e os relatórios. Os registros do galpão continuam na fila do celular.
- A separação entre módulos depende de disciplina no código.
- A tela pode antecipar um aviso, mas toda regra precisa ser conferida no servidor.
- É obrigatório ter alerta de queda e poder voltar à versão anterior se uma atualização falhar.

## Origem

Decisão D-01 da arquitetura.

**RF-08.** O sistema deve guardar, no cadastro de cada entidade, o número de pessoas que ela atende.

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

Heloísa, reunião 2026-02-03-1500 `05:18`

**RF-09.** Quando a distribuição for preparada, o sistema deve sugerir a divisão dos alimentos proporcional ao número de pessoas atendidas por entidade.

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

Heloísa, reunião 2026-02-03-1500 `05:18`

**RF-10.** Enquanto a divisão não estiver fechada, o sistema deve permitir que Heloísa ajuste as quantidades sugeridas.

> Você: "A sugestão é proporcional e você ajusta antes de fechar."

Você, reunião 2026-02-03-1500 `05:29`

**RF-12.** Quando uma entidade retirar alimentos, o sistema deve registrar a retirada.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-13.** O sistema deve guardar o cadastro dos parceiros com nome, endereço e dias de coleta.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-15.** O sistema deve mostrar o total de quilos descartados.

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

Heloísa, reunião 2026-02-03-1500 `04:30`

**RN-01.** A retirada pelas entidades acontece só às terças e quintas.

> Heloísa: "Só. Nem precisa deixar marcar retirada em outro dia, porque não tem voluntário pra atender."

Heloísa, reunião 2026-02-03-1500 `01:56`

**RN-03.** A entidade precisa renovar o cadastro todo ano, com a documentação.

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

Heloísa, reunião 2026-02-03-1500 `05:45`

**RN-04.** Entidade com o cadastro vencido não pode retirar alimentos até renovar.

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

Heloísa, reunião 2026-02-03-1500 `05:45`

_Gerado pelo Lintel de adrs.yaml._
