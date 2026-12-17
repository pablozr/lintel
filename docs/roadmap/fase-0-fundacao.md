# Fase 0: Fundação e entrega

Estado: em andamento
Depende de: nada
ADRs: 0001, 0002, 0003, 0004, 0013, 0022, 0023

## Objetivo
Um app Electron vazio, com as camadas certas, que se instala pelo GitHub e se atualiza sozinho. A atualização entra primeiro porque é barata agora e cara depois.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [x] Repositório com Electron, Angular (renderer), esbuild ou tsup (main e preload) e TypeScript estrito.
- [x] Estrutura de pastas da ADR-0004, com os quatro módulos vazios (`projects`, `meetings`, `workflow`, `artifacts`) e `platform/`.
- [x] Contrato IPC em `src/shared/contracts/`, preload com `contextBridge` e janela com `contextIsolation: true`, `nodeIntegration: false` e `sandbox: true`.
- [x] Um canal de exemplo de ponta a ponta: `app:version` devolve a versão e o Angular mostra.
- [x] vitest, ESLint e dependency-cruiser com as regras da ADR-0004.
- [x] CI no GitHub Actions: typecheck, lint, lint:deps e test em todo push.
- [x] electron-builder gerando um instalador NSIS **sem assinatura**.
- [x] electron-updater com provider GitHub Releases: checa ao abrir, baixa em segundo plano e pergunta "reiniciar para atualizar?".
- [x] Workflow de release: uma tag `v*` gera o build e publica o Release.
- [ ] Repositório público `pablozr/lintel` (ADR-0023), protegido: 2FA na conta, tags `v*` que não podem ser apagadas nem movidas, e o Release publicado só pelo GitHub Actions (o update não é assinado, ADR-0013). Falta confirmar o 2FA: o token do `gh` não lê esse campo.

## Fica fora
- Assinatura de código (backlog).
- Qualquer regra de negócio.
- Linux e Mac.

## Entregáveis
- `npm run dev`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run lint:deps`, `npm run dist`.
- `.github/workflows/ci.yml` e `.github/workflows/release.yml`.

## Pronto quando
- [x] `npm run dev` abre a janela com a versão vinda do main por IPC. Evidência: `npm run dev` abriu a janela "Lintel"; `npm run smoke` leu `version: "0.0.1"` no `[data-testid=app-version]`.
- [x] No renderer, `require`, `process` e `window.require` são `undefined`. Evidência: `npm run smoke` → `{"ok":true,"require":"undefined","process":"undefined","windowRequire":"undefined","api":"object"}`, também no CI.
- [x] Um import proibido de propósito (`domain` importando `electron`) faz o `lint:deps` falhar. Evidência: `test/deps-rules.test.ts` roda o dependency-cruiser sobre `test/fixtures/deps` e recebe `domain-e-usecases-sem-infra` e `modulo-so-pelo-index` (2 erros).
- [x] O CI fica verde num push. Evidência: runs 50078196364 e o do commit 908710b, `success` em typecheck, lint, lint:deps, test, build e smoke.
- [x] Apagar ou mover uma tag `v*` já publicada é bloqueado pela proteção de tags. Evidência: ruleset 29813425; `git push origin :refs/tags/v0.0.1` → "Cannot delete this tag"; `git push -f origin HEAD~1:refs/tags/v0.0.1` → "Cannot force-push to this tag".
- [ ] Instalar a v0.0.1 pelo Release, publicar a v0.0.2 e ver o app instalado oferecer a atualização e subir para 0.0.2.

## Notas para o agente
- A atualização automática usa o instalador **NSIS** com o electron-updater (o Squirrel também atualiza, mas a ADR-0013 escolheu o NSIS). Um zip ou portável não se atualiza sozinho. O zip pode existir como download extra, mas não é o caminho de atualização.
- Sem assinatura, o Windows mostra o aviso do SmartScreen na primeira instalação ("Mais informações → Executar assim mesmo"). Atualizações depois disso não mostram o aviso.
- Releases em repositório privado obrigam a embutir um token no app. Não faça isso: veja a ADR-0013.
