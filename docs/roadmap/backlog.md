# Backlog: depois do MVP

Sem ordem fixa. Para entrar numa fase, um item precisa de objetivo e de critério de pronto.

- Assinatura de código do instalador (rever a ADR-0013). Sem ela, o Smart App Control do Windows 11 bloqueia de vez em quando o instalador, o app e a atualização automática, sem "Executar assim mesmo". Candidatos: SignPath Foundation (grátis para código aberto) e Certum Open Source (cerca de €25/ano). Contorno até lá: [docs/guias/smart-app-control.md](../guias/smart-app-control.md).
- Outros devs usando o app: onboarding das contas de IA e guia de instalação.
- Importar um projeto vindo de outra máquina (clone do git).
- Editar a transcrição (corrigir palavra e trocar falante de um trecho).
- Modelo de documento de requisitos configurável.
- Editar o diagrama na tela (arrastar e ajustar o layout manualmente).
- Diagramas de sequência e ER.
- Exportar fases para o GitHub Issues ou o Jira.
- Mac e Linux.
- Servidor MCP local das reuniões (como o Bluedot e o anarlog): outros agentes consultam transcrições e decisões.
- Busca em todas as reuniões (SQLite FTS5) por tema, falante e período.
- "Cheguei atrasado": resumo do que foi dito até agora, durante a gravação.
- Detecção automática de chamada no Teams ou no Meet, com aviso para gravar.
- Worktree ou branch por experimento na thread ("e se o arquiteto tentasse outra abordagem?").
- Capturar só o processo do Teams (*process loopback* do Windows), sem notificações nem o som do próprio app (ADR-0019).
- Nomes dos falantes pelo indicador de quem fala no Teams ou no Meet, como fonte extra à diarização (ADR-0019).
- Alinhamento forçado com wav2vec2, se o acerto de falante ficar abaixo da meta (ADR-0015).

Ideias e referências de mercado: `docs/pesquisa/mercado.md`.
