# 0022. Chave de API como segundo modo de login, sem o app guardar a chave

Estado: aceita
Data: 2026-12-17

Complementa a ADR-0006, sem substituí-la.

## Contexto
O app usa o login de assinatura dos CLIs (ADR-0006). Em 2026, as regras da Anthropic para usar a assinatura via Agent SDK mudaram várias vezes: bloqueio, liberação e uma mudança anunciada e depois pausada. Se o uso por assinatura for cortado, o app para. Os mesmos SDKs também aceitam chave de API, e a configuração da chave é do próprio CLI ou do ambiente: `ANTHROPIC_API_KEY` ou `apiKeyHelper` no Claude Code, `codex login --with-api-key` no Codex, e `opencode auth login` no OpenCode.

## Decisão
- Cada adapter do `AgentPort` funciona nos dois modos, **assinatura** e **chave de API**, sem código de autenticação próprio: quem resolve a credencial é o CLI ou a variável de ambiente.
- `checarLogin()` devolve também o modo detectado. A tela mostra "Claude Code: assinatura" ou "Claude Code: chave de API" e, sem login, os comandos dos dois caminhos.
- O app continua **sem guardar credencial nenhuma** (ADR-0006): não há campo para colar chave.
- No modo chave de API, o aviso de dados (ADR-0017) mostra que o uso é cobrado por token na conta do usuário.

## Alternativas consideradas
- Campo de chave no app com `safeStorage`: mais cômodo, mas o app passa a guardar segredo, o que fere a ADR-0006 e a premissa do binário público da ADR-0013.
- Esperar a regra mudar: deixa o app parado no dia em que mudar.

## Consequências
- Se a assinatura deixar de valer num provedor, o usuário troca para chave de API sem atualizar o app.
- O teste manual da fase 2 cobre os dois modos ao menos no adapter do Claude.
- O app não controla o custo no modo chave de API. Fica com o usuário.
