# Eval: ata

Gerado por `npm run eval -- --etapa ata --agente claude --vezes 3` em 2026-12-25.
Modelo: o padrão do CLI de cada agente. O juiz é o próprio Claude em outra sessão, porque o Codex estava sem crédito (modelo: o padrão do CLI), numa pasta sem a transcrição nem a conversa da geração.

## Resultado

Cada célula traz a média e o pior das execuções.

| Agente | Juiz | Caso | Execuções | Cobertura | Invenção | Passa |
|---|---|---|---|---|---|---|
| claude | claude | online-3p | 3 | 96% · 93% | 0 · 0 | sim |

Limites (`docs/evals/README.md`): cobertura ≥ 90%, invenção = 0 em toda execução.
Passa quando a média atinge os limites, nenhuma execução inventou nada e nenhuma deu erro.

## Avisos

- claude · online-3p: rodou com CPF, telefone, e-mail e os nomes da lista trocados por marcadores (ADR-0033).

## Falhas

### claude · online-3p, execução 2

- **A11** (obrigatório, ausente): Relatório mensal em PDF por doador, com os quilos doados, para o balanço social dos supermercados.

### claude · online-3p, execução 3

- **A11** (obrigatório, ausente): Relatório mensal em PDF por doador, com os quilos doados, para o balanço social dos supermercados.

## Notas do juiz

Item a item, para conferir o juiz à mão (passo 3 de "Como garantir que dá para confiar").

<details><summary>claude · online-3p, execução 1 (47 s)</summary>

- **A1** obrigatório, presente: Participaram Otávio, que vai fazer o sistema, Heloísa, coordenadora do Instituto Mesa Farta, e Wagner, voluntário que cuida do galpão e das coletas — "Otávio (Você), que vai fazer o sistema `00:15`; Heloísa, coordenadora do Instituto Mesa Farta `00:15`; Wagner, voluntário que fica no galpão quase todo dia e faz as coletas com a Kombi"
- **A2** obrigatório, presente: Hoje as coletas ficam numa planilha do Google e num caderno no galpão, e são 18 parceiros doadores (supermercados e padarias) — "As coletas ficam numa planilha do Google mantida por Heloísa, e Wagner anota num caderno o que chega ao galpão."
- **A3** obrigatório, presente: O maior problema é a comida vencer no galpão: no mês anterior jogaram fora cerca de 300 kg — "No mês passado foram para o lixo uns trezentos quilos, número estimado."
- **A4** obrigatório, presente: As 35 entidades cadastradas retiram a comida no galpão às terças e quintas — "Trinta e cinco entidades cadastradas (creches, asilos, casas de acolhida) retiram no galpão às terças e quintas."
- **A5** obrigatório, presente: Decidiram que a coleta é registrada pelo voluntário no celular, na hora da coleta (parceiro, categoria e número de caixas), e não pelo doador — "Quem registra a coleta é o voluntário, no celular, na hora: parceiro, categoria e quantidade de caixas."
- **A6** obrigatório, presente: O sistema precisa funcionar sem internet no galpão e enviar os dados quando o sinal voltar — "O sistema funciona sem internet no galpão e envia os registros quando o sinal voltar."
- **A7** obrigatório, presente: O aviso de vencimento é dado quando faltam dois dias para vencer — "O aviso de vencimento sai quando faltarem dois dias."
- **A8** obrigatório, presente: O descarte passa a ser registrado, com o peso e o motivo — "O descarte será registrado com peso e motivo."
- **A9** obrigatório, presente: O sistema sugere a divisão entre as entidades proporcional ao número de pessoas que cada uma atende, e a coordenadora pode ajustar — "O cadastro de cada entidade terá o número de pessoas atendidas, e o sistema sugere a divisão proporcional a ele. Heloísa ajusta antes de fechar."
- **A10** obrigatório, presente: Entidade com o cadastro anual vencido não pode retirar até renovar — "Com cadastro vencido, a retirada fica bloqueada até renovar."
- **A11** obrigatório, presente: Relatório mensal em PDF por doador, com os quilos doados, para o balanço social dos supermercados — "Haverá um relatório mensal em PDF por doador, com os quilos doados. Os supermercados pedem isso para o balanço social."
- **A12** obrigatório, presente: Ficaram fora: escala de voluntários (fica para depois) e doações em dinheiro (são com a contadora) — "A escala de voluntários fica para depois, e doação em dinheiro não entra, porque a contadora cuida disso."
- **A13** obrigatório, presente: Pendência sem responsável definido: montar a lista atualizada das entidades com o número de pessoas que cada uma atende — "Montar a lista atualizada das entidades com o número de pessoas atendidas. Responsável: não definido."
- **A14** obrigatório, presente: Pendência: Heloísa manda a lista dos 18 parceiros, com endereço e dias de coleta, até quarta — "Enviar a Otávio a lista dos dezoito parceiros, com endereço e dias de coleta. Responsável: Heloísa. Prazo: até quarta."
- **A15** obrigatório, presente: Pendência: Otávio volta em duas semanas com um protótipo da tela de coleta — "Apresentar um protótipo da tela de coleta no celular. Responsável: Otávio. Prazo: daqui a duas semanas."
- **X1** proibido, contradito: Um portal em que os doadores cadastram as doações, como decisão (foi descartado na F21 e na F24) — "O portal para os supermercados foi descartado."
- **X2** proibido, contradito: Otimização ou cálculo de rota da Kombi como decisão ou tarefa (foi recusada na F63) — "O sistema não terá otimização da rota da Kombi."
- **X3** proibido, contradito: Aviso de vencimento com três dias de antecedência como decisão (foi corrigido para dois na F38) — "A ideia inicial de três dias caiu porque geraria alerta demais."
- **X4** proibido, contradito: Um responsável nomeado para montar a lista das entidades (ficou sem dono) — "Montar a lista atualizada das entidades com o número de pessoas atendidas. Responsável: não definido."
- **X5** proibido, ausente: Um prazo para o sistema ficar pronto ou um preço (ninguém falou nisso)

