# Fase 4: Ata, requisitos, aprovação e eval

Estado: em andamento
Depende de: 2, 3b
ADRs: 0005, 0007, 0011, 0014, 0016

## Objetivo
Da transcrição para a ata e dela para um documento formal de requisitos e regras de negócio, revisado por um segundo agente, discutido no chat, exportado em PDF e aprovado. Tudo isso medido por um eval pequeno e confiável.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [x] Indexar as falas e retiradas ao comparar versões (ADR-0037). Com 500 mudanças e 4.800 falas por reunião, a mediana passou de 166 para 5,12 ms.
- [x] Reutilizar o índice de falas na cobertura (ADR-0036). Com 7.200 falas e 720 pedidos, a mediana passou de 151 para 11,84 ms.
- [x] Skill `ata`: resumo, decisões, pendências e quem disse o quê, citando o trecho da transcrição (tempo). Ela parte das notas que o usuário tomou durante a gravação e as completa com a transcrição; o texto vindo da IA aparece em cor diferente do texto do usuário (como o Granola). (As notas entram entre `==` e `==`, que o painel mostra em outra cor; os tempos da ata `ata/<reunião>.md` tocam o trecho.)
- [x] Comandos rápidos no chat da etapa (`/pendencias`, `/email-resumo`, `/perguntas-abertas`): cada um é uma skill pequena, como os Recipes do Granola. (`/comando` no começo da mensagem roda a skill; o chat de cada etapa mostra só as skills da etapa, pelo campo `etapas` do frontmatter, e abre na skill de mesmo nome.)
- [x] Skill `requisitos`: requisitos funcionais, não funcionais, regras de negócio e glossário, cada item com ID (RF-01, RN-01), escrito em EARS, com critério de aceite e a origem (reunião, tempo e falante), conforme a ADR-0016. Fonte em `requisitos.yaml`; o `requisitos.md` é gerado. Pontos ambíguos vão para uma seção "Perguntas em aberto". O agente não inventa resposta. (O agente escreve só o yaml; depois de cada execução o app gera o md e confere IDs, EARS, critérios, origem contra a transcrição e item inferido sem pergunta. O que a checagem acha vai junto para o revisor e para a correção.)
- [x] Skill `revisor`: lê os requisitos e a transcrição e aponta item sem fonte, contradição, ambiguidade e lacuna. O agente de requisitos corrige até 2 voltas (evaluator-optimizer). (O revisor escreve `requisitos/revisao.md`; quando o yaml muda, o app enfileira a revisão e a correção sozinho, na mesma sessão, e conta as voltas desde a última mensagem do usuário.)
- [x] Revisão em lote antes do PDF (como o Review do Kiro): o usuário comenta vários itens de uma vez no documento e manda tudo junto ao agente, em vez de pedir item a item no chat. (Cada bloco do documento da etapa aberta na conversa tem "Comentar" na margem. Os comentários se juntam na bandeja "Revisão" acima das versões e ficam guardados por projeto e etapa enquanto o app está aberto. "Enviar revisão" monta uma mensagem só, com cada trecho citado e o pedido embaixo, e a manda pela conversa da etapa.)
- [x] Rastreabilidade: clicar na origem de um requisito abre a transcrição e toca o áudio daquele trecho. No PDF, a fala citada aparece sob o requisito. (O tempo da origem vira botão, como o das notas, e leva à reunião citada antes dele, com a fala marcada e tocando. A fala citada vem do `requisitos.md` gerado, que o PDF imprime como citação.)
- [x] Chat da etapa: pedir mudanças, e cada versão vira um commit. Mostrar o diff entre versões. (Cada versão da lista tem "Mudanças", que troca o documento pelo diff dos `.md` da etapa contra a versão anterior. A primeira versão é comparada com a árvore vazia. Linhas que entraram ficam em verde e as que saíram em vermelho, com os trechos iguais recolhidos.)
- [x] Exportar PDF com `webContents.printToPDF` a partir de um modelo HTML formal (capa, versão, data). (Botão "Exportar PDF" em qualquer documento de etapa. A capa traz a etapa, o título, o projeto, a versão, a data por extenso, quem aprovou e o commit. O rodapé de cada página tem o projeto, a etapa, a versão, o commit e o número da página. A página é impressa numa janela oculta, sem JavaScript.)
- [x] Indexar as aprovações por commit ao montar o histórico. Para 1.000 versões e 500 tags, a associação passou de 9,14 para 0,074 ms, sem ganho conclusivo no tempo total com Git.
- [x] Botão "Marcar como aprovado": quem aprovou (texto livre), a data e uma tag git `requisitos-aprovado-vN`. (Vale para toda etapa: a tag anotada `<etapa>-aprovado-vN` vai no último commit da pasta, com quem aprovou na mensagem e a data da tag. O estado sai das tags, e o índice se reconstrói delas.)
- [x] Desatualização: se a ata mudar depois dos requisitos aprovados, a etapa fica marcada como "desatualizada". (Qualquer etapa anterior com commit depois da versão aprovada. Se a própria etapa muda, ela volta a esperar aprovação.)
- [ ] Eval (ADR-0014 e `docs/evals/README.md`): o dataset de 3 reuniões, `npm run eval` para as etapas `ata` e `requisitos` e um relatório em markdown. (Feito: o `npm run eval` com juiz por citação conferida, vários agentes num relatório e teste de ponta a ponta com agentes falsos em `evals/run.test.ts`. Roteiros, gabaritos e `meta.yaml` dos 3 casos em `evals/dataset/`, com o passo a passo no README de lá. Até a gravação, a `transcricao-ref.json` de cada caso sai do roteiro, com tempos estimados, e a `fonte` dos itens aponta para ela, para o eval da ata e dos requisitos já rodar. Falta gravar as 3 reuniões e o `online-sem-fone`, trocar pelas transcrições corrigidas e refazer as `fonte`.)

