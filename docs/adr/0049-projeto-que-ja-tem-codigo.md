# 0049. Projeto que já tem código: cópia filtrada e portão do estado atual

Estado: aceita
Data: 2026-12-30

Complementa a ADR-0005, a ADR-0011, a ADR-0020, a ADR-0030 e a ADR-0033.

## Contexto
O fluxo partia de uma reunião. Num sistema que já existe, o arquiteto precisa saber o que há antes de propor, e isso pede mandar trechos do código a um provedor. O repositório pode ter segredos e arquivos que um agente leria como ordem, e o Lintel não pode alterar nem executar nada nele.

## Decisão
- A ligação com o repositório é opcional e desta máquina: fica nas configurações locais, nunca no git do projeto. A pasta escolhida tem de ser a raiz de um repositório git e não pode ser, conter nem estar dentro da pasta do projeto ou dos dados do app. Sem ligação, nada muda.
- O agente nunca recebe a pasta. O app monta uma cópia em `dados do app/codigo/<execução>/`, apaga no fim (também em erro, cancelamento e pausa) e, na abertura, apaga o que uma queda deixou.
- A configuração do `.git` ligado é tratada como hostil: um índice esparso com objeto faltando, por exemplo, faz o `ls-files` baixar o objeto pelo programa que ela mandar. Todo git sobre ele passa por um ponto só, sem nenhum transporte permitido (`GIT_ALLOW_PROTOCOL`, que vale mais que o `protocol.*.allow` do repositório e existe em git antigo), sem busca de objeto ausente, sem fsmonitor e sem hooks. Repositório incompleto dá erro, não lista pela metade.
- A leitura usa só `rev-parse`, `ls-files` e o conteúdo dos arquivos, lido pelo descritor já aberto e conferido depois contra o caminho real. Uma função pura decide o que entra: ficam fora segredos (por nome e por conteúdo), links, submódulos, binários, gerados, arquivos grandes e instruções de agente (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, `CONTEXT.md`, `.github/copilot-instructions.md`, `.github/instructions/`, `.windsurfrules`, `.windsurf/`, `.gemini/`, `.claude/`, `.codex/`, `.opencode/`, `.cursor/`, `.mcp.json` e parecidos). Arquivo preso por outro programa fica de fora sozinho, na lista. Há teto por arquivo (200 KB), total (4 MB) e quantidade (1500), cortados em ordem. A tela lista o que vai e o que ficou fora, antes do aceite.
- O segredo no conteúdo é achado por formato de token conhecido ou por uma regra geral: nome sensível em português ou inglês (`senha`, `password`, `pass`, `token`, `secret`, `api_key`, `chave_api` e parecidos) seguido de um valor escrito ali: atribuição em código, `.env`, YAML, Dockerfile ou XML, valor reserva (`||`, `??`, `or` e, dentro de `${…}`, o que vem depois de `:-`, `:=`, `-` ou `:`), par `name`/`value` nessa ordem (com `:` ou `=`), item de lista entre aspas, chamada como `define(…)` ou `setPassword(…)`, e `IDENTIFIED BY`, `WITH PASSWORD` ou `CREATE USER … PASSWORD` (ou `CREATE ROLE`) em SQL. Nome de contagem ou validade (`MAX_TOKENS`, `JWT_TOKEN_EXPIRATION`) com um número ou uma duração na reserva não conta. A regra cobre essas formas, não toda forma de escrever um segredo. Valor vindo de variável, tipo sem valor, rótulo de tela e texto de exemplo não contam.
- O repasse da conversa a outro provedor não leva nada das execuções de `estado-atual` (pedido, resposta, avisos e erros): o aceite é por provedor.
- O primeiro envio pede um aceite por par repositório e provedor, reconferido junto com a ligação e a pasta logo antes de enviar. Só se aceita quando a lista de arquivos pôde ser lida. Esse aviso tem versão própria (`CODE_CONSENT_VERSION`): mudar o texto dele pede o aceite do código de novo, sem tocar no aviso geral da ADR-0017. Desligar ou trocar a pasta cancela a execução de `estado-atual` na fila ou em curso, e a cópia é apagada. Com "ocultar dados pessoais" (ADR-0033), a cópia leva os mesmos marcadores; se um nome composto sobrar grudado a outras letras, nada é enviado.
- A skill `estado-atual` roda na conversa da Arquitetura e só escreve em `atual/`. O app confere o diagrama e se cada arquivo citado existe na cópia.
- `atual/` tem portão próprio, com tag `atual-aprovado-vN` (como na ADR-0011), sem criar etapa. Com repositório ligado, o arquiteto só roda com a versão atual aprovada; ele lê `atual/`, não o código.
- O que muda é calculado sem IA, comparando os dois diagramas pelos ids.
- O Codex fica bloqueado para esta skill: o sandbox dele limita a escrita, não a leitura, então não dá para garantir que só a cópia seja lida.

## Alternativas consideradas
- Dar ao agente leitura na pasta real: os segredos e as instruções do repositório ficariam ao alcance dele.
- Uma etapa nova no fluxo: mudaria os projetos existentes.
- Pedir ao agente para comparar os diagramas: gasta crédito e pode errar.

## Consequências
- Trechos do código saem da máquina, e o provedor pode guardar a transcrição da execução, inclusive nos arquivos locais dele. O filtro reduz o risco, não garante: ele não reconhece toda forma de escrever um segredo, e o conteúdo da cópia vai ao provedor depois do consentimento.
- A aprovação marca a versão de `atual/`, não a do repositório: quando o código muda, ou o projeto é ligado a outro repositório, cabe à pessoa gerar de novo. O quadro aponta arquivos citados que sumiram.
- O filtro só decide o que entra na cópia; não isola o agente. Que ele não leia nada além dela depende das permissões de cada provedor. Com o Claude real, num repositório de exemplo, as leituras de um arquivo ao lado da cópia e do repositório original foram recusadas (`npm run smoke -- codigo-existente claude`). Com o OpenCode real isso não foi testado.
- Limites que restam:
  - Desligar no instante em que o agente já terminou e o resultado está sendo copiado não desfaz essa cópia.
  - `atual/`, depois de gerado, vai a qualquer provedor que rode o arquiteto ou as etapas seguintes, inclusive o Codex, e pode conter trechos ou nomes tirados do código.
  - O Codex lê o disco inteiro: nessas etapas ele alcançaria o que o sistema permitir, inclusive o repositório, a conversa guardada pelo app e transcrições de outros provedores.
  - Um `.git` com `include.path` ou `objects/info/alternates` apontando para uma pasta de rede ainda faz o git abrir esse caminho; não executa programa.
  - A detecção de segredo é por nome e formato. Passam, por exemplo: senha só de letras com menos de 16 num literal do código, frase com espaços entre aspas, segredo guardado sob um nome que não diz o que é, `--password=…`, `PGPASSWORD=… psql`, `curl -u usuario:senha`, chaves `sk_test_…`, tokens `ya29.…`, cabeçalho `Basic …`, valor na linha de baixo do nome (fora o par `name`/`value`), `value` escrito antes do `name`, `value` sem aspas depois de `=`, reserva de `${…}` com espaços ou que começa por `$`, `${var-x}` com nome em minúsculas (só `:-` e `:` valem para ele), `ALTER USER … PASSWORD` e valor com mais de 200 caracteres.