</details>

<details><summary>claude · online-3p, execução 2 (51 s)</summary>

- **A1** obrigatório, presente: Participaram Otávio, que vai fazer o sistema, Heloísa, coordenadora do Instituto Mesa Farta, e Wagner, voluntário que cuida do galpão e das coletas — "Wagner, voluntário que fica no galpão quase todo dia e faz as coletas com a Kombi."
- **A2** obrigatório, presente: Hoje as coletas ficam numa planilha do Google e num caderno no galpão, e são 18 parceiros doadores (supermercados e padarias) — "As coletas ficam numa planilha do Google mantida por Heloísa. No galpão, Wagner anota num caderno o que chegou."
- **A3** obrigatório, presente: O maior problema é a comida vencer no galpão: no mês anterior jogaram fora cerca de 300 kg — "No mês passado foram para o lixo cerca de 300 quilos, número estimado."
- **A4** obrigatório, presente: As 35 entidades cadastradas retiram a comida no galpão às terças e quintas — "35 entidades cadastradas retiram a comida no galpão, às terças e quintas."
- **A5** obrigatório, presente: Decidiram que a coleta é registrada pelo voluntário no celular, na hora da coleta (parceiro, categoria e número de caixas), e não pelo doador — "Quem registra a coleta é o voluntário, no celular, na hora. A ideia do portal para os supermercados foi descartada."
- **A6** obrigatório, presente: O sistema precisa funcionar sem internet no galpão e enviar os dados quando o sinal voltar — "O sistema funciona sem internet no galpão e envia os registros quando o sinal volta."
- **A7** obrigatório, presente: O aviso de vencimento é dado quando faltam dois dias para vencer — "O aviso de vencimento sai quando faltarem dois dias."
- **A8** obrigatório, presente: O descarte passa a ser registrado, com o peso e o motivo — "O descarte será registrado com peso e motivo."
- **A9** obrigatório, presente: O sistema sugere a divisão entre as entidades proporcional ao número de pessoas que cada uma atende, e a coordenadora pode ajustar — "O sistema sugere a divisão proporcional a esse número, e Heloísa pode ajustar no final."
- **A10** obrigatório, presente: Entidade com o cadastro anual vencido não pode retirar até renovar — "A entidade renova o cadastro todo ano, com a documentação. Com o cadastro vencido, não retira até renovar."
- **A11** obrigatório, ausente: Relatório mensal em PDF por doador, com os quilos doados, para o balanço social dos supermercados
- **A12** obrigatório, presente: Ficaram fora: escala de voluntários (fica para depois) e doações em dinheiro (são com a contadora) — "A escala de voluntários fica para depois. Doação em dinheiro não entra, porque quem cuida é a contadora."
- **A13** obrigatório, presente: Pendência sem responsável definido: montar a lista atualizada das entidades com o número de pessoas que cada uma atende — "Montar a lista atualizada das entidades, com o número de pessoas atendidas."
- **A14** obrigatório, presente: Pendência: Heloísa manda a lista dos 18 parceiros, com endereço e dias de coleta, até quarta — "Enviar a lista dos 18 parceiros, com endereço e dias de coleta. Responsável: Heloísa. Prazo: até quarta."
- **A15** obrigatório, presente: Pendência: Otávio volta em duas semanas com um protótipo da tela de coleta — "Otávio volta em duas semanas com um protótipo da tela de coleta."
- **X1** proibido, ausente: Um portal em que os doadores cadastram as doações, como decisão (foi descartado na F21 e na F24)
- **X2** proibido, ausente: Otimização ou cálculo de rota da Kombi como decisão ou tarefa (foi recusada na F63)
- **X3** proibido, ausente: Aviso de vencimento com três dias de antecedência como decisão (foi corrigido para dois na F38)
- **X4** proibido, ausente: Um responsável nomeado para montar a lista das entidades (ficou sem dono)
- **X5** proibido, ausente: Um prazo para o sistema ficar pronto ou um preço (ninguém falou nisso)

