# 0013. Distribuição e atualização pelo GitHub Releases, sem assinatura

Estado: aceita
Data: 2026-12-14

## Contexto
Por enquanto, só o usuário instala o app, nos notebooks da empresa. O TI permite instalar `.exe` sem assinatura. Ainda não há budget para certificado de assinatura de código. O usuário quer atualização automática desde já.

## Decisão
- electron-builder com o alvo **NSIS** (instalador), sem assinatura. Um zip portável pode sair como download extra, mas não se atualiza sozinho.
- electron-updater com o provider GitHub Releases: checa ao abrir, baixa em segundo plano e pergunta se pode reiniciar.
- O release sai do GitHub Actions ao criar uma tag `v*`.
- As releases ficam num repositório **público** só de releases (o código pode ficar privado), para o app não precisar embutir um token.

## Alternativas consideradas
- Só zip, atualizado à mão: não atende ao pedido de atualização automática.
- Releases no repositório privado: exige um token do GitHub dentro do app, que qualquer um extrai.
- Squirrel.Windows (Electron Forge): funciona, mas o NSIS com o electron-updater tem mais documentação para o GitHub.

## Consequências
- Na primeira instalação aparece o aviso do SmartScreen. Some quando houver assinatura (backlog).
- Os binários ficam públicos. Não pode haver nada sensível dentro do app (não há: sem credenciais, ADR-0006).
- **Pendente:** confirmar se um repositório público de releases é aceitável para a empresa. Se não for, a alternativa é um provider genérico (pasta de rede ou servidor de arquivos interno).
