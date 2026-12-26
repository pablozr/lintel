# Fase 2: Provedores de IA, três adapters e skills

> Vocabulário: o fluxo do app é prompt chaining (uma etapa por vez, cada uma com portão humano). "Provedor" é o motor que roda a etapa: Claude Code, Codex ou OpenCode, intercambiáveis. Não são três agentes conversando entre si.

Estado: em andamento
Depende de: 1
ADRs: 0005, 0006, 0007, 0017, 0020, 0021, 0022, 0025

## Objetivo
Rodar uma skill na pasta do projeto com Claude Code, Codex ou OpenCode, à escolha, usando o login que a pessoa já tem. O progresso aparece em stream na tela e o resultado vira arquivo e commit.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [x] Evitar buscas repetidas de e-mail em identificadores longos ao ocultar dados (ADR-0033). Com 4.096 caracteres sem separador, a mediana passou de 46,53 para 0,095 ms.
- [x] Evitar reler o sufixo pendente ao restaurar marcadores no stream (ADR-0033). Com 4.096 caracteres sem separador em blocos de oito, a mediana passou de 57,74 para 0,204 ms.
- [x] Um `AgentPort` com `run(skill, pasta, mensagens, sinal de cancelamento)`, que devolve um stream de `AgentEvent` (`texto`, `ferramenta`, `arquivo-alterado`, `fim`, `erro`) e mais `retomar(sessao)` e `checarLogin()`.
- [x] Adapters: `claude` (`@anthropic-ai/claude-agent-sdk`), `codex` (`@openai/codex-sdk`) e `opencode` (`opencode serve` com `@opencode/client`, ADR-0025).
- [x] Aviso de dados ao conectar um provedor (ADR-0017): o texto das reuniões vai para o provedor, o áudio não; link da privacidade do provedor e lembrete dos termos. O aceite fica gravado com data e provedor.
- [x] Escopo de escrita por etapa (ADR-0020): permissão de escrita no provedor quando ele suporta e, sempre, conferência do diff antes do commit, revertendo o que estiver fora da pasta da etapa.
- [x] Cada execução é um job da ADR-0021: fechar o app no meio e reabrir continua a sessão do provedor.
- [x] `checarLogin()` em cada um: o CLI está instalado e logado, e em qual modo (assinatura ou chave de API, ADR-0022)? Se não, a tela mostra os comandos de login dos dois caminhos.
- [x] Skills em `src/main/modules/workflow/skills/<nome>/SKILL.md`, copiadas para dentro do projeto no formato que cada provedor lê (ADR-0007).
- [x] Uma skill de teste, `eco`: lê `projeto.yaml` e escreve `eco.md`.
- [x] Um chat por etapa: mensagens salvas no SQLite, com a sessão do provedor guardada para retomar.
- [x] Cancelar uma execução em andamento.
- [x] Commit automático no fim de uma execução que alterou arquivos.
- [x] Configurações: provedor padrão e provedor por etapa.
- [x] Trocar o provedor no meio da thread (como o T3 Code): a sessão nova começa com um repasse gerado pelo app (resumo da conversa, arquivos da etapa e o último pedido), já que as sessões dos provedores não são compatíveis entre si.
- [x] Diff inline dos arquivos alterados em cada execução, antes do commit.

## Fica fora
- As skills de verdade (fases 4 a 6).
- Campo para colar chave de API no app (ADR-0022: a chave fica no CLI ou no ambiente, nunca no app).

## Entregáveis
- Um teste de contrato do `AgentPort` que roda contra um adapter falso e, de forma manual, contra os três reais.

## Pronto quando
- [ ] A skill `eco` roda no Claude e no Codex, gera `eco.md` e um commit, com o stream visível na UI. (O OpenCode saiu do critério em 2026-12-25, por decisão do dono, que cancelou a assinatura; o adapter continua no app.)
  - Claude: `node scripts/smoke.mjs agente claude` → todos os checks `true` (stream, `ecoMd`, `commit` "reunioes: eco via claude").
  - OpenCode: `node scripts/smoke.mjs agente opencode` → todos os checks `true`, medido antes de ele sair do critério.
  - Codex: **bloqueado**. `node scripts/smoke.mjs agente codex` chega ao provedor, mas a conta responde "Your workspace is out of credits" (a UI mostra esse erro limpo). Falta rodar de novo com créditos.
- [ ] Com `ANTHROPIC_API_KEY` definida e sem login de assinatura, a skill `eco` roda no Claude e a tela mostra "chave de API". Não será testado por ora (decisão do dono, 2026-12-23).
  - **Pendente**: precisa de uma chave de API da pessoa. O parser do modo está coberto em `provider-events.test.ts`.
- [x] Sem login em um dos provedores, a tela diz qual comando rodar, e o app não trava.
  - `node scripts/smoke.mjs provedores` com o PATH sem os CLIs: os três aparecem "não instalado" com os comandos de instalar e logar; o app segue respondendo.
- [x] Cancelar no meio para o processo do provedor (nenhum processo `claude`, `codex` ou `opencode` sobra no Gerenciador de Tarefas).
  - Teste de contrato "cancelar no meio não deixa processo do provedor" (`agent-port.contract.test.ts`, manual com os provedores reais): passou, sem processo sobrando.
- [x] Mandar uma segunda mensagem no chat continua a mesma sessão.
  - `node scripts/smoke.mjs agente claude|opencode` → `mesmaSessao: true`, `umaSessao: true`.
- [x] Uma skill de teste que tenta escrever fora da sua pasta tem a alteração revertida e a execução termina com erro mostrando o arquivo.
  - Smoke `agente` → `foraDesfeito: true`, `foraErro: true` ("...foi barrada: fora.md").
- [x] Conectar um provedor pela primeira vez mostra o aviso de dados, e ele não volta depois de aceito.
  - Smoke `agente` → `avisoNoPrimeiroUso: true`, `avisoNaoVolta: true`.
- [ ] Trocar de Claude Code para Codex no meio da thread mantém o contexto: o Codex responde a uma pergunta sobre algo dito antes da troca.
  - **Bloqueado** pelo Codex sem créditos. O repasse está coberto em `run-agent.test.ts` ("trocar de provedor começa uma sessão nova com o repasse da conversa").

## Notas para o agente
- Os três SDKs disparam o CLI de cada ferramenta como processo filho. Rode-os no processo main, nunca no renderer.
- Limite as ferramentas do provedor à pasta do projeto (cwd e permissões). Nada de comandos de shell livres nesta fase.
- O uso de assinatura num app de terceiros tem ressalvas nos termos (ADR-0006). Leia antes de mudar como o login funciona.
