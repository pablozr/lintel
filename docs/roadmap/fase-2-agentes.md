# Fase 2: Provedores de IA, três adapters e skills

> Vocabulário: o fluxo do app é prompt chaining (uma etapa por vez, cada uma com portão humano). "Provedor" é o motor que roda a etapa: Claude Code, Codex ou OpenCode, intercambiáveis. Não são três agentes conversando entre si.

Estado: não iniciada
Depende de: 1
ADRs: 0005, 0006, 0007, 0017, 0020, 0021, 0022

## Objetivo
Rodar uma skill na pasta do projeto com Claude Code, Codex ou OpenCode, à escolha, usando o login que a pessoa já tem. O progresso aparece em stream na tela e o resultado vira arquivo e commit.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [ ] Um `AgentPort` com `run(skill, pasta, mensagens, sinal de cancelamento)`, que devolve um stream de `AgentEvent` (`texto`, `ferramenta`, `arquivo-alterado`, `fim`, `erro`) e mais `retomar(sessao)` e `checarLogin()`.
- [ ] Adapters: `claude` (`@anthropic-ai/claude-agent-sdk`), `codex` (`@openai/codex-sdk`) e `opencode` (`@opencode-ai/sdk`).
- [ ] Aviso de dados ao conectar um provedor (ADR-0017): o texto das reuniões vai para o provedor, o áudio não; link da privacidade do provedor e lembrete dos termos. O aceite fica gravado com data e provedor.
- [ ] Escopo de escrita por etapa (ADR-0020): permissão de escrita no provedor quando ele suporta e, sempre, conferência do diff antes do commit, revertendo o que estiver fora da pasta da etapa.
- [ ] Cada execução é um job da ADR-0021: fechar o app no meio e reabrir continua a sessão do provedor.
- [ ] `checarLogin()` em cada um: o CLI está instalado e logado, e em qual modo (assinatura ou chave de API, ADR-0022)? Se não, a tela mostra os comandos de login dos dois caminhos.
- [ ] Skills em `src/main/modules/workflow/skills/<nome>/SKILL.md`, copiadas para dentro do projeto no formato que cada provedor lê (ADR-0007).
- [ ] Uma skill de teste, `eco`: lê `projeto.yaml` e escreve `eco.md`.
- [ ] Um chat por etapa: mensagens salvas no SQLite, com a sessão do provedor guardada para retomar.
- [ ] Cancelar uma execução em andamento.
- [ ] Commit automático no fim de uma execução que alterou arquivos.
- [ ] Configurações: provedor padrão e provedor por etapa.
- [ ] Trocar o provedor no meio da thread (como o T3 Code): a sessão nova começa com um repasse gerado pelo app (resumo da conversa, arquivos da etapa e o último pedido), já que as sessões dos provedores não são compatíveis entre si.
- [ ] Diff inline dos arquivos alterados em cada execução, antes do commit.

## Fica fora
- As skills de verdade (fases 4 a 6).
- Campo para colar chave de API no app (ADR-0022: a chave fica no CLI ou no ambiente, nunca no app).

## Entregáveis
- Um teste de contrato do `AgentPort` que roda contra um adapter falso e, de forma manual, contra os três reais.

## Pronto quando
- [ ] A skill `eco` roda nos três provedores, gera `eco.md` e um commit, com o stream visível na UI.
- [ ] Com `ANTHROPIC_API_KEY` definida e sem login de assinatura, a skill `eco` roda no Claude e a tela mostra "chave de API".
- [ ] Sem login em um dos provedores, a tela diz qual comando rodar, e o app não trava.
- [ ] Cancelar no meio para o processo do provedor (nenhum processo `claude`, `codex` ou `opencode` sobra no Gerenciador de Tarefas).
- [ ] Mandar uma segunda mensagem no chat continua a mesma sessão.
- [ ] Uma skill de teste que tenta escrever fora da sua pasta tem a alteração revertida e a execução termina com erro mostrando o arquivo.
- [ ] Conectar um provedor pela primeira vez mostra o aviso de dados, e ele não volta depois de aceito.
- [ ] Trocar de Claude Code para Codex no meio da thread mantém o contexto: o Codex responde a uma pergunta sobre algo dito antes da troca.

## Notas para o agente
- Os três SDKs disparam o CLI de cada ferramenta como processo filho. Rode-os no processo main, nunca no renderer.
- Limite as ferramentas do provedor à pasta do projeto (cwd e permissões). Nada de comandos de shell livres nesta fase.
- O uso de assinatura num app de terceiros tem ressalvas nos termos (ADR-0006). Leia antes de mudar como o login funciona.
