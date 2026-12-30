# 0049. Projeto que já tem código: cópia filtrada e portão do estado atual

Estado: aceita
Data: 2026-12-30

Complementa a ADR-0005, a ADR-0011, a ADR-0020, a ADR-0030 e a ADR-0033.

## Contexto
O fluxo partia de uma reunião. Num sistema que já existe, o arquiteto precisa saber o que há antes de propor, e isso pede mandar trechos do código a um provedor. O repositório pode ter segredos e arquivos que um agente leria como ordem, e o Lintel não pode alterar nem executar nada nele.

## Decisão
- A ligação com o repositório é opcional e desta máquina: fica nas configurações locais, nunca no git do projeto. A pasta escolhida tem de ser a raiz de um repositório git e não pode ser, conter nem estar dentro da pasta do projeto ou dos dados do app. Sem ligação, nada muda.
- O agente nunca recebe a pasta. O app monta uma cópia em `dados do app/codigo/<execução>/`, apaga no fim (também em erro, cancelamento e pausa) e, na abertura, apaga o que uma queda deixou.
- A leitura usa só `git ls-files` e o conteúdo dos arquivos; nenhum hook ou script do repositório roda. Uma função pura decide o que entra: ficam fora segredos (por nome e por conteúdo), links, submódulos, binários, gerados, arquivos grandes e instruções de agente (`CLAUDE.md`, `AGENTS.md`, `CONTEXT.md`, `.claude/`, `.codex/`, `.opencode/`, `.cursor/`, `.mcp.json` e parecidos). Há teto por arquivo (200 KB), total (4 MB) e quantidade (1500), cortados em ordem. A tela mostra o que ficou fora.
- O primeiro envio pede um aceite por par repositório e provedor. Com "ocultar dados pessoais" (ADR-0033), a cópia leva os mesmos marcadores; se um nome composto sobrar grudado a outras letras, nada é enviado.
- A skill `estado-atual` roda na conversa da Arquitetura e só escreve em `atual/`. O app confere o diagrama e se cada arquivo citado existe na cópia.
- `atual/` tem portão próprio, com tag `atual-aprovado-vN` (como na ADR-0011), sem criar etapa. Com repositório ligado, o arquiteto só roda com a versão atual aprovada; ele lê `atual/`, não o código.
- O que muda é calculado sem IA, comparando os dois diagramas pelos ids.
- O Codex fica bloqueado para esta skill: o sandbox dele limita a escrita, não a leitura, então não dá para garantir que só a cópia seja lida.

## Alternativas consideradas
- Dar ao agente leitura na pasta real: os segredos e as instruções do repositório ficariam ao alcance dele.
- Uma etapa nova no fluxo: mudaria os projetos existentes.
- Pedir ao agente para comparar os diagramas: gasta crédito e pode errar.

## Consequências
- Trechos do código saem da máquina, e o provedor pode guardar a transcrição da execução, inclusive nos arquivos locais dele. O filtro reduz o risco, mas não reconhece um segredo de formato desconhecido dentro de um arquivo comum.
- A aprovação marca a versão de `atual/`, não a do repositório: quando o código muda, ou o projeto é ligado a outro repositório, cabe à pessoa gerar de novo. O quadro aponta arquivos citados que sumiram.
- O isolamento do Claude e do OpenCode foi provado com o agente falso e pelo filtro, não com os provedores reais.
