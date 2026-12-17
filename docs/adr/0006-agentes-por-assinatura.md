# 0006. Três agentes pelo login de assinatura, via SDKs oficiais

Estado: aceita (o pacote do OpenCode e o uso dos CLIs instalados foram corrigidos pela 0025)
Data: 2026-12-14

## Contexto
O usuário quer usar as assinaturas que já paga (Claude, ChatGPT e outras via OpenCode), não chave de API. Os SDKs oficiais rodam o CLI de cada ferramenta e herdam o login dele. Bibliotecas genéricas (Vercel AI SDK) são feitas para chave de API e nivelam os recursos por baixo (skills, subagentes, sessões).

## Decisão
- Um `AgentPort` e três adapters desde o MVP: `@anthropic-ai/claude-agent-sdk`, `@openai/codex-sdk` e `@opencode-ai/sdk`.
- O login é sempre o do CLI na máquina do usuário. O app nunca guarda credenciais.
- O app checa o login e orienta o usuário, sem fazer o login por ele.
- Recursos que só um agente tem (subagentes, por exemplo) são opcionais no port: o adapter avisa se suporta e o workflow cai para a execução em sequência.

## Alternativas consideradas
- Só o Claude no MVP, com os outros depois: menos trabalho, mas valida a abstração tarde.
- Vercel AI SDK ou chave de API: custo por token e perda das skills e das sessões dos CLIs.

## Consequências
- A fase 2 fica maior. Em troca, o port é provado com três implementações reais desde cedo.
- **Risco aceito:** a documentação do Claude Agent SDK diz que produtos de terceiros não devem oferecer o login do claude.ai sem aprovação, e os planos Pro/Max são de uso pessoal. Mitigação: o app é pessoal, roda local e usa o CLI já logado pelo próprio usuário. Se o app for distribuído a outras pessoas, revisite esta ADR: ofereça o login empresarial ou uma chave de API pelo mesmo port.
- Os SDKs mudam rápido. Fixe as versões e teste os três adapters a cada atualização.
