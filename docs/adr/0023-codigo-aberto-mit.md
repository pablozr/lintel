# 0023. Código aberto sob MIT, releases no próprio repositório

Estado: aceita
Data: 2026-12-17

Complementa a ADR-0013, sem substituí-la.

## Contexto
A ADR-0013 previa um repositório público só de releases, porque o código podia ficar privado e o app não pode embutir token. O código passa a ser aberto. As referências que vamos aproveitar (OpenWhispr, Meetily, T3 Code) são MIT.

## Decisão
- O código fica em `github.com/pablozr/lintel`, público, sob licença MIT.
- As releases saem do mesmo repositório. O electron-updater lê o provider GitHub dele, sem token.
- A proteção do repositório (2FA, tags `v*` protegidas, release só pelo Actions) vale para este repositório.

## Alternativas consideradas
- Código privado e repositório separado de releases: dois repositórios para manter sem motivo, já que o código é aberto.
- Apache-2.0: protege patentes, mas não há patente em jogo e a MIT combina com as referências.

## Consequências
- Qualquer pessoa vê o código e os docs. Nada sensível pode entrar no repositório: credenciais nunca, áudio nunca (ADR-0018).
- Código copiado de projetos MIT mantém o aviso de licença original.