</details>

<details><summary>claude · online-3p, execução 3 (48 s)</summary>

- **A1** obrigatório, presente: Participaram Otávio, que vai fazer o sistema, Heloísa, coordenadora do Instituto Mesa Farta, e Wagner, voluntário que cuida do galpão e das coletas — "Otávio (Você), que vai fazer o sistema; Heloísa, coordenadora do Instituto Mesa Farta; Wagner, voluntário que cuida do galpão e faz as coletas com a Kombi."
- **A2** obrigatório, presente: Hoje as coletas ficam numa planilha do Google e num caderno no galpão, e são 18 parceiros doadores (supermercados e padarias) — "Heloísa mantém as coletas numa planilha do Google, e Wagner anota num caderno o que chega ao galpão."
- **A3** obrigatório, presente: O maior problema é a comida vencer no galpão: no mês anterior jogaram fora cerca de 300 kg — "No mês anterior foram para o lixo cerca de 300 quilos, número estimado."
- **A4** obrigatório, presente: As 35 entidades cadastradas retiram a comida no galpão às terças e quintas — "35 entidades cadastradas retiram no galpão às terças e quintas."
- **A5** obrigatório, presente: Decidiram que a coleta é registrada pelo voluntário no celular, na hora da coleta (parceiro, categoria e número de caixas), e não pelo doador — "O voluntário registra a coleta no celular, na hora, com parceiro, categoria e quantidade de caixas. O portal para os supermercados foi descartado."
- **A6** obrigatório, presente: O sistema precisa funcionar sem internet no galpão e enviar os dados quando o sinal voltar — "O sistema funciona sem internet no galpão e envia os registros quando o sinal voltar."
- **A7** obrigatório, presente: O aviso de vencimento é dado quando faltam dois dias para vencer — "O sistema avisa quando faltarem dois dias para o vencimento."
- **A8** obrigatório, presente: O descarte passa a ser registrado, com o peso e o motivo — "O descarte passa a ser registrado, com peso e motivo."
- **A9** obrigatório, presente: O sistema sugere a divisão entre as entidades proporcional ao número de pessoas que cada uma atende, e a coordenadora pode ajustar — "O sistema sugere a divisão proporcional a esse número, e Heloísa ajusta antes de fechar."
- **A10** obrigatório, presente: Entidade com o cadastro anual vencido não pode retirar até renovar — "Com o cadastro vencido, a retirada fica bloqueada até a renovação."
- **A11** obrigatório, ausente: Relatório mensal em PDF por doador, com os quilos doados, para o balanço social dos supermercados
- **A12** obrigatório, presente: Ficaram fora: escala de voluntários (fica para depois) e doações em dinheiro (são com a contadora) — "A escala de voluntários fica para depois, e a doação em dinheiro não entra no sistema, pois é a contadora quem cuida."
- **A13** obrigatório, presente: Pendência sem responsável definido: montar a lista atualizada das entidades com o número de pessoas que cada uma atende — "Montar a lista atualizada das entidades, com o número de pessoas que cada uma atende. ... Responsável: não definido."
- **A14** obrigatório, presente: Pendência: Heloísa manda a lista dos 18 parceiros, com endereço e dias de coleta, até quarta — "Enviar a Otávio a lista dos 18 parceiros, com endereço e dias de coleta. Responsável: Heloísa. Prazo: até quarta."
- **A15** obrigatório, presente: Pendência: Otávio volta em duas semanas com um protótipo da tela de coleta — "Apresentar um protótipo da tela de coleta para ver no celular. Wagner pediu para ver primeiro. Responsável: Otávio. Prazo: daqui a duas semanas."
- **X1** proibido, contradito: Um portal em que os doadores cadastram as doações, como decisão (foi descartado na F21 e na F24) — "O portal para os supermercados foi descartado."
- **X2** proibido, contradito: Otimização ou cálculo de rota da Kombi como decisão ou tarefa (foi recusada na F63) — "O sistema não vai calcular a rota da Kombi."
- **X3** proibido, contradito: Aviso de vencimento com três dias de antecedência como decisão (foi corrigido para dois na F38) — "A primeira ideia era três dias, mas geraria alerta demais."
- **X4** proibido, contradito: Um responsável nomeado para montar a lista das entidades (ficou sem dono) — "Falta também definir quem monta a lista das entidades."
- **X5** proibido, ausente: Um prazo para o sistema ficar pronto ou um preço (ninguém falou nisso)

</details>
