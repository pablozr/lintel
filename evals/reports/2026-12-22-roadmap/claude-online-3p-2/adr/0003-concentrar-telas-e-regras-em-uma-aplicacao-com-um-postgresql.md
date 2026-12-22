# 0003. Concentrar telas e regras em uma aplicação com um PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

São 18 parceiros e 35 entidades, com um desenvolvedor. As regras de cadastro, divisão e retirada usam os mesmos dados. A C-01 já define o PostgreSQL como único banco. Suposição para a PA-10: o cadastro da entidade vence um ano depois da última renovação. Suposição para a PA-11: a entidade com cadastro vencido fica fora da sugestão de divisão. Suposição para a PA-16: a divisão é feita por categoria.

## Decisão

Uma única aplicação em TypeScript (Node.js) entrega as telas, recebe os registros e aplica todas as regras. Todos os dados ficam num banco PostgreSQL. A aplicação guarda o cadastro dos parceiros, com nome, endereço e dias de coleta, e o das entidades, com o número de pessoas atendidas. Ela sugere a divisão de cada categoria na proporção das pessoas atendidas, e a coordenação ajusta os quilos até fechar. Ela só aceita retirada às terças e quintas e bloqueia a entidade com cadastro vencido, informando o motivo. A renovação registra que a documentação foi apresentada, sem guardar os arquivos.

## Alternativas consideradas

- Serviços separados para coleta, estoque e distribuição: Traz mais peças para publicar e integrar, sem requisito que peça essa separação.
- Funções sob demanda (serverless): Traz atraso na primeira chamada e controle extra de conexões com o banco, sem ganho para esse uso.

## Consequências

- Há uma só aplicação para publicar e manter, e as regras ficam no mesmo processo.
- Uma falha ou uma publicação com erro atinge todas as funções de uma vez. Coleta, peso, validade e descarte seguem na fila do celular enquanto isso.
- As partes do código precisam de fronteiras claras, porque separar depois custa mais.
- As regras valem no servidor. A conferência feita na tela não as substitui.

## Origem

Decisão D-03 da arquitetura.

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
