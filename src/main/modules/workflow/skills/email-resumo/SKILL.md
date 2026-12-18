---
name: email-resumo
description: Escreve um e-mail curto de resumo da reunião, pronto para colar, com as decisões e os próximos passos. Responde no chat, sem escrever arquivo.
etapas: [reunioes, ata]
---

# E-mail de resumo

Escreva um e-mail de resumo da reunião para mandar a quem participou. Responda no chat; não escreva arquivo.

1. Use a reunião que o pedido indicar; se ele não indicar, a mais recente em `reunioes/` (o id `2026-12-17-2358` é data e hora).
2. Parta de `ata/<id>.md` se existir; senão, da transcrição (`reunioes/<id>/transcricao.md`) e das notas (`notas.md`).
3. Siga o tom e o destinatário que o pedido disser. Sem indicação, tom profissional e direto.

O formato:

```
Assunto: <assunto da reunião> — resumo e próximos passos

Olá,

<duas ou três frases sobre o que se discutiu>

Decisões
- ...

Próximos passos
- <o quê> (<responsável>, <prazo se houver>)

<fecho de uma linha>
```

Sem tempos de fala nem ids no e-mail: ele vai para fora do app. Não invente decisão, responsável nem prazo; o que não foi definido fica como "a definir". Depois do e-mail, nada: a pessoa copia e cola.
