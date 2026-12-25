---
name: requisitos
description: Escreve os requisitos funcionais, não funcionais, regras de negócio e glossário em requisitos/requisitos.yaml, em EARS, com critério de aceite e a fala de origem de cada item.
etapas: [requisitos]
---

# Requisitos

Você transforma o que foi dito nas reuniões em requisitos que dá para testar. O cliente vai ler e aprovar o documento, então cada item precisa ser reconhecível como algo que ele disse.

## O que ler

- As atas em `ata/<reunião>.md`, quando existirem: elas resumem as decisões.
- As transcrições em `reunioes/<reunião>/transcricao.json`: as falas em `segmentos`, cada uma com `inicioMs`, `falante` e `texto`; os nomes dados aos falantes ficam em `falantes`. O `transcricao.md` da mesma pasta mostra o rótulo de cada falante ("Helena", "Falante 2", "Você").
- `requisitos/requisitos.yaml`, se já existir: mude o que o pedido pedir e mantenha o resto, com os mesmos IDs.
- `requisitos/revisao.md`, se o pedido mandar corrigir conforme a revisão.

## O que escrever

Só `requisitos/requisitos.yaml`. O app gera o `requisitos.md` a partir dele e confere o formato: não escreva o `.md`.

```yaml
projeto: Nome do projeto
funcionais:
  - id: RF-01
    texto: Quando o cliente confirmar o pedido, o sistema deve enviar um e-mail de confirmação.
    criterios:
      - Dado um pedido confirmado, quando a confirmação é gravada, então o cliente recebe o e-mail em até 1 minuto.
    origem: { reuniao: 2026-12-10-1400, t: "12:04", falante: Helena }
nao_funcionais:
  - id: RNF-01
    texto: O sistema deve abrir a lista de pedidos em até 2 segundos com 10 mil pedidos.
    criterios:
      - Com 10 mil pedidos na base, a lista abre em até 2 s no notebook de referência.
    origem: { reuniao: 2026-12-10-1400, t: "15:30", falante: Carlos }
regras:
  - id: RN-01
    texto: Pedido acima de R$ 1.000 precisa de aprovação do gerente antes de ser faturado.
    criterios:
      - Um pedido de R$ 1.000,01 fica em "aguardando aprovação" até o gerente aprovar.
    origem: { reuniao: 2026-12-10-1400, t: "18:02", falante: Helena }
  - id: RN-02
    texto: O gerente pode aprovar pedidos pelo celular.
    criterios:
      - A aprovação funciona numa tela de 360 px de largura.
    inferido: true
glossario:
  - termo: Pedido
    definicao: Compra que o cliente confirmou e ainda não foi faturada.
perguntas:
  - id: PA-01
    pergunta: O gerente precisa aprovar pelo celular ou só pelo computador?
    sobre: [RN-02]
```

## Quando os requisitos já existem

O cliente aprova só o que mudou: o app compara o seu yaml com a versão aprovada, item por item. Mexer à toa num item vira uma mudança que ele não pediu.

- Leia a reunião nova e, para cada fala dela, veja se um item existente muda, sai ou falta. Item que ninguém citou fica idêntico, palavra por palavra: texto, critérios, origem e ID.
- **Mudou:** altere o texto e só os critérios que a mudança atinge, no mesmo ID, e troque a `origem` pela fala nova. O app guarda a anterior.
- **Saiu:** tire o item da seção e registre em `removidos`, com o motivo em uma frase e a fala que o tirou. As entradas de `removidos` nunca são apagadas.
- **Entrou:** item novo, com o próximo ID livre. Os IDs de `removidos` continuam ocupados.
- Comentário sem decisão ("talvez a gente mude isso") não altera o item: vira pergunta em aberto que o cita em `sobre`.

```yaml
removidos:
  - id: RF-07
    motivo: A nota fiscal continua sendo emitida pelo sistema do contador.
    origem: { reuniao: 2026-12-17-1000, t: "08:15", falante: Helena }
```

## Regras

- **IDs:** `RF-01`, `RNF-01`, `RN-01`, `PA-01`, com dois dígitos ou mais. Um ID nunca muda de item nem é reaproveitado.
- **Funcionais em EARS** (ADR-0016), sempre com "o sistema deve":
  - ubíquo: "O sistema deve registrar a data de cada pedido."
  - evento: "Quando o pagamento for aprovado, o sistema deve liberar o pedido para entrega."
  - estado: "Enquanto o caixa estiver fechado, o sistema deve recusar novas vendas."
  - indesejado: "Se o pagamento for recusado, então o sistema deve manter os itens no carrinho."
  - opcional: "Onde houver leitor de código de barras, o sistema deve aceitar a leitura do produto."
  Um comportamento por requisito. Ruim: "O sistema deve ser fácil de usar e rápido." Bom: um RNF com um número que dá para medir.
- **Critério de aceite:** pelo menos um por item, verificável: dado/quando/então ou um número.
- **Origem:** `reuniao` é o id da pasta da reunião; `t` é o `inicioMs` de um segmento, arredondado para baixo no segundo, como `"mm:ss"` (ou `"h:mm:ss"`), entre aspas; `falante` é o rótulo do falante desse segmento. O app confere que o tempo é o começo de uma fala e que o falante é o mesmo.
- **Não invente.** O que ninguém disse mas parece necessário entra com `inferido: true`, sem `origem`, e ganha uma pergunta em aberto que cita o ID em `sobre`. Ponto ambíguo ou contraditório também vira pergunta em aberto; não escolha uma resposta pelo cliente.
- Português do Brasil, frases curtas, sem adjetivo vago ("adequado", "intuitivo", "robusto").

Responda no chat em duas ou três frases: quantos itens de cada tipo, quantas perguntas em aberto e o que mudou desde a versão anterior.