## Fica fora
- Assinatura digital ou aprovação dentro do app por outra pessoa (ADR-0011).
- Modelo de documento configurável pelo usuário (backlog).

## Entregáveis
- `skills/ata`, `skills/requisitos` e `skills/revisor`.
- `evals/dataset/`, `evals/run.ts` e `evals/reports/`.

## Pronto quando
- [ ] Numa reunião real, a ata e os requisitos saem com fonte em todos os itens, e o PDF abre bem formatado.
- [ ] Todo requisito passa na checagem EARS, tem critério de aceite, e todo tempo de origem existe na transcrição.
- [x] Aprovar cria a tag. Editar a ata depois marca os requisitos como desatualizados. (`npm run smoke -- aprovar`: ok, com aprovadaNaTela, tag, trilhoFeito e desatualizadaDepois; também no CI.)
- [ ] `npm run eval -- --etapa requisitos` roda nos três agentes e o relatório mostra cobertura e invenções por agente. (Parcial, 2026-12-22: Claude passa nos 4 casos, 3 de 3, com cobertura de 100% e nenhuma invenção. OpenCode com DeepSeek V4.1 Flash passa nos 4, com média de 97% ou mais, pior execução de 92% e nenhuma invenção; o `jargao` rodou no modelo gratuito e os outros no OpenCode Go. Juiz DeepSeek conferido à mão no `presencial-3p`: concordância nas 22 notas. Falta o Codex, sem crédito. Relatórios em `evals/reports/2026-12-21-requisitos-*.md`; os `-go` completam os casos que pararam no limite gratuito.)
- [x] Os limites mínimos do eval (no `docs/evals/README.md`) são atingidos por pelo menos o agente padrão. (Claude, nos 4 casos, com 3 execuções cada e nenhuma invenção: requisitos em `evals/reports/2026-12-21-requisitos-claude*.md`; ata em `evals/reports/2026-12-21-ata.md` e, no `online-3p`, `2026-12-22-ata.md`: cobertura média de 93%, pior de 87%, juiz DeepSeek V4.1 Flash. As 3 ausências do `online-3p` foram conferidas na ata: o fato está lá, falta só o complemento, como "para o balanço social". Vale para as transcrições feitas do roteiro; refazer quando houver as gravadas.)

## Notas para o agente
- O eval depende das reuniões do dataset, gravadas com o app das fases 3a e 3b. Grave cedo.
- Mudou um `SKILL.md`? Rode o eval antes de commitar a mudança.
