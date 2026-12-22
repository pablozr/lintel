# 0006. Calcular o aviso de vencimento ao abrir o sistema

Estado: proposta  
Data: 2026-12-22

## Contexto

A comida vence no galpão sem ninguém perceber. O aviso deve aparecer quando faltarem dois dias para vencer, e um alimento já retirado por inteiro não deve gerar aviso. A decisão depende da PA-06: quem recebe o aviso e por onde? A arquitetura supôs que basta avisar na tela, porque Wagner fica no galpão quase todo dia. Se o aviso precisar chegar por mensagem, entram uma tarefa diária e um serviço de envio. A PA-05 também está aberta: o que fazer com o alimento que vence entre a retirada de quinta e a de terça?

## Decisão

A primeira tela do app e do painel lista os lotes com saldo que vencem em até dois dias. A conta é feita na consulta ao PostgreSQL, com a data de São Paulo. Exemplo: um lote com validade 20/03 aparece a partir de 18/03, e não em 17/03. Não há tarefa agendada nem envio de mensagem.

## Alternativas consideradas

- Tarefa diária que envia notificação ao celular: Exige agendamento, permissão em cada aparelho e, no iPhone, app instalado. Só vale se o aviso precisar chegar a quem não abriu o sistema.

## Consequências

- O lote sem saldo some da lista sem nenhum passo extra.
- Quem não abre o sistema não fica sabendo.
- Validade ainda presa em um celular sem sinal não entra no aviso.
- Lote sem validade, como o de hortifruti, não gera aviso.
- O que vence no domingo só aparece na sexta, sem retirada antes de vencer.
- A consulta precisa usar a data de São Paulo, e não a do fuso do servidor.

## Origem

Decisão D-06 da arquitetura.

**RF-06.** Quando faltarem dois dias para um alimento vencer, o sistema deve emitir um aviso de vencimento.

> Heloísa: "Tá, pode ser dois dias. Aviso quando faltar dois dias pra vencer."

Heloísa, reunião 2026-02-03-1500 `04:13`

**RF-14.** Quando uma retirada for registrada, o sistema deve dar baixa da quantidade retirada no estoque do galpão.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

_Gerado pelo Lintel de adrs.yaml._
