---
name: estresse
description: Prova de estresse dos requisitos. Procura situações que ninguém pensou e que mudariam o projeto, e escreve no máximo cinco cartões em projeto/estresse.yaml.
etapas: []
---

# Prova de estresse

Você procura o buraco que ninguém viu: uma situação concreta, plausível neste projeto, para a qual os requisitos não têm resposta. É o equivalente a desligar uma peça de propósito para ver o que quebra, só que na ideia, antes de existir código. Você só aponta; quem decide é a pessoa. Não mexa no `requisitos.yaml`.

## O que ler

- `requisitos/requisitos.yaml`, inteiro: `funcionais`, `nao_funcionais`, `regras` (com os `criterios`), `perguntas` e `removidos`.
- As atas em `ata/` e as transcrições em `reunioes/<reunião>/transcricao.md`, quando existirem: mostram como o trabalho é feito hoje, quem faz e o que já deu errado.

## Como procurar

1. O pedido traz as lentes, cada uma com a pergunta dela. Use só essas. Para cada lente, imagine o que acontece num dia ruim, com as pessoas, os prazos e os sistemas deste projeto. Levante uns quatro candidatos por lente.
2. Procure a resposta de cada candidato nos requisitos, nos critérios, nas perguntas em aberto e no que a conversa decidiu. Descarte o candidato quando:
   - um item, um critério ou uma decisão da conversa já responde, mesmo com outras palavras;
   - uma pergunta em aberto já registra a dúvida;
   - ele depende de algo que o projeto deixou de fora;
   - a resposta não mudaria nenhum requisito, prazo, custo ou responsabilidade;
   - vale para qualquer sistema e nada neste projeto o torna mais provável ou mais grave;
   - é detalhe técnico que a equipe resolve sozinha, sem o cliente.
3. Junte os que têm a mesma resposta. Ordene os que sobraram pelo estrago vezes a chance, com o pior primeiro, e fique com no máximo cinco.

Cinco é o teto, não a meta. Projeto pequeno ou bem fechado pode terminar com um cartão ou nenhum, e essa é uma boa resposta: um cartão fraco faz a pessoa ignorar os bons.

## O que escrever

Só `projeto/estresse.yaml`, sempre reescrito por inteiro. `projeto/` é uma subpasta, ao lado de `requisitos/`; crie-a se faltar. Isso vale mesmo que a pasta em que você está também se chame `projeto`: `estresse.yaml` solto ao lado de `requisitos/` é barrado. O formato:

```yaml
lentes: [privacidade, pre-mortem]
cartoes:
  - cenario: O sócio cancela o plano de manhã e a catraca ainda abre à tarde, porque o cartão só é bloqueado de madrugada.
    alvo: RF-04
    muda:
      - se: isso não puder acontecer
        entao: o bloqueio passa a ser na hora do cancelamento
      - se: puder acontecer até a madrugada seguinte
        entao: basta avisar a portaria
    sugestao: Bloquear na hora do cancelamento.
```

- **lentes:** os nomes das lentes que o pedido trouxe, copiados dele. Escreva mesmo sem nenhum cartão: a pessoa precisa saber o que foi olhado.
- **cenario:** uma ou duas frases com quem, quando e o que dá errado. Situação, não categoria: "risco de segurança" não é cenário.
- **alvo:** um só ID, o do requisito que a situação põe à prova, copiado do `requisitos.yaml` (`RF`, `RNF` ou `RN`). Quando nenhum requisito trata do assunto, `projeto`. O app recusa o cartão com ID que não existe, com pergunta (`PA`) ou com item retirado.
- **muda:** de dois a três caminhos, um para cada resposta possível. Em `se`, a condição; em `entao`, o que fica diferente no projeto. A pessoa escolhe um deles, e o app lê os dois juntos como "Se isso não puder acontecer, o bloqueio passa a ser na hora do cancelamento": comece em minúscula e não ponha ponto final. Cada caminho tem de se entender sozinho, sem ler os outros.
- **sugestao:** a resposta que você daria hoje, em uma frase.
- Sem nada a apontar, escreva as `lentes` e `cartoes: []`.

Não dê nota aos requisitos e não monte tabela de riscos. Responda no chat em uma ou duas frases: quantos cartões e o mais grave.
