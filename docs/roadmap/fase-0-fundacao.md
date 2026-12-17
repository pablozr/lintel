# Fase 0: Fundação e entrega

Estado: em andamento
Depende de: nada
ADRs: 0001, 0002, 0003, 0004, 0013, 0022, 0023

## Objetivo
Um app Electron vazio, com as camadas certas, que se instala pelo GitHub e se atualiza sozinho. A atualização entra primeiro porque é barata agora e cara depois.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [ ] Repositório com Electron, Angular (renderer), esbuild ou tsup (main e preload) e TypeScript estrito.
- [ ] Estrutura de pastas da ADR-0004, com os quatro módulos vazios (`projects`, `meetings`, `workflow`, `artifacts`) e `platform/`.
- [ ] Contrato IPC em `src/shared/contracts/`, preload com `contextBridge` e janela com `contextIsolation: true`, `nodeIntegration: false` e `sandbox: true`.
- [ ] Um canal de exemplo de ponta a ponta: `app:version` devolve a versão e o Angular mostra.
- [ ] vitest, ESLint e dependency-cruiser com as regras da ADR-0004.
- [ ] CI no GitHub Actions: typecheck, lint, lint:deps e test em todo push.
- [ ] electron-builder gerando um instalador NSIS **sem assinatura**.
- [ ] electron-updater com provider GitHub Releases: checa ao abrir, baixa em segundo plano e pergunta "reiniciar para atualizar?".
- [ ] Workflow de release: uma tag `v*` gera o build e publica o Release.
- [ ] Repositório público `pablozr/lintel` (ADR-0023), protegido: 2FA na conta, tags `v*` que não podem ser apagadas nem movidas, e o Release publicado só pelo GitHub Actions (o update não é assinado, ADR-0013).

## Fica fora
- Assinatura de código (backlog).
- Qualquer regra de negócio.
- Linux e Mac.

## Entregáveis
- `npm run dev`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run lint:deps`, `npm run dist`.
- `.github/workflows/ci.yml` e `.github/workflows/release.yml`.

## Pronto quando
- [ ] `npm run dev` abre a janela com a versão vinda do main por IPC.
- [ ] No renderer, `require`, `process` e `window.require` são `undefined`.
- [ ] Um import proibido de propósito (`domain` importando `electron`) faz o `lint:deps` falhar.
- [ ] O CI fica verde num push.
- [ ] Apagar ou mover uma tag `v*` já publicada é bloqueado pela proteção de tags.
- [ ] Instalar a v0.0.1 pelo Release, publicar a v0.0.2 e ver o app instalado oferecer a atualização e subir para 0.0.2.

## Notas para o agente
- A atualização automática usa o instalador **NSIS** com o electron-updater (o Squirrel também atualiza, mas a ADR-0013 escolheu o NSIS). Um zip ou portável não se atualiza sozinho. O zip pode existir como download extra, mas não é o caminho de atualização.
- Sem assinatura, o Windows mostra o aviso do SmartScreen na primeira instalação ("Mais informações → Executar assim mesmo"). Atualizações depois disso não mostram o aviso.
- Releases em repositório privado obrigam a embutir um token no app. Não faça isso: veja a ADR-0013.
