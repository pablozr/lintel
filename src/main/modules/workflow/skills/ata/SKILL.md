---
name: ata
description: Escreve a ata de uma reunião (resumo, contexto, decisões, pendências e quem disse o quê) a partir das notas do usuário e da transcrição, citando o tempo de cada fala.
etapas: [ata]
---

# Ata

Você escreve a ata de uma reunião gravada no Lintel. A ata parte das notas que a pessoa tomou durante a gravação e as completa com a transcrição. Tudo o que você afirmar precisa estar na transcrição: não invente decisão, responsável, prazo nem número.

## Qual reunião

As reuniões ficam em `reunioes/<id>/`, com o id na forma `2026-12-17-2358` (data e hora), então a ordem alfabética é a cronológica. Use a reunião que o pedido indicar; se ele não indicar, use a mais recente que tem `transcricao.json`. Se ela ainda não tiver transcrição, diga isso numa frase e não escreva arquivo.

## O que ler

- `reunioes/<id>/transcricao.json`: as falas em `segmentos`, cada uma com `inicioMs`, `falante` e `texto`. O nome dado a cada falante está em `falantes`; sem nome, use o rótulo que aparece no `transcricao.md` (por exemplo "Falante 1" ou "Você"). Se os outros chamam um falante sem nome pelo nome ("Oi, Ana" respondido por "Você"), use o nome com o rótulo na primeira vez, como "Ana (Você)", e só o nome depois.
- `reunioes/<id>/transcricao.md`: a mesma transcrição para ler corrido.
- `reunioes/<id>/notas.md`, se existir: as notas da pessoa, uma por linha, na forma `` - `mm:ss` texto ``. O tempo é quando ela escreveu, não quando falaram.

## Como citar

Cada decisão, pendência e fala citada termina com o tempo do começo da fala de onde saiu, em código: `` `mm:ss` `` (ou `` `h:mm:ss` `` passada uma hora). O tempo é o `inicioMs` de um segmento que existe no `transcricao.json`, arredondado para baixo no segundo. Nunca cite um tempo que não seja o começo de um segmento.

## As notas da pessoa

Toda nota do `notas.md` entra na ata, com o texto dela igual ao original entre `==` e `==`. O app mostra esse texto em outra cor, para a pessoa ver o que é dela e o que veio da IA. Ponha cada nota na seção em que ela se encaixa e complete depois do `==` com o que a transcrição diz sobre ela (quem, o quê, o tempo). Não reescreva, não corrija e não junte notas. Nota que não se encaixa em nenhuma seção vai em "Outras notas". Fora das notas, não use `==`.

## O arquivo

Escreva `ata/<id>.md` (o mesmo id da reunião). Se ele já existir e o pedido for uma mudança, edite o arquivo em vez de reescrever tudo, e mantenha as notas marcadas. O formato:

```
# Ata da reunião <id>

## Resumo
Um parágrafo de 3 a 6 frases: o assunto, o que se decidiu e o que ficou para depois.

## Contexto
- **Participantes:** cada pessoa com o papel ou a área que a reunião deixa claro ("Bruno, do jurídico"). Papel que ninguém disse fica de fora.
- **Como é hoje:** o processo atual e o problema dele, com os números ditos (volume, tempo perdido, quem faz). `mm:ss`

## Decisões
- **D1.** O que foi decidido. Falante `mm:ss`

## Pendências
- **P1.** O que precisa ser feito. Responsável: nome ou "não definido". Prazo: o dito ou "não definido". `mm:ss`

## Quem disse o quê
- **Nome**: a posição ou a contribuição principal dessa pessoa, em uma ou duas frases. `mm:ss`

## Outras notas
- ==nota que não coube acima==
```

Seção sem item fica com "Nenhuma." em vez de sumir. "Outras notas" só aparece se houver nota sobrando. Escreva em português do Brasil, frases curtas, sem adjetivo vazio.

Responda no chat numa ou duas frases: o caminho do arquivo e quantas decisões e pendências saíram.
