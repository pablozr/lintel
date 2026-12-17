# 0025. OpenCode pelo `opencode serve` e os três SDKs usando os CLIs instalados (corrige a 0006)

Estado: aceita
Data: 2026-12-17

## Contexto
A ADR-0006 escolheu `@opencode-ai/sdk` para o OpenCode. O OpenCode passou para a v2 (o CLI agora é `@opencode/cli`, 2.5.1 na máquina de teste), e o `@opencode-ai/sdk` 1.x não fala com ela: `session.create` devolve 405 (rotas da v1), o prompt devolve 400 e os eventos 404. O cliente da v2 é o `@opencode/client`, publicado com a mesma versão do CLI.

Os SDKs do Claude e do Codex trazem o binário do CLI como dependência opcional: 307 MB (`@anthropic-ai/claude-agent-sdk-win32-x64`) e 481 MB (`@openai/codex-win32-x64`). Embutir isso no instalador multiplica o tamanho dele e roda uma versão do CLI diferente da que a pessoa logou.

## Decisão
- OpenCode: o app sobe `opencode serve --hostname=127.0.0.1 --port=0` do CLI do usuário, lê a URL e a senha que ele imprime e fala com ele pelo `@opencode/client`, com a versão fixa igual à do CLI testado. O servidor vive só durante a execução e é encerrado com a árvore de processos no fim ou ao cancelar.
- O escopo de escrita no OpenCode vai nas `permissions` da sessão (`edit` negado em `*` e liberado na pasta da etapa). A conferência do diff da ADR-0020 continua valendo.
- Os três adapters usam o executável que a pessoa já instalou e logou: `pathToClaudeCodeExecutable` no Claude, `codexPathOverride` no Codex e o `opencode.exe` no OpenCode. Um resolvedor acha o `.exe` no PATH e, quando o PATH só tem o atalho `.cmd` do npm, lê o caminho do `.exe` dentro dele.
- O instalador não leva os binários embutidos dos SDKs.

## Alternativas consideradas
- Manter o `@opencode-ai/sdk`: não funciona com o CLI 2.x.
- Falar HTTP direto com o `opencode serve`, sem cliente: menos dependência, mas os tipos dos eventos teriam de ser escritos e mantidos à mão.
- Embutir os CLIs dos SDKs: instalador quase 800 MB maior e um segundo CLI sem o login da pessoa.

## Consequências
- O resto da ADR-0006 continua: um `AgentPort`, três adapters, login sempre do CLI, versões fixas.
- Sem o CLI instalado, o provedor aparece como "não instalado" com o comando de instalação, em vez de funcionar sozinho.
- Atualizar o CLI do OpenCode pede atualizar o `@opencode/client` para a mesma versão e testar o adapter.
- A senha do `opencode serve` é gerada por ele a cada execução e só fica na memória do processo main.
