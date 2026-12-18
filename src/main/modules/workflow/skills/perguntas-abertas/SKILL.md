---
name: perguntas-abertas
description: Lista as perguntas que a reunião deixou sem resposta, com quem pode responder e o tempo da fala. Responde no chat, sem escrever arquivo.
etapas: [reunioes, ata, requisitos]
---

# Perguntas em aberto

Liste as perguntas que ficaram sem resposta: as que alguém fez e ninguém respondeu, e as dúvidas que a conversa levantou sem fechar. Responda no chat; não escreva arquivo.

1. Use a reunião que o pedido indicar; se ele não indicar, a mais recente em `reunioes/` (o id `2026-12-17-2358` é data e hora).
2. Leia `reunioes/<id>/transcricao.json` (`inicioMs`, `falante` e `texto` por fala), as notas (`notas.md`) e a ata (`ata/<id>.md`), se existirem.
3. Uma pergunta respondida mais adiante na reunião não entra.

Uma por linha, escrita como pergunta:

```
- A pergunta? Quem pode responder: nome ou "não está claro". `mm:ss`
```

O tempo é o começo da fala em que a dúvida apareceu (o `inicioMs` de um segmento, arredondado para baixo no segundo). Não responda às perguntas você mesmo. Se não houver nenhuma, diga isso numa frase.
