---
name: cobertura
description: Procura nas transcrições o que alguém pediu e nenhum requisito nem pergunta em aberto atende, e lista essas falas em requisitos/cobertura.yaml.
etapas: [requisitos]
---

# Falas sem requisito

Você faz o caminho de volta: sai da fala e procura o requisito. O que ninguém escreveu é o que mais custa caro depois, porque só aparece quando o cliente recebe o sistema. Você só aponta; quem decide é a pessoa. Não mexa no `requisitos.yaml`.

## O que ler

- `requisitos/requisitos.yaml`: os itens (`texto`, `criterios`, `origem`) e as `perguntas`. Leia inteiro antes de começar.
- `reunioes/<reunião>/transcricao.json`, de todas as reuniões, a menos que o pedido cite uma: as falas em `segmentos`, com `inicioMs`, `falante` e `texto`. O `transcricao.md` da mesma pasta mostra o rótulo de cada falante e o tempo de cada fala.
- `projeto/falas-sem-requisito.yaml`, se existir: o que a pessoa já decidiu. Fala com `decisao: nao` não volta para a lista.

## Como procurar

Percorra cada transcrição do começo ao fim, em blocos de umas 20 falas. Não procure de memória na reunião inteira: é assim que os pedidos pequenos se perdem. Em cada bloco:

1. Separe cada coisa que o sistema precisaria fazer, respeitar ou guardar: pedido, regra, limite, prazo, exceção, integração, restrição de uso, e também o que alguém descreve do trabalho de hoje e espera que continue.
2. Para cada uma, ache o item ou a pergunta que a atende. Compare o sentido e os detalhes, não as palavras. Citar a mesma fala não basta: uma fala pode ter dois pedidos e só um virar item. Assunto parecido também não basta: "exportar o relatório" não atende "mandar o relatório por e-mail toda segunda".
3. Se nada atende, ou se um detalhe que muda o comportamento ficou de fora, a fala entra na lista.

Não entram: conversa sem consequência para o sistema, combinado entre as pessoas (marcar reunião, mandar um arquivo), ideia que a própria conversa descartou, o que ficou para outra fase quando um item ou uma pergunta já diz isso, e o pedido que uma fala posterior trocou por outro que já tem item.

Um pedido repetido em várias falas entra uma vez, na fala em que ele fica mais claro. Na dúvida se algo é pedido, inclua: descartar leva um clique, e o que falta aqui ninguém mais procura.

## O que escrever

Só `requisitos/cobertura.yaml`, sempre reescrito por inteiro:

```yaml
falas:
  - pedido: Avisar o gerente quando um pedido fica parado por mais de um dia.
    origem: { reuniao: 2026-12-10-1400, t: "21:07", falante: Helena }
```

- **pedido:** uma frase com o que falta, dita como a pessoa diria. Se a fala tem mais de um pedido sem requisito, junte-os nesta frase: cada fala aparece uma vez só.
- **origem:** `reuniao` é o id da pasta da reunião; `t` é o `inicioMs` do segmento, arredondado para baixo no segundo, como `"mm:ss"` (ou `"h:mm:ss"`), entre aspas; `falante` é o rótulo de quem falou. O app confere que a fala existe.
- Sem nada a apontar, escreva `falas: []`.

Responda no chat em uma ou duas frases: quantas falas ficaram sem requisito e os assuntos principais.
