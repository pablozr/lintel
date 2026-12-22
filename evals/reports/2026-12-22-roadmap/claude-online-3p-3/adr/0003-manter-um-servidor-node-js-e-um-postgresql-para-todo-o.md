# 0003. Manter um servidor Node.js e um PostgreSQL para todo o sistema

Estado: aceita  
Data: 2026-12-22

## Contexto

São 18 parceiros e 35 entidades, e nenhum requisito pede outra peça. Cadastros, divisão e retirada usam os mesmos dados. A regra C-01 permite só o PostgreSQL como banco. A linguagem é suposição da arquitetura, escolhida para usar a mesma no celular e no servidor. A arquitetura calcula a divisão por categoria, e o cliente ainda não confirmou isso (PA-16).

## Decisão

Um único processo em Node.js com TypeScript entrega o app e o painel, aplica as regras e gera os relatórios. Todos os dados centrais ficam em um PostgreSQL, incluindo os cadastros de parceiros (nome, endereço e dias de coleta) e de entidades (com o número de pessoas atendidas). O servidor sugere a divisão de cada categoria proporcional ao número de pessoas atendidas por entidade. A coordenação ajusta as quantidades no painel até fechar a divisão.

## Alternativas consideradas

- Separar em serviços (coletas, estoque, relatórios): Aumenta o que publicar e vigiar sem que algum requisito peça.
- Continuar na planilha do Google, com formulários: Não cobre o registro sem sinal nem o bloqueio de entidade com cadastro vencido.

## Consequências

- Há um só programa para publicar e um só banco para copiar.
- App, painel e servidor usam a mesma linguagem.
- Uma falha no servidor para o painel inteiro, com divisão, retirada e relatórios. Os registros do galpão seguem no celular.
- Um alerta precisa avisar quando o servidor cair.

## Origem

Decisão D-03 da arquitetura.

**RF-01.** Quando o voluntário fizer uma coleta, o sistema deve registrar pelo celular o parceiro, a categoria e o número de caixas.

> Você: "Então que tal assim: quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."

Você, reunião 2026-02-03-1500 `02:35`

**RF-08.** O sistema deve guardar, no cadastro de cada entidade, o número de pessoas que ela atende.

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

Heloísa, reunião 2026-02-03-1500 `05:18`

**RF-09.** Quando a distribuição for preparada, o sistema deve sugerir a divisão dos alimentos proporcional ao número de pessoas atendidas por entidade.

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

Heloísa, reunião 2026-02-03-1500 `05:18`

**RF-10.** Enquanto a divisão não estiver fechada, o sistema deve permitir que Heloísa ajuste as quantidades sugeridas.

> Você: "A sugestão é proporcional e você ajusta antes de fechar."

Você, reunião 2026-02-03-1500 `05:29`

**RF-13.** O sistema deve guardar o cadastro dos parceiros com nome, endereço e dias de coleta.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-03.** A entidade precisa renovar o cadastro todo ano, com a documentação.

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

Heloísa, reunião 2026-02-03-1500 `05:45`

_Gerado pelo Lintel de adrs.yaml._
