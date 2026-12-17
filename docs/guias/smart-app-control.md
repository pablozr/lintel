# Rodar o Lintel com o Smart App Control ligado

Contorno temporário, enquanto o instalador não é assinado ([ADR-0013](../adr/0013-distribuicao-github-releases.md), item de assinatura no [backlog](../roadmap/backlog.md)). Não desligue o Smart App Control: no Windows 11 isso é difícil de desfazer.

## O que acontece

O Smart App Control consulta a nuvem do Defender antes de rodar um exe sem assinatura. Se a consulta responde, o exe roda. Se ela falha, o Windows bloqueia sem oferecer "Executar assim mesmo" e pode guardar o veto para aquele arquivo (o mesmo hash). O instalador e o `Lintel.exe` de cada versão têm hash novo, então o bloqueio é intermitente.

Sintomas:
- `npm run dist` falha com `spawn UNKNOWN`. O electron-builder executa o desinstalador temporário do NSIS, e é ele que o Windows barra.
- O `Lintel-Setup-<versão>.exe` não abre, ou o app instalado não abre.

`npm run dev` e `npm run smoke` não passam por esse problema na prática.

## Contorno

1. **Build local:** se `npm run dist` falhar com `spawn UNKNOWN`, rode de novo depois de alguns segundos.
2. **Instalar:** rode o instalador de novo se for bloqueado. Em silêncio: `Start-Process .\release\Lintel-Setup-<versão>.exe -ArgumentList '/S' -Wait`. O app vai para `%LOCALAPPDATA%\Programs\lintel\Lintel.exe`.
3. **Veto guardado:** se um `Lintel.exe` continua bloqueado depois de várias tentativas, o veto ficou em cache para aquele arquivo. Gere um build novo (de preferência com outra versão) para mudar o hash.
4. **Só para rodar, sem instalador:** `npx electron-builder --win dir --publish never` gera `release/win-unpacked/Lintel.exe`. Esse modo não tem `app-update.yml`, então não se atualiza sozinho.
5. **Desinstalar:** `& "$env:LOCALAPPDATA\Programs\lintel\Uninstall Lintel.exe" /S /currentuser`.

Para confirmar que o bloqueio foi do Smart App Control, veja o log `Microsoft-Windows-CodeIntegrity/Operational` (eventos 3033, 3077 e 3118). `DefenderCloudHTTPCode=0xc8000000` no 3118 indica que a consulta à nuvem falhou.

```powershell
Get-WinEvent -LogName 'Microsoft-Windows-CodeIntegrity/Operational' -MaxEvents 10 |
  Where-Object Id -in 3033,3077,3118 | Format-List TimeCreated, Id, Message
```

## O que não resolve

- `win.signAndEditExecutable: false`: o `electron.exe` do npm já vem sem assinatura, então não há assinatura para preservar, e o exe perde nome, versão e ícone do Lintel.
- Certificado autoassinado: o Smart App Control só aceita emissor confiável pela Microsoft.

## Teste de atualização

A prova de que instalar e atualizar funciona roda no GitHub Actions, onde não há Smart App Control: workflow `update-e2e.yml` (manual, `gh workflow run update-e2e.yml -f from=vX -f to=vY`).

## Quando apagar este guia

Quando o instalador for assinado. Até lá, uma atualização automática pode falhar na máquina de quem tem o Smart App Control ligado.
