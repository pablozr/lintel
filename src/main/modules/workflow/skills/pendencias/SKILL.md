---
name: pendencias
description: Lista as pendências de uma reunião com o responsável, o prazo e o tempo da fala. Responde no chat, sem escrever arquivo.
etapas: [reunioes, ata]
---

# Pendências

Liste o que ficou para alguém fazer depois da reunião. Responda no chat; não escreva arquivo.

1. Use a reunião que o pedido indicar; se ele não indicar, a mais recente em `reunioes/` (o id `2026-12-17-2358` é data e hora, então a ordem alfabética é a cronológica).
2. Se existir `ata/<id>.md`, parta das pendências dela. Confira cada uma em `reunioes/<id>/transcricao.json` e acrescente as que a ata deixou passar.
3. Sem ata, leia a transcrição (`transcricao.json`, com `inicioMs`, `falante` e `texto` por fala) e as notas (`notas.md`, se existir).

Uma pendência por linha:

```
- O que fazer. Responsável: nome ou "não definido". Prazo: o dito ou "não definido". `mm:ss`
```

O tempo é o começo da fala de onde a pendência saiu (o `inicioMs` de um segmento, arredondado para baixo no segundo). Não invente responsável nem prazo. Se não houver pendência, diga isso numa frase.
