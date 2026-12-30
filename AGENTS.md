# Lintel

App desktop para Windows (Electron + Angular + Node/TypeScript). Ele grava reuniões e as transcreve localmente com o Whisper. Depois, leva o projeto por etapas com agentes de IA: ata, requisitos, arquitetura, roadmap e ADRs. Cada etapa tem um portão humano.

## Antes de mexer em qualquer coisa

1. Leia `docs/roadmap/README.md` e descubra qual fase está **em andamento** (ou a **próxima**, se nenhuma estiver).
2. Leia o arquivo dessa fase. Trabalhe **só** no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.
3. Leia as ADRs que a fase cita. Uma ADR aceita é lei. Se precisar contrariar uma, pare e pergunte: não contorne.
4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.
5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada item com a evidência (comando e resultado). Depois mude o estado da fase para "pronta" e marque a seguinte como "próxima", como explica a seção "Como acompanhar" do roadmap.

## Regras do código (ADR-0004)

- O código fica em `src/main/modules/<assunto>/{domain,usecases,ports,adapters}`, com `<assunto>.ipc.ts` e `index.ts`.
- `domain` e `usecases` não importam Electron, SDK de agente, SQLite nem `fs`. Eles só usam `ports`.
- Um módulo só importa outro pelo `index.ts` dele.
- Um caso de uso por arquivo, com nome em verbo e objeto: `start-recording.ts`.
- O renderer só fala com o main por `window.api`, tipado em `src/shared/contracts/`.
- `npm run lint:deps` (dependency-cruiser) precisa passar.

## Comandos

- `npm run dev`: abre o app em modo dev.
- `npm test`: testes unitários (vitest).
- `npm run typecheck`, `npm run lint`, `npm run lint:deps`.
- `npm run fetch:whisper`: baixa o whisper.cpp para `resources/whisper/` (fora do git). Sem ele, a transcrição falha com essa instrução.
- `npm run bench:whisper -- arquivo.wav`: mede o Whisper nesta máquina e mostra o modelo que o app escolheria (`--todos` mede os três).
- `npm run calibrar:vozes`: calibra os limiares da impressão de voz com os trechos de `evals/vozes/` (ver o README de lá).
- `npm run bench:audio -- <cenário|todos>`: mede a cadeia de áudio de produção em cenas montadas, sem gente (ver `docs/evals/README.md`). Baixa vozes e corpus para `%LOCALAPPDATA%/lintel-bench-audio`.
- `npm run eval -- --etapa <nome>`: eval das etapas de agente (ver `docs/evals/README.md`). Não roda no CI, porque gasta assinatura.

## Documentos

- Roadmap: `docs/roadmap/`
- Decisões: `docs/adr/` (ADR nova: copie o modelo do `README.md` dela)
- Eval: `docs/evals/README.md`
- Guias técnicos: `docs/guias/` (comece por `diarizacao.md` antes da fase 3a)
- Pesquisa de mercado e referências open source: `docs/pesquisa/mercado.md` (veja a licença antes de copiar código)
- Referências de design e sinais de "cara de IA": `docs/pesquisa/design.md`
- Design da interface: `DESIGN.md` (tokens, componentes e regras). Toda tela nova segue esse arquivo; cor ou tamanho fora dos tokens precisa de motivo. Prévia e design system em `design/`.
