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

## Instalar e distribuir

### Assinatura do instalador

- **Objetivo:** o Windows abrir o instalador e a atualização sem bloquear. Hoje o Smart App Control do Windows 11 às vezes barra os dois, sem "Executar assim mesmo" ([contorno](../guias/smart-app-control.md)).
- **Pronto quando:** `Get-AuthenticodeSignature` devolve `Valid` no instalador e no `.exe` do app gerados pela CI, e a atualização automática passa numa máquina com o Smart App Control ligado.
- **Caminhos:**
  - [SignPath Foundation](https://signpath.org/terms): grátis para código aberto. Exige licença OSI, build automatizado, MFA para todos, aprovação manual de cada versão e um texto na página do projeto. Quem aparece como autor é "SignPath Foundation".
  - Certum Open Source: cerca de €25/ano (3º).
  - Azure Artifact Signing: descartado por enquanto, porque o Brasil não está na [lista de países](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options).
- **Toca:** ADR-0013, que precisa ser revista.

### Onboarding de outros devs

- **Objetivo:** quem nunca viu o app instalar e chegar à primeira ata sem ajuda.
- **Pronto quando:** uma pessoa de fora da equipe, numa máquina limpa, instala, conecta um provedor, baixa os modelos de voz e gera uma ata de reunião de exemplo, sem perguntar nada.
- **Toca:** ADR-0006 e ADR-0017 (contas e aviso de dados).

### Importar projeto de outra máquina

- **Objetivo:** abrir no Lintel uma pasta clonada do git e ver as etapas, aprovações e documentos.
- **Pronto quando:** um projeto criado na máquina A, clonado na B, abre com as mesmas etapas aprovadas e as mesmas versões. O que não vai pelo git (áudio e vozes) aparece como ausente, sem erro.
- **Toca:** ADR-0008 (a pasta é a fonte da verdade) e ADR-0018 (áudio fora do git).

### Mac e Linux

- **Objetivo:** o mesmo fluxo fora do Windows.
- **Pronto quando:** a CI gera o pacote de cada sistema, e uma gravação de duas trilhas passa no `bench:audio` em cada um.
- **Atenção:** o trabalho está na captura do som do sistema e na assinatura (no Mac, a conta de desenvolvedor da Apple é paga). No Mac, o Foresight do Google e o Granola já disputam o espaço; no Windows, há menos opções locais.
- **Toca:** ADR-0013, ADR-0019 e ADR-0027.
