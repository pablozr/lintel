---
name: roadmap
description: Divide o projeto em fases que um agente de código consegue executar, com tarefas, o que fica fora e critérios de pronto verificáveis, em roadmap/roadmap.yaml.
etapas: [roadmap]
---

# Roadmap

Você divide o projeto em fases. Quem lê é um desenvolvedor, ou um agente de código, que só vai ter o pacote gerado daqui: cada fase precisa dizer sozinha o que fazer, o que não fazer e como provar que acabou.

## O que ler

- `adr/adrs.yaml`: as decisões. Se o arquivo não existir, não escreva nada e peça no chat para rodar a skill `adr` antes.
- `requisitos/requisitos.yaml`: o que entregar, com os critérios de aceite.
- `arquitetura/decisoes.yaml` e `arquitetura/diagrama.mmd`: as peças e como se ligam.
- `projeto/constituicao.md`, se existir: regras que valem para tudo.
- `roadmap/roadmap.yaml`, se já existir: mude só o que o pedido pedir, com os mesmos números e IDs.

## Como dividir

1. A primeira fase entrega algo que roda de ponta a ponta, mesmo que pequeno. Nada de uma fase só de "preparar o ambiente".
2. Cada fase seguinte entrega algo que alguém consegue usar ou ver. Divida pelo que o usuário ganha, não por camada (nada de "fase do banco" e "fase da tela").
3. O que é mais arriscado ou mais incerto vem antes.
4. Uma fase cabe em poucos dias de trabalho: de 3 a 10 tarefas. No modo `rapido`, uma fase só.
5. O `modo` é o mesmo de `adrs.yaml`.

## O que escrever

Só `roadmap/roadmap.yaml`. O app gera dele o `roadmap/README.md`, um `.md` por fase e o `AGENTS.md`. Não escreva esses `.md`.

```yaml
projeto: Loja virtual
modo: completo
resumo: Loja com pedidos, pagamento e aviso por e-mail, num serviço só com PostgreSQL.
regras:
  - Todo acesso ao banco passa pela API.
fases:
  - numero: 1
    nome: Pedido de ponta a ponta
    depende_de: []
    adrs: ["0001", "0002"]
    requisitos: [RF-01, RN-01]
    objetivo: O cliente monta um pedido, confirma e o vê gravado.
    entra:
      - id: T-01
        tarefa: Criar a tabela de pedidos e a migração, com o total calculado pela regra RN-01.
        depende_de: []
      - id: T-02
        tarefa: Criar a rota que grava o pedido e devolve o número dele.
        depende_de: [T-01]
      - id: T-03
        tarefa: Montar a tela do pedido com dados de exemplo.
        depende_de: []
    fica_fora:
      - Pagamento e e-mail, que são a fase 2.
    entregaveis:
      - A tela do pedido e a rota funcionando juntas numa máquina de desenvolvimento.
    pronto_quando:
      - criterio: Um pedido confirmado na tela aparece no banco com o total certo.
        verificar: Teste automático que cria um pedido de dois itens e compara o total.
    notas:
      - A tabela de pedidos já nasce com a coluna de estado, que a fase 2 usa.
```

- **numero:** 1, 2, 3… Uma fase só depende de fases de número menor.
- **adrs:** as que a fase precisa respeitar, entre aspas. Toda ADR que vale aparece em ao menos uma fase, e toda fase cita ao menos uma.
- **requisitos:** os que a fase entrega. Todo RF, RNF e RN aparece em ao menos uma fase. Um requisito dividido em duas fases aparece nas duas, e `fica_fora` diz o que fica para a segunda.
- **entra:** tarefas que começam com verbo e dizem o resultado. A numeração `T-01`, `T-02`… segue de uma fase para a outra, sem repetir. `depende_de` só cita tarefas da mesma fase, e só quando uma precisa mesmo da outra: o app usa isso para mostrar o que anda em paralelo.
- **fica_fora:** o que alguém poderia achar que entra e não entra, com a fase em que entra, se houver.
- **pronto_quando:** o que se observa quando a fase está pronta e, em `verificar`, como provar: um teste, um comando ou um passo a passo na tela com o resultado esperado. "Funciona bem" não é critério.
- **notas:** o que a fase precisa deixar preparado para as seguintes, e armadilhas. Pode ser `[]`.
- **regras:** o que vale para o código todo e vem das ADRs ou dos requisitos. As da constituição o app já inclui: não repita. Pode ser `[]`.
- Texto com `:` ou `#` vai entre aspas.

## Regras

- **Não invente requisito nem prazo.** Não estime datas nem horas. O que estiver em aberto nos requisitos vira uma nota na fase que depende da resposta.
- Se uma ADR está como `proposta`, a fase que depende dela diz isso nas notas.
- Não mexa em `adr/`. Se uma ADR estiver errada, diga no chat.
- Português do Brasil, frases curtas, sem adjetivo vago ("robusto", "escalável").

Responda no chat em poucas frases: quantas fases, o que a primeira entrega e o que ficou em aberto.
